/**
 * PERSON 2 — ASL stage: hero-scaled floating 3D hands + floating 3D lips.
 *
 * No character at all (no head, face, torso or forearms). The 3D scene holds
 * only:
 *  - two sculpted hands (beveled palm, three-joint tapered fingers, knuckles,
 *    nails) that end cleanly at the wrist in a tailored coloured cuff;
 *  - a sculpted upper + lower lip pair in the upper centre that mouths each
 *    word with visemes (open / round / wide) paced across the sign.
 * …on a dimensional radial-spotlight studio backdrop.
 *
 * Around the stage: a left checklist rail (sign progress), a top bar (phrase
 * title + EDU/CORP badge), a live caption bar under the hands, and a bottom
 * control dock (speed slider 0.5×–1.5× + replay).
 *
 * Motion: a playback clock advances by real time × speed (so the slider never
 * jumps), keyframes and inter-sign glides use cubic ease-in-out, wrist angles
 * come from invisible two-bone IK, and hand orientation is slerped per frame.
 *
 * Edition: `edition` (or `theme`: 'kids' → Education, 'dark' → Corporate).
 * Props are read through refs inside the render loop, so changing them never
 * rebuilds the WebGL scene.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, RotateCcw } from 'lucide-react';
import type { AppMode, EmotionTag, FacialCue } from '../../types/voiceOs';
import {
  FINGERSPELL_POSITION,
  HANDSHAPE_FINGERS,
  LETTER_HANDSHAPES,
  REST_POSE,
  getSign,
  normalizeGloss,
  type AslKeyframe,
  type HandPose,
  type PalmFacing,
} from '../../data/aslSignLibrary';

interface AslAvatarCanvasProps {
  glossTokens: string[];
  facialCue?: FacialCue;
  emotionTag?: EmotionTag;
  /** Bump to replay the same tokens. */
  playKey?: number;
  /** Base speed; the on-stage slider (0.5×–1.5×) multiplies it. */
  speed?: number;
  loop?: boolean;
  /** Legacy visual theme: 'kids' → Education stage, 'dark' → Corporate stage. */
  theme?: 'dark' | 'kids';
  /** Explicit edition; overrides `theme` when given. */
  edition?: AppMode;
  /** Song / lesson / phrase title shown in the top bar (defaults to the gloss phrase). */
  title?: string;
  className?: string;
  /** Show the live caption bar. */
  showLabel?: boolean;
  /** Show the speed slider + replay dock. */
  showControls?: boolean;
  onTokenChange?: (index: number, token: string | null, fingerspelled: boolean) => void;
  onSequenceEnd?: () => void;
}

/* ------------------------------------------------------------------ */
/* Sequencing                                                          */
/* ------------------------------------------------------------------ */

/** Hold + glide time between signs (playback ms). */
const GAP_MS = 220;
const LETTER_MS = 380;
/** Glide from the rest pose into the first sign. */
const LEAD_IN_MS = 320;
/** Settle time when a sign starts (absorbs any residual offset). */
const SIGN_SETTLE_MS = 90;
/** Glide back to rest after the last sign. */
const REST_BLEND_MS = 450;
/** Idle pause between loops. */
const LOOP_PAUSE_MS = 900;
/** Fraction of each fingerspelled letter spent morphing from the previous one. */
const LETTER_BLEND = 0.35;

const SLIDER_MIN = 0.5;
const SLIDER_MAX = 1.5;
const SLIDER_STEP = 0.05;
/** Hard limits on base speed × slider. */
const MIN_SPEED = 0.25;
const MAX_SPEED = 3;

/** Signs mouthed with a smile. */
const AFFIRMATIONS = new Set(['YES', 'GOOD', 'UNDERSTAND', 'RIGHT', 'OK', 'SURE', 'AGREE', 'TRUE', 'HAPPY', 'THANK-YOU']);

/* ---------- visemes (mouth shapes) ---------- */

interface Viseme {
  open: number;
  round: number;
  wide: number;
}

const VIS_REST: Viseme = { open: 0.05, round: 0, wide: 0.05 };
const VIS_CLOSED: Viseme = { open: 0, round: 0, wide: 0 };
const VIS_A: Viseme = { open: 1, round: 0, wide: 0.25 };
const VIS_E: Viseme = { open: 0.45, round: 0, wide: 0.85 };
const VIS_I: Viseme = { open: 0.32, round: 0, wide: 1 };
const VIS_O: Viseme = { open: 0.75, round: 0.85, wide: 0 };
const VIS_U: Viseme = { open: 0.28, round: 1, wide: 0 };
const VIS_F: Viseme = { open: 0.12, round: 0, wide: 0.3 };
const VIS_R: Viseme = { open: 0.3, round: 0.5, wide: 0 };
const VIS_CONS: Viseme = { open: 0.3, round: 0, wide: 0.35 };
const MAX_VISEMES = 8;

function letterViseme(ch: string): Viseme {
  switch (ch) {
    case 'A':
      return VIS_A;
    case 'E':
      return VIS_E;
    case 'I':
    case 'Y':
      return VIS_I;
    case 'O':
      return VIS_O;
    case 'U':
    case 'W':
    case 'Q':
      return VIS_U;
    case 'M':
    case 'B':
    case 'P':
      return VIS_CLOSED;
    case 'F':
    case 'V':
      return VIS_F;
    case 'R':
      return VIS_R;
    default:
      return VIS_CONS;
  }
}

/** Mouth-shape track for an English word (letters → visemes, repeats collapsed). */
function visemeTrack(word: string): Viseme[] {
  const track: Viseme[] = [];
  for (const ch of word.toUpperCase().replace(/[^A-Z]/g, '')) {
    const v = letterViseme(ch);
    if (track[track.length - 1] !== v) track.push(v);
  }
  if (track.length === 0) return [VIS_REST];
  if (track.length <= MAX_VISEMES) return track;
  return Array.from({ length: MAX_VISEMES }, (_, i) => track[Math.round((i * (track.length - 1)) / (MAX_VISEMES - 1))]);
}

interface SeqItem {
  token: string;
  /** English word being mouthed / shown in the caption. */
  word: string;
  start: number;
  duration: number;
  keyframes: AslKeyframe[];
  fingerspelled: boolean;
  spelling?: string;
  facialCue?: FacialCue;
  visemes: Viseme[];
}

interface Sequence {
  items: SeqItem[];
  total: number;
}

function fingerspellKeyframes(spelling: string): AslKeyframe[] {
  const list = Array.from(spelling || 'B');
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
      const word = sign.english.split('/')[0].trim() || token.toLowerCase();
      items.push({
        token,
        word,
        start: t,
        duration: sign.durationMs,
        keyframes: sign.keyframes,
        fingerspelled: false,
        facialCue: sign.facialCue,
        visemes: visemeTrack(word),
      });
      t += sign.durationMs + GAP_MS;
    } else {
      const spelling = token.replace(/[^A-Z]/g, '');
      const keyframes = fingerspellKeyframes(spelling);
      const duration = Math.max(700, keyframes.length * LETTER_MS);
      items.push({
        token,
        word: token.toLowerCase(),
        start: t,
        duration,
        keyframes,
        fingerspelled: true,
        spelling,
        visemes: visemeTrack(spelling),
      });
      t += duration + GAP_MS;
    }
  }
  return { items, total: t };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeInOutCubic = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
/** Frame-rate independent smoothing factor. */
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const letterOffset = (u: number, length: number) => clamp(u, 0, 0.9999) * length;

function mixViseme(a: Viseme, b: Viseme, e: number, out: Viseme): Viseme {
  out.open = a.open + (b.open - a.open) * e;
  out.round = a.round + (b.round - a.round) * e;
  out.wide = a.wide + (b.wide - a.wide) * e;
  return out;
}

/** Hold each viseme for the first half of its slot, then ease into the next. */
function sampleViseme(track: Viseme[], u: number, out: Viseme): Viseme {
  const f = letterOffset(u, track.length);
  const i = Math.floor(f);
  const next = track[i + 1] ?? VIS_REST;
  return mixViseme(track[i], next, easeInOutCubic(clamp((f - i - 0.5) / 0.5, 0, 1)), out);
}

/* ------------------------------------------------------------------ */
/* Resolved poses: position + finger curl + palm roll, all blendable    */
/* ------------------------------------------------------------------ */

const PALM_ROLL: Record<PalmFacing, number> = {
  out: 0,
  in: Math.PI,
  side: Math.PI / 2,
  up: -Math.PI / 2,
  down: Math.PI / 2,
};

interface ResolvedPose {
  /** Body-frame position (see aslSignLibrary coordinate notes). */
  pos: THREE.Vector3;
  /** thumb, index, middle, ring, pinky extension (1 = straight). */
  ext: number[];
  roll: number;
}

const makeResolved = (): ResolvedPose => ({ pos: new THREE.Vector3(), ext: [1, 1, 1, 1, 1], roll: 0 });

function resolveInto(p: HandPose, out: ResolvedPose): ResolvedPose {
  out.pos.set(p.x, p.y, p.z);
  const fingers = HANDSHAPE_FINGERS[p.shape];
  for (let i = 0; i < 5; i++) out.ext[i] = fingers[i];
  out.roll = PALM_ROLL[p.palm];
  return out;
}

function mixInto(a: ResolvedPose, b: ResolvedPose, e: number, out: ResolvedPose): ResolvedPose {
  out.pos.lerpVectors(a.pos, b.pos, e);
  for (let i = 0; i < 5; i++) out.ext[i] = a.ext[i] + (b.ext[i] - a.ext[i]) * e;
  out.roll = a.roll + (b.roll - a.roll) * e;
  return out;
}

function copyInto(src: ResolvedPose, out: ResolvedPose): ResolvedPose {
  out.pos.copy(src.pos);
  for (let i = 0; i < 5; i++) out.ext[i] = src.ext[i];
  out.roll = src.roll;
  return out;
}

/** Interpreter-style neutral rest: hands relaxed in front of the waist. */
const REST_RIGHT: HandPose = {
  ...REST_POSE.right,
  y: Math.max(REST_POSE.right.y, -0.18),
  z: Math.max(REST_POSE.right.z, 0.2),
};
const REST_LEFT: HandPose = REST_POSE.left
  ? { ...REST_POSE.left, y: Math.max(REST_POSE.left.y, -0.18), z: Math.max(REST_POSE.left.z, 0.2) }
  : { ...REST_RIGHT, x: -REST_RIGHT.x };

const scratchA = makeResolved();
const scratchB = makeResolved();

/** Samples a sign (or fingerspelled word) at normalised time u ∈ [0, 1]. */
function sampleItem(item: SeqItem, u: number, outR: ResolvedPose, outL: ResolvedPose) {
  const kfs = item.keyframes;
  if (item.fingerspelled) {
    const f = letterOffset(u, kfs.length);
    const i = Math.floor(f);
    const prev = kfs[Math.max(0, i - 1)];
    const cur = kfs[i];
    const e = i === 0 ? 1 : easeInOutCubic(clamp((f - i) / LETTER_BLEND, 0, 1));
    mixInto(resolveInto(prev.right, scratchA), resolveInto(cur.right, scratchB), e, outR);
    resolveInto(REST_LEFT, outL);
    return;
  }
  if (kfs.length === 1) {
    resolveInto(kfs[0].right, outR);
    resolveInto(kfs[0].left ?? REST_LEFT, outL);
    return;
  }
  let i = 0;
  while (i < kfs.length - 2 && u > kfs[i + 1].t) i++;
  const a = kfs[i];
  const b = kfs[i + 1];
  const e = easeInOutCubic(clamp((u - a.t) / (b.t - a.t || 1), 0, 1));
  mixInto(resolveInto(a.right, scratchA), resolveInto(b.right, scratchB), e, outR);
  const la = a.left ?? b.left ?? REST_LEFT;
  const lb = b.left ?? a.left ?? REST_LEFT;
  mixInto(resolveInto(la, scratchA), resolveInto(lb, scratchB), e, outL);
}

/* ------------------------------------------------------------------ */
/* Edition styles (3D stage + surrounding chrome)                      */
/* ------------------------------------------------------------------ */

interface EditionStyle {
  badge: string;
  /** Radial backdrop: hot centre → glow → edge. */
  backdropCore: string;
  backdropGlow: string;
  backdropEdge: string;
  skin: string;
  skinSheen: string;
  nail: string;
  lips: string;
  lipsSheen: string;
  mouthInterior: string;
  cuff: string;
  cuffPiping: string;
  key: string;
  rimA: string;
  rimB: string;
  bounce: string;
  hemiSky: string;
  hemiGround: string;
  /** Scales hand travel around the signing centre. */
  amplitude: number;
  /** Invisible shoulder half-width → how open the posture is. */
  shoulderX: number;
  idle: number;
}

const EDITION_STYLES: Record<AppMode, EditionStyle> = {
  education: {
    badge: 'EDU',
    backdropCore: '#5a2840',
    backdropGlow: '#3B1D36',
    backdropEdge: '#143642',
    skin: '#d99b5f',
    skinSheen: '#ffc79a',
    nail: '#f4c9ae',
    lips: '#FB7185',
    lipsSheen: '#ffe4e6',
    mouthInterior: '#4c0d20',
    cuff: '#F59E0B',
    cuffPiping: '#fde68a',
    key: '#ffd9a8',
    rimA: '#7ee0cf',
    rimB: '#fdb4a6',
    bounce: '#f59e0b',
    hemiSky: '#ffe7cc',
    hemiGround: '#3b1d36',
    amplitude: 1.1,
    shoulderX: 0.21,
    idle: 1,
  },
  corporate: {
    badge: 'CORP',
    backdropCore: '#2a4cb0',
    backdropGlow: '#1E3A8A',
    backdropEdge: '#0F172A',
    skin: '#b97655',
    skinSheen: '#f4b693',
    nail: '#e8b9a3',
    lips: '#F472B6',
    lipsSheen: '#fce7f3',
    mouthInterior: '#4a1230',
    cuff: '#38BDF8',
    cuffPiping: '#e0f2fe',
    key: '#ffe2c2',
    rimA: '#9dd7ff',
    rimB: '#5eead4',
    bounce: '#38bdf8',
    hemiSky: '#e0ecff',
    hemiGround: '#0f172a',
    amplitude: 0.9,
    shoulderX: 0.18,
    idle: 0.45,
  },
};

/** Tailwind classes for the chrome around the stage (tinted, never white). */
const CHROME: Record<AppMode, {
  root: string;
  rail: string;
  bar: string;
  caption: string;
  dock: string;
  border: string;
  badge: string;
  accentText: string;
  activeBox: string;
  activeDot: string;
  mark: string;
  thumb: string;
}> = {
  education: {
    root: 'bg-[#143642]',
    rail: 'bg-[#22101f]',
    bar: 'bg-[#2a1428]',
    caption: 'bg-[#1a0c19]',
    dock: 'bg-[#22101f]',
    border: 'border-white/10',
    badge: 'bg-[#F59E0B] text-[#2a1600]',
    accentText: 'text-[#F59E0B]',
    activeBox: 'border-2 border-[#F59E0B] bg-[#F59E0B]/20',
    activeDot: 'bg-[#F59E0B]',
    mark: 'bg-[#F59E0B] text-[#2a1600]',
    thumb:
      '[&::-webkit-slider-thumb]:bg-[#F59E0B] [&::-moz-range-thumb]:bg-[#F59E0B] [&::-webkit-slider-thumb]:border-[#22101f] [&::-moz-range-thumb]:border-[#22101f]',
  },
  corporate: {
    root: 'bg-[#0F172A]',
    rail: 'bg-[#0b1530]',
    bar: 'bg-[#0e1b3d]',
    caption: 'bg-[#081026]',
    dock: 'bg-[#0b1530]',
    border: 'border-white/10',
    badge: 'bg-[#38BDF8] text-[#04243a]',
    accentText: 'text-[#38BDF8]',
    activeBox: 'border-2 border-[#38BDF8] bg-[#38BDF8]/20',
    activeDot: 'bg-[#38BDF8]',
    mark: 'bg-[#38BDF8] text-[#04243a]',
    thumb:
      '[&::-webkit-slider-thumb]:bg-[#38BDF8] [&::-moz-range-thumb]:bg-[#38BDF8] [&::-webkit-slider-thumb]:border-[#0b1530] [&::-moz-range-thumb]:border-[#0b1530]',
  },
};

const ACCENT: Record<AppMode, string> = { education: '#F59E0B', corporate: '#38BDF8' };

/* ------------------------------------------------------------------ */
/* Sculpted geometry                                                   */
/* ------------------------------------------------------------------ */

/** Smooth tapered capsule (radius r0 at y=0 → r1 at y=length) with spherical caps. */
function taperedCapsule(r0: number, r1: number, length: number, radial = 18): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const cap = 6;
  for (let i = 0; i <= cap; i++) {
    const a = -Math.PI / 2 + (i / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0, Math.cos(a) * r0), Math.sin(a) * r0));
  }
  for (let i = 0; i <= cap; i++) {
    const a = (i / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0, Math.cos(a) * r1), length + Math.sin(a) * r1));
  }
  return new THREE.LatheGeometry(pts, radial);
}

/** Beveled palm slab: narrow at the wrist, wider at the knuckles. Wrist at y=0. */
function palmGeometry(): THREE.ExtrudeGeometry {
  const ww = 0.022;
  const kw = 0.031;
  const h = 0.078;
  const r = 0.011;
  const s = new THREE.Shape();
  s.moveTo(-ww + r, 0);
  s.lineTo(ww - r, 0);
  s.quadraticCurveTo(ww, 0, ww + 0.002, r);
  s.lineTo(kw, h - r);
  s.quadraticCurveTo(kw, h, kw - r, h);
  s.lineTo(-kw + r, h);
  s.quadraticCurveTo(-kw, h, -kw, h - r);
  s.lineTo(-ww - 0.002, r);
  s.quadraticCurveTo(-ww, 0, -ww + r, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.013,
    bevelEnabled: true,
    bevelThickness: 0.0075,
    bevelSize: 0.0068,
    bevelSegments: 5,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.0065);
  return geo;
}

/** Rounded cuff band along +y (0 → height), closed with a soft dome at the far end. */
function cuffGeometry(radius: number, height: number, edge: number, inner: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [new THREE.Vector2(inner, 0), new THREE.Vector2(radius - edge, 0)];
  for (let i = 1; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - edge + Math.sin(a) * edge, edge - Math.cos(a) * edge));
  }
  pts.push(new THREE.Vector2(radius, height - edge));
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2((radius - edge) * Math.cos(a * 0.9) + Math.cos(a) * edge * 0.2, height - edge + Math.sin(a) * edge * 1.6));
  }
  pts.push(new THREE.Vector2(0.0001, height + edge * 0.6));
  return new THREE.LatheGeometry(pts, 36);
}

/**
 * One sculpted lip: a swept, tapering cross-section along a cupid's-bow curve.
 * Morph target 0 = "open" (centre travels most, corners stay pinned).
 */
function lipGeometry(upper: boolean): THREE.BufferGeometry {
  const nu = 64;
  const nv = 22;
  const width = 0.064;
  const positions: number[] = [];
  const opened: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= nu; i++) {
    const u = -1 + (2 * i) / nu;
    const falloff = 1 - u * u;
    const t = upper ? Math.pow(falloff, 0.65) * 0.0085 : Math.pow(falloff, 0.5) * 0.011;
    const bow = upper ? 0.0022 * Math.exp(-((Math.abs(u) - 0.2) ** 2) / 0.012) - 0.0012 * Math.exp(-(u * u) / 0.006) : 0;
    const yc = upper ? t * 0.62 + bow : -t * 0.58;
    const zc = 0.007 * falloff;
    const openDy = (upper ? 0.0035 : -0.016) * Math.pow(falloff, 0.8);
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * Math.PI * 2;
      const x = u * (width / 2);
      const y = yc + Math.cos(v) * t;
      const z = zc + Math.sin(v) * t * 0.8;
      positions.push(x, y, z);
      opened.push(x, y + openDy, z);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      const b = a + nv + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.morphAttributes.position = [new THREE.Float32BufferAttribute(opened, 3)];
  geo.computeVertexNormals();
  return geo;
}

/** Radial spotlight backdrop with a soft top pool and fine grain (no banding). */
function backdropTexture(style: EditionStyle): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size * 0.5, size * 0.44, size * 0.02, size * 0.5, size * 0.48, size * 0.72);
    g.addColorStop(0, style.backdropCore);
    g.addColorStop(0.38, style.backdropGlow);
    g.addColorStop(1, style.backdropEdge);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Soft overhead pool behind the lips.
    const pool = ctx.createRadialGradient(size * 0.5, size * 0.24, 0, size * 0.5, size * 0.24, size * 0.3);
    pool.addColorStop(0, 'rgba(255,255,255,0.08)');
    pool.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, size, size);

    // Curved "cyclorama" horizon: a faint, wide arc where the wall would meet the floor.
    const horizon = ctx.createLinearGradient(0, size * 0.72, 0, size);
    horizon.addColorStop(0, 'rgba(0,0,0,0)');
    horizon.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = horizon;
    ctx.beginPath();
    ctx.ellipse(size * 0.5, size * 1.15, size * 0.9, size * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    const img = ctx.getImageData(0, 0, size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 6;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Rig                                                                 */
/* ------------------------------------------------------------------ */

const UP = new THREE.Vector3(0, 1, 0);
/** Body-frame centre that amplitude scales around. */
const SIGN_CENTER = new THREE.Vector3(0, 0.2, 0.22);
/** Hero scale applied to the hand models. */
const HAND_SCALE = 1.5;
/** Lip sculpture scale. */
const LIP_SCALE = 4;
/** Lips sit in the upper-centre of the stage. */
const LIPS_POS = new THREE.Vector3(0, 0.235, 0.06);

/** Body-space (IK space) → stage space: wide and readable, vertically compressed. */
const STAGE = { sx: 1.45, sy: 0.38, sz: 0.5, y0: -0.2, yRef: -0.2, zRef: 0.3 };

function ikToStage(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  return out.set(p.x * STAGE.sx, STAGE.y0 + (p.y - STAGE.yRef) * STAGE.sy, (p.z - STAGE.zRef) * STAGE.sz);
}

function bodyToIk(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  // Signer faces +z (the camera), so the signer's right is −x.
  return out.set(-p.x, p.y, p.z + 0.1);
}

interface HandRig {
  group: THREE.Group;
  /** index → pinky; each is [knuckle, middle, tip] joints. */
  fingers: THREE.Group[][];
  thumb: THREE.Group[];
  side: 1 | -1;
}

interface ArmRig {
  side: 1 | -1;
  shoulderBase: THREE.Vector3;
  shoulder: THREE.Vector3;
  pole: THREE.Vector3;
  hand: HandRig;
  /** Pose snapshot when the current segment began. */
  from: ResolvedPose;
  /** Live target for the current segment. */
  target: ResolvedPose;
  /** What's displayed (eased from → target). */
  shown: ResolvedPose;
  /** Lightly smoothed wrist target in IK space. */
  wristIk: THREE.Vector3;
  prevWrist: THREE.Vector3;
}

const UPPER_LEN = 0.28;
const FORE_LEN = 0.27;

/** Three tapered phalanges; joints overlap on spherical caps so bends never gap. */
function buildFinger(skin: THREE.Material, nail: THREE.Material, len: number, r: number): THREE.Group[] {
  const ratios = [0.46, 0.3, 0.24];
  const radii = [r, r * 0.93, r * 0.85, r * 0.74];
  const joints: THREE.Group[] = [];
  for (let k = 0; k < 3; k++) {
    const joint = new THREE.Group();
    if (k > 0) joint.position.y = len * ratios[k - 1];
    const l = len * ratios[k];
    joint.add(new THREE.Mesh(taperedCapsule(radii[k], radii[k + 1], l), skin));
    if (k === 2) {
      const nailMesh = new THREE.Mesh(new THREE.SphereGeometry(radii[3] * 0.95, 14, 10), nail);
      nailMesh.scale.set(1, 1.5, 0.42);
      nailMesh.position.set(0, l * 0.6, -radii[3] * 0.8); // dorsal side is −z
      joint.add(nailMesh);
    }
    if (k > 0) joints[k - 1].add(joint);
    joints.push(joint);
  }
  return joints;
}

function buildHand(
  skin: THREE.Material,
  nail: THREE.Material,
  cuffMat: THREE.Material,
  pipingMat: THREE.Material,
  side: 1 | -1,
): HandRig {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(palmGeometry(), skin));

  // Thenar (thumb) and hypothenar pads give the palm its sculpted volume.
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.019, 20, 14), skin);
  thenar.scale.set(0.75, 1.15, 0.7);
  thenar.position.set(0.02 * side, 0.03, 0.007);
  const hypothenar = new THREE.Mesh(new THREE.SphereGeometry(0.015, 18, 12), skin);
  hypothenar.scale.set(0.7, 1.3, 0.6);
  hypothenar.position.set(-0.021 * side, 0.034, 0.005);
  group.add(thenar, hypothenar);

  const lengths = [0.07, 0.078, 0.073, 0.058];
  const radii = [0.0083, 0.0086, 0.0082, 0.0074];
  const xs = [0.0235, 0.0078, -0.0078, -0.0235]; // index → pinky; thumb sits on +x * side
  const fingers: THREE.Group[][] = [];
  for (let i = 0; i < 4; i++) {
    // Subtle knuckle ridge on the back of the hand.
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 14, 10), skin);
    knuckle.scale.set(1.15, 0.8, 0.55);
    knuckle.position.set(xs[i] * side, 0.076, -0.0095);
    group.add(knuckle);

    const finger = buildFinger(skin, nail, lengths[i], radii[i]);
    finger[0].position.set(xs[i] * side, 0.077, 0);
    group.add(finger[0]);
    fingers.push(finger);
  }

  const thumb = buildFinger(skin, nail, 0.066, 0.0098);
  thumb[0].position.set(0.027 * side, 0.02, 0.008);
  group.add(thumb[0]);

  // Wrist: short stub that disappears into a tailored, closed cuff band.
  const wrist = new THREE.Group();
  wrist.rotation.x = Math.PI; // +y now points away from the hand
  wrist.add(new THREE.Mesh(taperedCapsule(0.0195, 0.0205, 0.012, 24), skin));
  const cuff = new THREE.Mesh(cuffGeometry(0.0255, 0.03, 0.005, 0.017), cuffMat);
  cuff.position.y = 0.006;
  const piping = new THREE.Mesh(new THREE.TorusGeometry(0.0258, 0.0016, 10, 48), pipingMat);
  piping.rotation.x = Math.PI / 2;
  piping.position.y = 0.0075;
  wrist.add(cuff, piping);
  group.add(wrist);

  group.scale.setScalar(HAND_SCALE);
  return { group, fingers, thumb, side };
}

const tmpDir = new THREE.Vector3();
const tmpBend = new THREE.Vector3();
const tmpElbow = new THREE.Vector3();
const tmpWrist = new THREE.Vector3();
const tmpIk = new THREE.Vector3();
const tmpAmp = new THREE.Vector3();
const tmpStage = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const rollQ = new THREE.Quaternion();

/** Invisible two-bone IK gives a natural wrist angle; the hand floats at the stage-mapped wrist. */
function solveArm(arm: ArmRig, dt: number, amplitude: number, idleY: number) {
  tmpAmp.copy(arm.shown.pos).sub(SIGN_CENTER).multiplyScalar(amplitude).add(SIGN_CENTER);
  bodyToIk(tmpAmp, tmpIk);
  arm.wristIk.lerp(tmpIk, damp(30, dt));

  const raise = clamp((arm.wristIk.y - 0.35) * 0.12, 0, 0.025);
  arm.shoulder.copy(arm.shoulderBase);
  arm.shoulder.y += raise;

  const { shoulder, pole } = arm;
  tmpDir.subVectors(arm.wristIk, shoulder);
  const d = clamp(tmpDir.length(), 0.06, UPPER_LEN + FORE_LEN - 0.002);
  tmpDir.normalize();
  tmpWrist.copy(shoulder).addScaledVector(tmpDir, d);

  const cosA = clamp((UPPER_LEN ** 2 + d * d - FORE_LEN ** 2) / (2 * UPPER_LEN * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  tmpBend.copy(pole).addScaledVector(tmpDir, -pole.dot(tmpDir));
  if (tmpBend.lengthSq() < 1e-6) tmpBend.set(0, -1, 0);
  tmpBend.normalize();
  tmpElbow.copy(shoulder).addScaledVector(tmpDir, UPPER_LEN * cosA).addScaledVector(tmpBend, UPPER_LEN * sinA);

  const hand = arm.hand;
  ikToStage(tmpWrist, tmpStage);
  tmpStage.y += idleY;
  hand.group.position.copy(tmpStage);

  // Orientation: along the virtual forearm, then palm roll; slerped for smoothness.
  tmpDir.subVectors(tmpWrist, tmpElbow).normalize();
  tmpQ.setFromUnitVectors(UP, tmpDir);
  rollQ.setFromAxisAngle(UP, arm.shown.roll * hand.side);
  tmpQ.multiply(rollQ);
  hand.group.quaternion.slerp(tmpQ, damp(24, dt));

  // Fingers: three-joint curl plus a gentle splay when extended; thumb opposition.
  const ext = arm.shown.ext;
  for (let i = 0; i < 4; i++) {
    const e = ext[i + 1];
    const curl = 1 - e;
    const [knuckle, middle, tip] = hand.fingers[i];
    knuckle.rotation.x = curl * 0.95;
    knuckle.rotation.z = -hand.side * (1.5 - i) * 0.06 * e;
    middle.rotation.x = curl * 1.15;
    tip.rotation.x = curl * 0.8;
  }
  const te = ext[0];
  const [t0, t1, t2] = hand.thumb;
  t0.rotation.set((1 - te) * 0.55, (1 - te) * 0.35 * hand.side, -hand.side * (0.9 * te - 0.2 * (1 - te)));
  t1.rotation.x = (1 - te) * 0.65;
  t2.rotation.x = (1 - te) * 0.55;
}

/* ------------------------------------------------------------------ */
/* Camera framing                                                      */
/* ------------------------------------------------------------------ */

/** Stage box that must stay visible; tight so the hands fill ~55–65% of the width. */
const FRAME = { minX: -0.5, maxX: 0.5, minY: -0.31, maxY: 0.39, planeZ: 0.04 };

function frameCamera(camera: THREE.PerspectiveCamera, aspect: number) {
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const h = FRAME.maxY - FRAME.minY;
  const w = FRAME.maxX - FRAME.minX;
  const dist = Math.max(h / 2 / tanHalf, w / 2 / (tanHalf * aspect)) * 1.02;
  const cy = (FRAME.minY + FRAME.maxY) / 2;
  camera.aspect = aspect;
  camera.position.set(0, cy + 0.02, FRAME.planeZ + dist);
  camera.lookAt(0, cy, FRAME.planeZ);
  camera.updateProjectionMatrix();
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

type SegmentKind = 'lead' | 'sign' | 'gap' | 'rest';

export default function AslAvatarCanvas({
  glossTokens,
  facialCue = 'neutral',
  emotionTag = 'CALM',
  playKey = 0,
  speed = 1,
  loop = false,
  theme = 'dark',
  edition,
  title,
  className = '',
  showLabel = true,
  showControls = true,
  onTokenChange,
  onSequenceEnd,
}: AslAvatarCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLOListElement>(null);
  const speedId = useId();
  const [activeIndex, setActiveIndex] = useState(-1);
  const [finished, setFinished] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [speedChoice, setSpeedChoice] = useState(1);
  const [replayNonce, setReplayNonce] = useState(0);

  const resolvedEdition: AppMode = edition ?? (theme === 'kids' ? 'education' : 'corporate');
  const tokensKey = glossTokens.join(' ');
  const sequence = useMemo(() => buildSequence(tokensKey ? tokensKey.split(' ') : []), [tokensKey]);
  const sequenceRef = useRef<Sequence>(sequence);
  const playheadRef = useRef(0);
  const endedRef = useRef(false);
  const activeRef = useRef(-1);

  const effectiveSpeed = clamp(speed * speedChoice, MIN_SPEED, MAX_SPEED);
  const propsRef = useRef({ facialCue, emotionTag, speed: effectiveSpeed, loop, onTokenChange, onSequenceEnd });
  propsRef.current = { facialCue, emotionTag, speed: effectiveSpeed, loop, onTokenChange, onSequenceEnd };

  // Restart playback when tokens change or a replay is requested.
  useEffect(() => {
    sequenceRef.current = sequence;
    playheadRef.current = sequence.items.length > 0 ? -LEAD_IN_MS : 0;
    endedRef.current = false;
    setFinished(false);
  }, [sequence, playKey, replayNonce]);

  // Scene setup (rebuilt only when the edition changes).
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    let created: THREE.WebGLRenderer | null = null;
    try {
      created = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      created = null;
    }
    if (!created) {
      setWebglError(true);
      return;
    }
    const renderer = created;
    const style = EDITION_STYLES[resolvedEdition];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping; // keeps the palette rich and true
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    const backdrop = backdropTexture(style);
    scene.background = backdrop;
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 10);

    /* ---------- materials ---------- */
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: style.skin,
      roughness: 0.55,
      metalness: 0,
      sheen: 0.3,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(style.skinSheen),
      clearcoat: 0.05,
      clearcoatRoughness: 0.6,
    });
    // Dominant hand gets its own copy so its highlight can animate.
    const dominantSkinMat = skinMat.clone();
    dominantSkinMat.emissive = new THREE.Color('#000000');
    const nailMat = new THREE.MeshPhysicalMaterial({ color: style.nail, roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.3 });
    const lipMat = new THREE.MeshPhysicalMaterial({
      color: style.lips,
      roughness: 0.4,
      sheen: 0.4,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(style.lipsSheen),
      clearcoat: 0.22,
      clearcoatRoughness: 0.35,
      side: THREE.DoubleSide,
    });
    const interiorMat = new THREE.MeshStandardMaterial({ color: style.mouthInterior, roughness: 0.9 });
    const teethMat = new THREE.MeshPhysicalMaterial({ color: '#f6efe4', roughness: 0.3, clearcoat: 0.3 });
    const cuffMat = new THREE.MeshPhysicalMaterial({
      color: style.cuff,
      roughness: 0.45,
      sheen: 0.6,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(style.cuffPiping),
      clearcoat: 0.1,
    });
    const pipingMat = new THREE.MeshStandardMaterial({ color: style.cuffPiping, roughness: 0.4 });
    const materials: THREE.Material[] = [skinMat, dominantSkinMat, nailMat, lipMat, interiorMat, teethMat, cuffMat, pipingMat];

    /* ---------- three-point studio lighting ---------- */
    scene.add(new THREE.HemisphereLight(style.hemiSky, style.hemiGround, 0.55));
    const key = new THREE.DirectionalLight(style.key, 2.6); // soft warm key
    key.position.set(1.2, 1.6, 2.4);
    const rimA = new THREE.DirectionalLight(style.rimA, 3.4); // crisp rim, carves finger silhouettes
    rimA.position.set(-1.6, 1.1, -1.6);
    const rimB = new THREE.DirectionalLight(style.rimB, 2.2);
    rimB.position.set(1.7, 0.6, -1.5);
    const bounce = new THREE.DirectionalLight(style.bounce, 0.45); // gentle coloured bounce from below
    bounce.position.set(-0.6, -1.4, 1.2);
    const fill = new THREE.DirectionalLight('#ffffff', 0.35); // frontal fill keeps skin smooth
    fill.position.set(-1.2, 0.3, 2);
    scene.add(key, rimA, rimB, bounce, fill);

    /* ---------- floating lips (upper centre) ---------- */
    const mouth = new THREE.Group();
    mouth.position.copy(LIPS_POS);
    mouth.scale.setScalar(LIP_SCALE);
    scene.add(mouth);
    const lipsRig = new THREE.Group();
    mouth.add(lipsRig);
    const interior = new THREE.Mesh(new THREE.CircleGeometry(1, 48), interiorMat);
    interior.position.z = -0.002;
    const teethGeo = taperedCapsule(0.0034, 0.0034, 0.026, 16);
    teethGeo.translate(0, -0.013, 0);
    const teeth = new THREE.Mesh(teethGeo, teethMat);
    teeth.rotation.z = Math.PI / 2;
    teeth.position.set(0, -0.0028, -0.0025);
    const upperLip = new THREE.Mesh(lipGeometry(true), lipMat);
    const lowerLip = new THREE.Mesh(lipGeometry(false), lipMat);
    const upperInfluences = [0];
    const lowerInfluences = [0];
    upperLip.morphTargetInfluences = upperInfluences;
    lowerLip.morphTargetInfluences = lowerInfluences;
    lipsRig.add(interior, teeth, upperLip, lowerLip);

    /* ---------- floating hands ---------- */
    const makeArm = (side: 1 | -1): ArmRig => {
      // side +1 = signer's right / dominant (stage −x)
      const shoulderBase = new THREE.Vector3(-style.shoulderX * side, 0.25, 0);
      const hand = buildHand(side === 1 ? dominantSkinMat : skinMat, nailMat, cuffMat, pipingMat, side);
      scene.add(hand.group);
      const rest = resolveInto(side === 1 ? REST_RIGHT : REST_LEFT, makeResolved());
      const wristIk = bodyToIk(rest.pos, new THREE.Vector3());
      return {
        side,
        shoulderBase,
        shoulder: shoulderBase.clone(),
        pole: new THREE.Vector3(-0.6 * side, -1, -0.35).normalize(),
        hand,
        from: copyInto(rest, makeResolved()),
        target: copyInto(rest, makeResolved()),
        shown: copyInto(rest, makeResolved()),
        wristIk,
        prevWrist: wristIk.clone(),
      };
    };
    const rightArm = makeArm(1);
    const leftArm = makeArm(-1);
    const arms = [rightArm, leftArm];

    /* ---------- framing ---------- */
    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      renderer.setSize(w, h, false);
      frameCamera(camera, w / h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    /* ---------- animation state ---------- */
    let raf = 0;
    let last = performance.now();
    let segKey = '';
    let segStart = 0;
    let segDur = 1;
    let activity = 0;
    let spellAmount = 0;
    const lip: Viseme = { ...VIS_REST };
    const lipTarget: Viseme = { ...VIS_REST };
    const glowWarm = new THREE.Color('#ffb46b');
    const glowAmber = new THREE.Color('#f59e0b');

    const setRest = (arm: ArmRig) => resolveInto(arm.side === 1 ? REST_RIGHT : REST_LEFT, arm.target);

    const frame = (now: number) => {
      const dtMs = Math.min(100, now - last);
      const dt = dtMs / 1000;
      last = now;
      const p = propsRef.current;
      const seq = sequenceRef.current;
      const items = seq.items;

      playheadRef.current += dtMs * p.speed;
      const playhead = playheadRef.current;

      // Where are we on the timeline?
      const cycleLen = seq.total + LOOP_PAUSE_MS;
      const looping = p.loop && seq.total > 0;
      const t = looping && playhead >= 0 ? playhead % cycleLen : playhead;
      const cycle = looping && playhead >= 0 ? Math.floor(playhead / cycleLen) : 0;

      let kind: SegmentKind = 'rest';
      let idx = -1;
      if (items.length > 0 && (t < 0 || (looping && t >= cycleLen - LEAD_IN_MS))) {
        kind = 'lead';
      } else {
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const end = it.start + it.duration;
          if (t >= it.start && t < end) {
            kind = 'sign';
            idx = i;
            break;
          }
          if (t >= end && t < end + GAP_MS) {
            kind = 'gap';
            idx = i;
            break;
          }
        }
      }
      const item = idx >= 0 ? items[idx] : null;
      const u = item ? clamp((t - item.start) / item.duration, 0, 1) : 0;

      // Live targets for this segment.
      if (kind === 'sign' && item) {
        sampleItem(item, u, rightArm.target, leftArm.target);
      } else if (kind === 'lead') {
        sampleItem(items[0], 0, rightArm.target, leftArm.target);
      } else if (kind === 'gap' && items[idx + 1]) {
        sampleItem(items[idx + 1], 0, rightArm.target, leftArm.target);
      } else {
        setRest(rightArm);
        setRest(leftArm);
      }

      // New segment → snapshot what's on screen and ease from there.
      const segmentKey = `${kind}:${idx}:${cycle}`;
      if (segmentKey !== segKey) {
        segKey = segmentKey;
        segStart = playhead;
        segDur = kind === 'sign' ? SIGN_SETTLE_MS : kind === 'gap' ? GAP_MS : kind === 'lead' ? LEAD_IN_MS : REST_BLEND_MS;
        for (const arm of arms) copyInto(arm.shown, arm.from);
      }
      const segE = easeInOutCubic(clamp((playhead - segStart) / segDur, 0, 1));
      for (const arm of arms) mixInto(arm.from, arm.target, segE, arm.shown);

      // Report token changes (index stays on a sign through its trailing gap).
      if (idx !== activeRef.current) {
        activeRef.current = idx;
        setActiveIndex(idx);
        p.onTokenChange?.(idx, item?.token ?? null, item?.fingerspelled ?? false);
      }
      if (!p.loop && !endedRef.current && items.length > 0 && t > seq.total) {
        endedRef.current = true;
        setFinished(true);
        p.onSequenceEnd?.();
      }

      /* ---- hands ---- */
      const tSec = now / 1000;
      for (const arm of arms) {
        const idleY = Math.sin(tSec * 1.6 + arm.side) * 0.006 * style.idle;
        solveArm(arm, dt, style.amplitude, idleY);
      }

      // Dominant-hand highlight: warm while signing, amber while fingerspelling.
      const wristSpeed = rightArm.wristIk.distanceTo(rightArm.prevWrist) / Math.max(dt, 1e-3);
      rightArm.prevWrist.copy(rightArm.wristIk);
      leftArm.prevWrist.copy(leftArm.wristIk);
      const activityTarget = (kind === 'sign' ? 0.55 : 0) + clamp(wristSpeed * 0.9, 0, 0.45);
      activity += (activityTarget - activity) * damp(8, dt);
      spellAmount += ((item?.fingerspelled && kind === 'sign' ? 1 : 0) - spellAmount) * damp(8, dt);
      const highlight = Math.max(activity, spellAmount);
      dominantSkinMat.sheen = 0.3 + 0.7 * highlight;
      dominantSkinMat.sheenRoughness = 0.32;
      dominantSkinMat.sheenColor.copy(glowWarm).lerp(glowAmber, spellAmount);
      dominantSkinMat.emissive.copy(dominantSkinMat.sheenColor);
      dominantSkinMat.emissiveIntensity = 0.05 * Math.max(activity, spellAmount * 1.4);

      /* ---- lips: mouth the word, paced across the sign ---- */
      const cue = item?.facialCue ?? p.facialCue;
      if (kind === 'sign' && item) {
        sampleViseme(item.visemes, u, lipTarget);
        if (AFFIRMATIONS.has(item.token)) lipTarget.wide = Math.min(1.2, lipTarget.wide + 0.3);
      } else if (cue === 'eyebrows_up' || p.emotionTag === 'QUESTION') {
        mixViseme(VIS_REST, VIS_O, 0.18, lipTarget); // slightly parted, expectant
      } else if (p.emotionTag === 'URGENT') {
        lipTarget.open = 0;
        lipTarget.round = 0.1;
        lipTarget.wide = -0.15; // pressed
      } else {
        mixViseme(VIS_REST, VIS_REST, 0, lipTarget);
      }
      mixViseme(lip, lipTarget, damp(16, dt), lip);

      const width = 1 + lip.wide * 0.14 - lip.round * 0.3;
      lipsRig.scale.set(width, 1, 1 + lip.round * 0.45);
      lipsRig.position.z = lip.round * 0.006;
      const open = clamp(lip.open, 0, 1);
      upperInfluences[0] = open;
      lowerInfluences[0] = open;
      lowerLip.rotation.x = -lip.round * 0.18;
      lowerLip.position.y = -lip.round * 0.003;
      const gap = 0.0195 * open + lip.round * 0.003;
      interior.scale.set(0.026, Math.max(0.0004, gap * 0.55 + lip.round * 0.004), 1);
      interior.position.y = (0.0035 * open - 0.016 * open) / 2 - 0.001;
      mouth.position.y = LIPS_POS.y + Math.sin(tSec * 1.2) * 0.003 * style.idle; // gentle float

      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
      materials.forEach((m) => m.dispose());
      backdrop.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      activeRef.current = -1;
    };
  }, [resolvedEdition]);

  /* ---------- chrome state ---------- */
  const items = sequence.items;
  const activeItem = activeIndex >= 0 ? items[activeIndex] : undefined;
  const completedCount = finished ? items.length : Math.max(0, activeIndex);
  const chrome = CHROME[resolvedEdition];
  const accent = ACCENT[resolvedEdition];
  const stageTitle = title ?? (items.length > 0 ? items.map((it) => it.word).join(' ') : 'Waiting for a phrase');
  const sliderPct = ((speedChoice - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;

  // Keep the active step visible in the rail.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    if (activeIndex < 0) {
      if (completedCount === 0) rail.scrollTop = 0;
      return;
    }
    const step = rail.children.item(activeIndex);
    if (!(step instanceof HTMLElement)) return;
    const top = step.offsetTop;
    const bottom = top + step.offsetHeight;
    if (top < rail.scrollTop) rail.scrollTop = top;
    else if (bottom > rail.scrollTop + rail.clientHeight) rail.scrollTop = bottom - rail.clientHeight;
  }, [activeIndex, completedCount]);

  const prevItem = activeIndex > 0 ? items[activeIndex - 1] : undefined;
  const nextItem = activeIndex >= 0 ? items[activeIndex + 1] : undefined;

  return (
    <div
      className={`grid grid-cols-[60px_minmax(0,1fr)] overflow-hidden font-sans text-white ${chrome.root} ${
        className || 'relative h-full min-h-[18rem] w-full'
      }`}
    >
      {/* Left checklist rail */}
      <aside aria-label="Sign progress" className={`flex min-h-0 flex-col border-r ${chrome.border} ${chrome.rail}`}>
        <p className="pb-1.5 pt-3 text-center font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-white/55">
          Signs
        </p>
        <ol ref={railRef} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2 pb-2 [scrollbar-width:none]">
          {items.map((it, i) => {
            const done = i < completedCount;
            const current = i === activeIndex && !finished;
            return (
              <li
                key={`${i}-${it.token}`}
                aria-current={current ? 'step' : undefined}
                title={it.token}
                className="flex items-center justify-center"
              >
                <span
                  aria-hidden
                  className={`grid h-5 w-5 place-items-center rounded-[3px] transition-colors ${
                    done
                      ? 'border border-[#10B981] bg-[#10B981] text-white'
                      : current
                        ? chrome.activeBox
                        : 'border border-white/35 bg-transparent'
                  }`}
                >
                  {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  {current && <span className={`h-2 w-2 rounded-[2px] ${chrome.activeDot}`} />}
                </span>
                <span className="sr-only">
                  {it.word}
                  {done ? ', done' : current ? ', signing now' : ', upcoming'}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="border-t border-white/10 py-1.5 text-center font-mono text-[10px] tabular-nums text-white/60">
          {completedCount}/{items.length}
        </p>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-col">
        {/* Top bar */}
        <header className={`flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2 ${chrome.border} ${chrome.bar}`}>
          <h2 title={stageTitle} className={`truncate text-sm font-semibold leading-tight text-white ${title ? '' : 'capitalize'}`}>
            {stageTitle}
          </h2>
          <span className={`shrink-0 rounded-[4px] px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-[0.12em] ${chrome.badge}`}>
            {EDITION_STYLES[resolvedEdition].badge}
          </span>
        </header>

        {/* 3D stage */}
        <div className="relative min-h-0 flex-1">
          <div ref={stageRef} role="img" aria-label="3D signing hands and lips" className="absolute inset-0" />
          {webglError && (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-xs font-medium text-white/70">
              The 3D stage needs WebGL. Captions and fingerspelling still work.
            </p>
          )}
        </div>

        {/* Live caption bar */}
        {showLabel && (
          <div className={`flex min-w-0 shrink-0 items-center justify-center gap-2 border-t px-3 py-1.5 ${chrome.border} ${chrome.caption}`}>
            <p role="status" aria-live="polite" aria-atomic="true" className="flex min-w-0 items-center gap-2 text-sm font-semibold">
              {activeItem && !finished ? (
                <>
                  {prevItem && <span className="hidden truncate text-white/45 sm:inline">{prevItem.word}</span>}
                  <mark className={`truncate rounded-[4px] px-2 py-0.5 font-bold ${chrome.mark}`}>
                    {activeItem.fingerspelled ? activeItem.spelling?.split('').join('-') || activeItem.token : activeItem.word}
                  </mark>
                  {activeItem.fingerspelled && (
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-amber-300">fingerspell</span>
                  )}
                  {nextItem && <span className="hidden truncate text-white/45 sm:inline">{nextItem.word}</span>}
                </>
              ) : finished ? (
                <span className="flex items-center gap-1.5 text-white/80">
                  <Check className="h-4 w-4 text-[#10B981]" strokeWidth={3} /> Phrase complete
                </span>
              ) : (
                <span className="font-medium text-white/55">{items.length > 0 ? 'Get ready…' : 'Waiting for signs'}</span>
              )}
            </p>
          </div>
        )}

        {/* Bottom control dock */}
        {showControls && (
          <div className={`m-2 flex shrink-0 items-center gap-2.5 rounded-md border px-2.5 py-1.5 ${chrome.border} ${chrome.dock}`}>
            <label htmlFor={speedId} className="text-xs font-semibold text-white/85">
              Speed
            </label>
            <input
              id={speedId}
              type="range"
              min={SLIDER_MIN}
              max={SLIDER_MAX}
              step={SLIDER_STEP}
              value={speedChoice}
              aria-valuetext={`${speedChoice.toFixed(2)} times normal speed`}
              onChange={(e) => setSpeedChoice(e.currentTarget.valueAsNumber)}
              style={{ background: `linear-gradient(to right, ${accent} ${sliderPct}%, rgba(255,255,255,0.16) ${sliderPct}%)` }}
              className={`h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/60 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 ${chrome.thumb}`}
            />
            <output htmlFor={speedId} className={`w-11 text-right font-mono text-xs font-bold tabular-nums ${chrome.accentText}`}>
              {speedChoice.toFixed(2)}×
            </output>
            <button
              type="button"
              onClick={() => setReplayNonce((n) => n + 1)}
              disabled={items.length === 0}
              aria-label="Replay phrase"
              title="Replay phrase"
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60 disabled:cursor-not-allowed disabled:opacity-40 ${chrome.border}`}
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
