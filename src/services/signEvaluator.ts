/**
 * Camera-based sign checking for Sign practice.
 *
 * Uses MediaPipe Hand Landmarker (21 landmarks per hand, runs locally in the
 * browser; only the model and WASM runtime are downloaded) and compares the
 * signer's hand against the target sign from the ASL sign library:
 *  - handshape: per-finger extension measured from joint angles vs. HANDSHAPE_FINGERS
 *  - location:  hand height in the frame vs. the sign's starting location
 *  - hands:     two-handed signs need both hands in view
 * It checks the sign's starting pose (handshape + place), not its movement.
 */
import type { HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { HANDSHAPE_FINGERS, LETTER_HANDSHAPES, getSign, normalizeGloss, type Handshape, type HandPose } from '../data/aslSignLibrary';

/** Keep in sync with the installed @mediapipe/tasks-vision version (package.json). */
const MEDIAPIPE_VERSION = '1.2.3';
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let landmarkerPromise: Promise<HandLandmarker> | null = null;

/** Lazily loads (once) the hand landmarker; tries the GPU delegate, then CPU. */
export function loadHandLandmarker(): Promise<HandLandmarker> {
  landmarkerPromise ??= (async () => {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    const options = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO' as const,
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
  })().catch((err: unknown) => {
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

export type Zone = 'face' | 'chest' | 'waist';

export interface PracticeStep {
  /** What to show the learner ("dog", or a letter when fingerspelling). */
  label: string;
  shape: Handshape;
  /** Where the sign starts; null for fingerspelling (anywhere comfortable). */
  zone: Zone | null;
  twoHanded: boolean;
}

function zoneFor(pose: HandPose): Zone {
  if (pose.y >= 0.38) return 'face';
  if (pose.y >= -0.05) return 'chest';
  return 'waist';
}

/** One step for a library sign; one step per letter for fingerspelled words. */
export function buildPracticeSteps(gloss: string): PracticeStep[] {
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

const FINGER_NAMES = ['thumb', 'index finger', 'middle finger', 'ring finger', 'pinky'] as const;
/** Landmark chains (MCP, PIP, DIP, TIP) for index → pinky; 0 is the wrist. */
const CHAINS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
] as const;
/** The thumb is the hardest to read from a single camera, so it counts for less. */
const WEIGHTS = [0.5, 1, 1, 1, 1];

interface Point {
  x: number;
  y: number;
  z: number;
}

function toPoint(l: NormalizedLandmark, aspect: number): Point {
  // Normalised x and y have different units; scale x so angles are true.
  return { x: l.x * aspect, y: l.y, z: l.z * aspect };
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Bend at joint b (0 = straight, π = folded back on itself). */
function bend(a: Point, b: Point, c: Point): number {
  const u = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
  const cos = (u.x * v.x + u.y * v.y + u.z * v.z) / (Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z) || 1);
  return Math.PI - Math.acos(Math.min(1, Math.max(-1, cos)));
}

export interface HandMeasurement {
  /** thumb, index, middle, ring, pinky extension (1 = straight, 0 = curled). */
  ext: number[];
  /** Palm centre in normalised image coordinates (0 = top). */
  centerY: number;
  /** Palm size, used to pick the dominant (largest) hand. */
  size: number;
}

export function measureHand(landmarks: NormalizedLandmark[], aspect: number): HandMeasurement {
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

export interface PoseEvaluation {
  /** 0..1 overall match. */
  score: number;
  handshapeScore: number;
  handsSeen: number;
  /** Most useful correction first; empty when it already matches. */
  hints: string[];
}

function zoneScore(zone: Zone, y: number): { score: number; hint?: string } {
  if (zone === 'face') return y <= 0.45 ? { score: 1 } : { score: Math.max(0, 1 - (y - 0.45) / 0.3), hint: 'Bring your hand up near your face' };
  if (zone === 'chest') {
    if (y < 0.3) return { score: Math.max(0, 1 - (0.3 - y) / 0.25), hint: 'Lower your hand to chest height' };
    if (y > 0.85) return { score: Math.max(0, 1 - (y - 0.85) / 0.2), hint: 'Raise your hand to chest height' };
    return { score: 1 };
  }
  return y >= 0.6 ? { score: 1 } : { score: Math.max(0, 1 - (0.6 - y) / 0.3), hint: 'Lower your hand toward your waist' };
}

export function evaluatePose(hands: NormalizedLandmark[][], aspect: number, step: PracticeStep): PoseEvaluation {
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

  const hints: string[] = [];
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

