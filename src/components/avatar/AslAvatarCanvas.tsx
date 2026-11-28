/**
 * PERSON 2 — Three.js upper-body signing avatar.
 *
 * Plays `glossTokens` one after another. Library signs interpolate their
 * keyframes; unknown tokens are fingerspelled (one handshape per letter) beside
 * the dominant shoulder. Arms are positioned with two-bone IK from the hand
 * targets, so keyframes only need hand positions.
 *
 * Props are read through refs inside the render loop, so changing them never
 * rebuilds the WebGL scene.
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { EmotionTag, FacialCue } from '../../types/voiceOs';
import {
  FINGERSPELL_POSITION,
  HANDSHAPE_FINGERS,
  LETTER_HANDSHAPES,
  REST_POSE,
  getSign,
  normalizeGloss,
  type AslKeyframe,
  type HandPose,
  type Handshape,
  type PalmFacing,
} from '../../data/aslSignLibrary';

interface AslAvatarCanvasProps {
  glossTokens: string[];
  facialCue?: FacialCue;
  emotionTag?: EmotionTag;
  /** Bump to replay the same tokens. */
  playKey?: number;
  speed?: number;
  loop?: boolean;
  theme?: 'dark' | 'kids';
  className?: string;
  showLabel?: boolean;
  onTokenChange?: (index: number, token: string | null, fingerspelled: boolean) => void;
  onSequenceEnd?: () => void;
}

/* ------------------------------------------------------------------ */
/* Sequencing                                                          */
/* ------------------------------------------------------------------ */

const GAP_MS = 140;
const LETTER_MS = 380;

interface SeqItem {
  token: string;
  start: number;
  duration: number;
  keyframes: AslKeyframe[];
  fingerspelled: boolean;
  facialCue?: FacialCue;
}

interface Sequence {
  items: SeqItem[];
  total: number;
}

function fingerspellKeyframes(token: string): AslKeyframe[] {
  const letters = token.replace(/[^A-Z]/g, '').split('');
  const list = letters.length > 0 ? letters : ['B'];
  return list.map((ch, i) => ({
    t: list.length === 1 ? 0 : i / (list.length - 1),
    right: {
      x: FINGERSPELL_POSITION.x + Math.min(i * 0.008, 0.06),
      y: FINGERSPELL_POSITION.y,
      z: FINGERSPELL_POSITION.z,
      shape: LETTER_HANDSHAPES[ch] ?? 'S',
      palm: 'out' as PalmFacing,
    },
  }));
}

function buildSequence(tokens: string[]): Sequence {
  const items: SeqItem[] = [];
  let t = 0;
  for (const raw of tokens) {
    const token = normalizeGloss(raw);
    if (!token) continue;
    const sign = getSign(token);
    if (sign) {
      items.push({ token, start: t, duration: sign.durationMs, keyframes: sign.keyframes, fingerspelled: false, facialCue: sign.facialCue });
      t += sign.durationMs + GAP_MS;
    } else {
      const keyframes = fingerspellKeyframes(token);
      const duration = Math.max(700, keyframes.length * LETTER_MS);
      items.push({ token, start: t, duration, keyframes, fingerspelled: true });
      t += duration + GAP_MS;
    }
  }
  return { items, total: t };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);

function lerpPose(a: HandPose, b: HandPose, e: number): HandPose {
  return {
    x: a.x + (b.x - a.x) * e,
    y: a.y + (b.y - a.y) * e,
    z: a.z + (b.z - a.z) * e,
    shape: e < 0.5 ? a.shape : b.shape,
    palm: e < 0.5 ? a.palm : b.palm,
  };
}

function samplePose(item: SeqItem, u: number): { right: HandPose; left: HandPose | null } {
  const kfs = item.keyframes;
  if (item.fingerspelled) {
    const kf = kfs[Math.min(kfs.length - 1, Math.floor(u * kfs.length))];
    return { right: kf.right, left: null };
  }
  if (kfs.length === 1) return { right: kfs[0].right, left: kfs[0].left ?? null };
  let i = 0;
  while (i < kfs.length - 2 && u > kfs[i + 1].t) i++;
  const a = kfs[i];
  const b = kfs[i + 1];
  const local = clamp((u - a.t) / (b.t - a.t || 1), 0, 1);
  const e = easeInOut(local);
  const left = a.left && b.left ? lerpPose(a.left, b.left, e) : (b.left ?? a.left ?? null);
  return { right: lerpPose(a.right, b.right, e), left };
}

/* ------------------------------------------------------------------ */
/* Rig                                                                 */
/* ------------------------------------------------------------------ */

const UP = new THREE.Vector3(0, 1, 0);

const PALM_ROLL: Record<PalmFacing, number> = {
  out: 0,
  in: Math.PI,
  side: Math.PI / 2,
  up: -Math.PI / 2,
  down: Math.PI / 2,
};

const EMOTION_COLORS: Record<EmotionTag, string> = {
  CALM: '#34d399',
  QUESTION: '#38bdf8',
  URGENT: '#fb7185',
};

interface HandRig {
  group: THREE.Group;
  fingers: THREE.Group[];
  thumb: THREE.Group;
  ext: number[];
  roll: number;
  side: 1 | -1;
}

interface ArmRig {
  /** World-space shoulder. */
  shoulder: THREE.Vector3;
  upper: THREE.Mesh;
  fore: THREE.Mesh;
  elbow: THREE.Mesh;
  hand: HandRig;
  pole: THREE.Vector3;
  /** Smoothed hand target in world space. */
  current: THREE.Vector3;
  target: THREE.Vector3;
  shape: Handshape;
  palm: PalmFacing;
}

const UPPER_LEN = 0.28;
const FORE_LEN = 0.27;

function buildHand(mat: THREE.Material, side: 1 | -1): HandRig {
  const group = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 0.026), mat);
  palm.position.y = 0.04;
  group.add(palm);

  const fingers: THREE.Group[] = [];
  const lengths = [0.065, 0.072, 0.066, 0.052];
  const xs = [0.025, 0.008, -0.008, -0.025]; // index → pinky; thumb sits on +x * side
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(xs[i] * side, 0.078, 0);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.014, lengths[i], 0.016), mat);
    seg.position.y = lengths[i] / 2;
    pivot.add(seg);
    group.add(pivot);
    fingers.push(pivot);
  }

  const thumb = new THREE.Group();
  thumb.position.set(0.036 * side, 0.025, 0.004);
  const tseg = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.05, 0.018), mat);
  tseg.position.y = 0.025;
  thumb.add(tseg);
  group.add(thumb);

  return { group, fingers, thumb, ext: [1, 1, 1, 1, 1], roll: 0, side };
}

function bodyToWorld(p: { x: number; y: number; z: number }, out: THREE.Vector3): THREE.Vector3 {
  // Signer faces +z (the camera), so the signer's right is world −x.
  return out.set(-p.x, p.y, p.z + 0.1);
}

const tmpDir = new THREE.Vector3();
const tmpBend = new THREE.Vector3();
const tmpMid = new THREE.Vector3();
const tmpElbow = new THREE.Vector3();
const tmpWrist = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const rollQ = new THREE.Quaternion();

function placeLimb(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) {
  tmpMid.addVectors(from, to).multiplyScalar(0.5);
  mesh.position.copy(tmpMid);
  tmpDir.subVectors(to, from);
  const len = tmpDir.length();
  mesh.scale.set(1, Math.max(len, 0.001), 1);
  if (len > 1e-5) mesh.quaternion.setFromUnitVectors(UP, tmpDir.normalize());
}

function solveArm(arm: ArmRig, dt: number) {
  const k = 1 - Math.exp(-dt * 14);
  arm.current.lerp(arm.target, k);

  const { shoulder, pole } = arm;
  tmpDir.subVectors(arm.current, shoulder);
  const d = clamp(tmpDir.length(), 0.06, UPPER_LEN + FORE_LEN - 0.002);
  tmpDir.normalize();
  tmpWrist.copy(shoulder).addScaledVector(tmpDir, d);

  const cosA = clamp((UPPER_LEN ** 2 + d * d - FORE_LEN ** 2) / (2 * UPPER_LEN * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  tmpBend.copy(pole).addScaledVector(tmpDir, -pole.dot(tmpDir));
  if (tmpBend.lengthSq() < 1e-6) tmpBend.set(0, -1, 0);
  tmpBend.normalize();
  tmpElbow.copy(shoulder).addScaledVector(tmpDir, UPPER_LEN * cosA).addScaledVector(tmpBend, UPPER_LEN * sinA);

  const wrist = tmpWrist.clone();
  const elbow = tmpElbow.clone();
  placeLimb(arm.upper, shoulder, elbow);
  placeLimb(arm.fore, elbow, wrist);
  arm.elbow.position.copy(elbow);

  // Hand: align fingers with the forearm, then roll so the palm faces correctly.
  const hand = arm.hand;
  hand.group.position.copy(wrist);
  tmpDir.subVectors(wrist, elbow).normalize();
  tmpQ.setFromUnitVectors(UP, tmpDir);
  hand.roll += (PALM_ROLL[arm.palm] * hand.side - hand.roll) * k;
  rollQ.setFromAxisAngle(UP, hand.roll);
  hand.group.quaternion.copy(tmpQ).multiply(rollQ);

  // Fingers
  const target = HANDSHAPE_FINGERS[arm.shape];
  const fk = 1 - Math.exp(-dt * 20);
  for (let i = 0; i < 5; i++) hand.ext[i] += (target[i] - hand.ext[i]) * fk;
  for (let i = 0; i < 4; i++) hand.fingers[i].rotation.x = (1 - hand.ext[i + 1]) * 1.55;
  const te = hand.ext[0];
  hand.thumb.rotation.set((1 - te) * 1.1, 0, -hand.side * (0.75 * te - 0.35 * (1 - te)));
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function AslAvatarCanvas({
  glossTokens,
  facialCue = 'neutral',
  emotionTag = 'CALM',
  playKey = 0,
  speed = 1,
  loop = false,
  theme = 'dark',
  className = '',
  showLabel = true,
  onTokenChange,
  onSequenceEnd,
}: AslAvatarCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [webglError, setWebglError] = useState(false);

  const tokensKey = glossTokens.join(' ');
  const sequenceRef = useRef<Sequence>({ items: [], total: 0 });
  const startRef = useRef(0);
  const endedRef = useRef(false);
  const activeRef = useRef(-1);

  const propsRef = useRef({ facialCue, emotionTag, speed, loop, onTokenChange, onSequenceEnd });
  propsRef.current = { facialCue, emotionTag, speed, loop, onTokenChange, onSequenceEnd };

  // Rebuild the sequence when tokens change or a replay is requested.
  useEffect(() => {
    sequenceRef.current = buildSequence(tokensKey ? tokensKey.split(' ') : []);
    startRef.current = performance.now();
    endedRef.current = false;
  }, [tokensKey, playKey]);

  // One-time scene setup.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let created: THREE.WebGLRenderer | null = null;
    try {
      created = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      created = null;
    }
    if (!created) {
      setWebglError(true);
      return;
    }
    const renderer = created;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 10);
    camera.position.set(0, 0.2, 1.7);
    camera.lookAt(0, 0.17, 0);

    const kids = theme === 'kids';
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e5b892', roughness: 0.6 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: kids ? '#8b5cf6' : '#334155', roughness: 0.8 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: kids ? '#a78bfa' : '#475569', roughness: 0.8 });
    const hairMat = new THREE.MeshStandardMaterial({ color: kids ? '#7c2d12' : '#1e293b', roughness: 0.9 });
    const featureMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4 });

    scene.add(new THREE.HemisphereLight('#ffffff', kids ? '#c4b5fd' : '#1e293b', 1.2));
    const key = new THREE.DirectionalLight('#ffffff', 1.6);
    key.position.set(1, 2, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(EMOTION_COLORS[propsRef.current.emotionTag], 2.2);
    rim.position.set(-1.2, 1, -2);
    scene.add(rim);

    const avatar = new THREE.Group();
    scene.add(avatar);

    // Torso, neck, head
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.3, 8, 16), shirtMat);
    torso.scale.set(1.2, 1, 0.6);
    avatar.add(torso);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 12), skinMat);
    neck.position.y = 0.36;
    avatar.add(neck);

    const head = new THREE.Group();
    head.position.y = 0.53;
    avatar.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 32, 24), skinMat);
    skull.scale.set(1, 1.1, 1);
    head.add(skull);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.126, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat);
    hair.position.y = 0.012;
    hair.scale.set(1, 1.12, 1.02);
    head.add(hair);

    const eyes: THREE.Mesh[] = [];
    const brows: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 12), featureMat);
      eye.position.set(side * 0.042, 0.02, 0.108);
      head.add(eye);
      eyes.push(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.009, 0.01), featureMat);
      brow.position.set(side * 0.042, 0.058, 0.112);
      head.add(brow);
      brows.push(brow);
    }
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 8), featureMat);
    mouth.scale.set(1, 0.22, 0.3);
    mouth.position.set(0, -0.055, 0.11);
    head.add(mouth);

    // Arms
    const limbGeo = new THREE.CylinderGeometry(0.034, 0.03, 1, 12);
    const makeArm = (side: 1 | -1): ArmRig => {
      // side +1 = signer's right (world −x)
      const shoulder = new THREE.Vector3(-0.2 * side, 0.25, 0);
      const joint = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), shirtMat);
      joint.position.copy(shoulder);
      avatar.add(joint);
      const upper = new THREE.Mesh(limbGeo, sleeveMat);
      const fore = new THREE.Mesh(limbGeo, sleeveMat);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), sleeveMat);
      avatar.add(upper, fore, elbow);
      const hand = buildHand(skinMat, side);
      avatar.add(hand.group);
      const restPose = side === 1 ? REST_POSE.right : REST_POSE.left!;
      const start = bodyToWorld(restPose, new THREE.Vector3());
      return {
        shoulder,
        upper,
        fore,
        elbow,
        hand,
        pole: new THREE.Vector3(-0.6 * side, -1, -0.35).normalize(),
        current: start.clone(),
        target: start.clone(),
        shape: restPose.shape,
        palm: restPose.palm,
      };
    };
    const rightArm = makeArm(1);
    const leftArm = makeArm(-1);

    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const setPose = (arm: ArmRig, pose: HandPose) => {
      bodyToWorld(pose, arm.target);
      arm.shape = pose.shape;
      arm.palm = pose.palm;
    };

    let raf = 0;
    let last = performance.now();
    let browLift = 0;
    let browFurrow = 0;
    const rimColor = new THREE.Color();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      const seq = sequenceRef.current;

      let elapsed = (now - startRef.current) * p.speed;
      if (p.loop && seq.total > 0) elapsed %= seq.total + 900;

      let idx = -1;
      for (let i = 0; i < seq.items.length; i++) {
        const it = seq.items[i];
        if (elapsed >= it.start && elapsed < it.start + it.duration + GAP_MS) {
          idx = i;
          break;
        }
      }

      const item = idx >= 0 ? seq.items[idx] : null;
      if (item) {
        const u = clamp((elapsed - item.start) / item.duration, 0, 1);
        const pose = samplePose(item, u);
        setPose(rightArm, pose.right);
        setPose(leftArm, pose.left ?? REST_POSE.left!);
      } else {
        setPose(rightArm, REST_POSE.right);
        setPose(leftArm, REST_POSE.left!);
      }

      if (idx !== activeRef.current) {
        activeRef.current = idx;
        setActiveIndex(idx);
        p.onTokenChange?.(idx, item?.token ?? null, item?.fingerspelled ?? false);
      }
      if (!p.loop && !endedRef.current && seq.items.length > 0 && elapsed > seq.total) {
        endedRef.current = true;
        p.onSequenceEnd?.();
      }

      solveArm(rightArm, dt);
      solveArm(leftArm, dt);

      // Non-manual markers: eyebrows carry ASL grammar.
      const cue = item?.facialCue ?? p.facialCue;
      const bk = 1 - Math.exp(-dt * 10);
      browLift += ((cue === 'eyebrows_up' ? 1 : 0) - browLift) * bk;
      browFurrow += ((cue === 'eyebrows_furrowed' ? 1 : 0) - browFurrow) * bk;
      brows.forEach((brow, i) => {
        const side = i === 0 ? -1 : 1;
        brow.position.y = 0.058 + browLift * 0.018 - browFurrow * 0.008;
        brow.rotation.z = side * browFurrow * 0.35 - side * browLift * 0.1;
      });
      head.rotation.x = browLift * 0.08 - browFurrow * 0.05;

      // Idle life: breathing + blink
      const tSec = now / 1000;
      torso.scale.y = 1 + Math.sin(tSec * 2) * 0.008;
      head.rotation.y = Math.sin(tSec * 0.6) * 0.04;
      const blink = Math.sin(tSec * 1.3) > 0.985 ? 0.1 : 1;
      eyes.forEach((eye) => (eye.scale.y = blink));

      rimColor.set(EMOTION_COLORS[p.emotionTag]);
      rim.color.lerp(rimColor, bk);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
      [skinMat, shirtMat, sleeveMat, hairMat, featureMat].forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      activeRef.current = -1;
    };
  }, [theme]);

  const seq = sequenceRef.current;
  const activeItem = activeIndex >= 0 ? seq.items[activeIndex] : undefined;

  return (
    <div
      className={`overflow-hidden ${
        theme === 'kids'
          ? 'bg-gradient-to-b from-sky-100 via-violet-100 to-pink-100'
          : 'bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950'
      } ${className || 'relative h-full w-full'}`}
    >
      <div ref={containerRef} className="absolute inset-0" />
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-slate-400">
          WebGL isn't available, so the avatar is off. Fingerspelling and gloss still work.
        </div>
      )}
      {showLabel && activeItem && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <span
            className={`rounded-full px-3 py-1 text-sm font-bold tracking-wide shadow-lg ${
              theme === 'kids' ? 'bg-white/90 text-violet-700' : 'bg-black/60 text-white ring-1 ring-white/15'
            }`}
          >
            {activeItem.token}
            {activeItem.fingerspelled && <span className="ml-2 text-xs font-medium opacity-70">fingerspelled</span>}
          </span>
        </div>
      )}
    </div>
  );
}
