/**
 * Camera-based sign checking for Sign practice.
 *
 * Uses MediaPipe Hand Landmarker (21 landmarks per hand, runs locally in the
 * browser using same-origin assets) and compares the
 * signer's hand against the target sign from the ASL sign library:
 *  - handshape: per-finger extension measured from joint angles vs. HANDSHAPE_FINGERS
 *  - location:  hand height in the frame vs. the sign's starting location
 *  - hands:     two-handed signs need both hands in view
 * It checks the sign's starting pose (handshape + place), not its movement.
 */
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url&no-inline';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url&no-inline';
import { HANDSHAPE_FINGERS, LETTER_HANDSHAPES, getSign, normalizeGloss } from '../data/aslSignLibrary';

const MODEL_URL = `${import.meta.env.BASE_URL}mediapipe/hand_landmarker.task`;
const MODEL_INTEGRITY = 'sha256-+8KjAIDDxVcJO13fwzRpgTLrNBBEzO4yLM+LzzYHzeE=';

let landmarkerPromise = null;

async function loadHandModel() {
  const response = await fetch(MODEL_URL, {
    mode: 'same-origin',
    redirect: 'error',
    integrity: MODEL_INTEGRITY,
  });
  if (!response.ok) throw new Error('Could not load the bundled hand model.');
  return new Uint8Array(await response.arrayBuffer());
}

/** Lazily loads (once) the hand landmarker; tries the GPU delegate, then CPU. */
export function loadHandLandmarker() {
  landmarkerPromise ??= (async () => {
    const [{ HandLandmarker }, modelAssetBuffer] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      loadHandModel(),
    ]);
    const fileset = { wasmLoaderPath, wasmBinaryPath };
    const options = (delegate) => ({
      baseOptions: { modelAssetBuffer, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    });
    try {
      return await HandLandmarker.createFromOptions(fileset, options('GPU'));
    } catch {
      return HandLandmarker.createFromOptions(fileset, options('CPU'));
    }
  })().catch((err) => {
    landmarkerPromise = null; // allow a retry
    throw err;
  });
  return landmarkerPromise;
}

/* ------------------------------------------------------------------ */
/* Targets                                                             */
/* ------------------------------------------------------------------ */

/** Score needed, held for MATCH_HOLD_MS, to count as signed correctly. */
export const MATCH_THRESHOLD = 0.8;
export const MATCH_HOLD_MS = 700;

function zoneFor(pose) {
  if (pose.y >= 0.38) return 'face';
  if (pose.y >= -0.05) return 'chest';
  return 'waist';
}

/** One step for a library sign; one step per letter for fingerspelled words. */
export function buildPracticeSteps(gloss) {
  const sign = getSign(gloss);
  if (sign) {
    const first = sign.keyframes[0];
    return [{
      label: sign.english.split('/')[0].trim(),
      shape: first.right.shape,
      zone: zoneFor(first.right),
      twoHanded: sign.keyframes.some((kf) => kf.left),
    }];
  }
  return normalizeGloss(gloss)
    .replace(/[^A-Z]/g, '')
    .split('')
    .map((letter) => ({ label: letter, shape: LETTER_HANDSHAPES[letter] ?? 'S', zone: null, twoHanded: false }));
}

/* ------------------------------------------------------------------ */
/* Measurement                                                         */
/* ------------------------------------------------------------------ */

const FINGER_NAMES = ['thumb', 'index finger', 'middle finger', 'ring finger', 'pinky'];
/** Landmark chains (MCP, PIP, DIP, TIP) for index → pinky; 0 is the wrist. */
const CHAINS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];
/** The thumb is the hardest to read from a single camera, so it counts for less. */
const WEIGHTS = [0.5, 1, 1, 1, 1];

function toPoint(l, aspect) {
  // Normalised x and y have different units; scale x so angles are true.
  return { x: l.x * aspect, y: l.y, z: l.z * aspect };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Bend at joint b (0 = straight, π = folded back on itself). */
function bend(a, b, c) {
  const u = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
  const cos = (u.x * v.x + u.y * v.y + u.z * v.z) / (Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z) || 1);
  return Math.PI - Math.acos(Math.min(1, Math.max(-1, cos)));
}

export function measureHand(landmarks, aspect) {
  const p = landmarks.map((l) => toPoint(l, aspect));
  const wrist = p[0];
  const palm = dist(wrist, p[9]) || 1e-3;

  const fingers = CHAINS.map(([mcp, pip, dip, tip]) => {
    const total = bend(wrist, p[mcp], p[pip]) + bend(p[mcp], p[pip], p[dip]) + bend(p[pip], p[dip], p[tip]);
    // A straight finger bends ~0.2 rad in total; a tight fist ~3.6 rad.
    return Math.min(1, Math.max(0, 1 - (total - 0.2) / 3.2));
  });
  // Thumb: how far the tip sits from the index knuckle, in palm widths
  // (tucked / across the palm ≈ 0.6, spread out to the side ≈ 1.2+).
  const palmWidth = dist(p[5], p[17]) || 1e-3;
  const thumbReach = dist(p[4], p[5]) / palmWidth;
  const thumb = Math.min(1, Math.max(0, (thumbReach - 0.7) / 0.5));

  return { ext: [thumb, ...fingers], centerY: landmarks[9].y, size: palm };
}

/* ------------------------------------------------------------------ */
/* Evaluation                                                          */
/* ------------------------------------------------------------------ */

function zoneScore(zone, y) {
  if (zone === 'face') return y <= 0.45 ? { score: 1 } : { score: Math.max(0, 1 - (y - 0.45) / 0.3), hint: 'Bring your hand up near your face' };
  if (zone === 'chest') {
    if (y < 0.3) return { score: Math.max(0, 1 - (0.3 - y) / 0.25), hint: 'Lower your hand to chest height' };
    if (y > 0.85) return { score: Math.max(0, 1 - (y - 0.85) / 0.2), hint: 'Raise your hand to chest height' };
    return { score: 1 };
  }
  return y >= 0.6 ? { score: 1 } : { score: Math.max(0, 1 - (0.6 - y) / 0.3), hint: 'Lower your hand toward your waist' };
}

export function evaluatePose(hands, aspect, step) {
  if (hands.length === 0) return { score: 0, handshapeScore: 0, handsSeen: 0, hints: ['Show your hand to the camera'] };

  const measured = hands.map((h) => measureHand(h, aspect)).sort((a, b) => b.size - a.size);
  const main = measured[0];
  const target = HANDSHAPE_FINGERS[step.shape];

  let weighted = 0;
  let worst = { diff: 0, finger: 0 };
  for (let f = 0; f < 5; f++) {
    const diff = target[f] - main.ext[f];
    weighted += WEIGHTS[f] * Math.abs(diff);
    if (Math.abs(diff) * WEIGHTS[f] > Math.abs(worst.diff) * WEIGHTS[worst.finger]) worst = { diff, finger: f };
  }
  const handshapeScore = Math.max(0, 1 - weighted / WEIGHTS.reduce((a, b) => a + b, 0) / 0.6);

  const hints = [];
  if (Math.abs(worst.diff) > 0.3) {
    const name = FINGER_NAMES[worst.finger];
    if (worst.finger === 0) hints.push(worst.diff > 0 ? 'Move your thumb out to the side' : 'Tuck your thumb in');
    else hints.push(worst.diff > 0 ? `Straighten your ${name}` : `Curl your ${name}`);
  }

  // Location and hand count are requirements: if either is off, the score is
  // capped just below the match threshold so a good handshape alone can't pass.
  const capBelowMatch = MATCH_THRESHOLD - 0.05;
  let score = handshapeScore;
  if (step.zone) {
    const place = zoneScore(step.zone, main.centerY);
    score = 0.75 * handshapeScore + 0.25 * place.score;
    if (place.hint) hints.push(place.hint);
    if (place.score < 0.85) score = Math.min(score, capBelowMatch);
  }
  if (step.twoHanded && measured.length < 2) {
    score = Math.min(score * 0.6, capBelowMatch);
    hints.unshift('Use both hands for this sign');
  }
  return { score, handshapeScore, handsSeen: measured.length, hints };
}
