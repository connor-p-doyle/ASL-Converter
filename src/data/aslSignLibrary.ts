/**
 * ASL sign keyframe dictionary and kid-friendly visuals.
 *
 * COORDINATE FRAME (wrist targets relative to the signer, in metres-ish units):
 *   x: + = signer's RIGHT (dominant hand side), − = signer's left
 *   y: 0 = mid-chest, 0.25 = shoulders, 0.42 = chin, 0.47 = mouth, 0.62 = forehead, −0.25 = waist
 *   z: 0 = chest surface, + = toward the viewer (max comfortable reach ≈ 0.5)
 *
 * Leave room beyond each wrist for the hand and fingers, especially at the head
 * and when the hands meet. Keyframes approximate signs for the avatar rig.
 */
import type { FacialCue } from '../types/voiceOs';

export type Handshape =
  | 'A' | 'B' | 'C' | 'S' | '1' | '5' | 'F' | 'L' | 'O' | 'V' | 'X' | 'Y'
  | 'flat-O' | 'bent-B' | 'ILY' | 'H' | 'I' | 'R' | 'T' | 'bent-5' | 'bent-V' | 'relaxed';

export type PalmFacing = 'in' | 'out' | 'up' | 'down' | 'side';

type FingerValues = [thumb: number, index: number, middle: number, ring: number, pinky: number];

export interface HandPose {
  x: number;
  y: number;
  z: number;
  shape: Handshape;
  palm: PalmFacing;
  /** Overrides the shape's extension values for a partially flexed pose. */
  fingerExtension?: FingerValues;
  /** Lateral angles from each digit's resting axis, positive toward the pinky. */
  fingerSpreadDeg?: FingerValues;
  /** In-plane turn, clockwise as seen from the palm side. Zero points up, or forward for horizontal palms. */
  wristRotationDeg?: number;
}

export interface AslKeyframe {
  /** Normalised time within the sign, 0..1. */
  t: number;
  right: HandPose;
  /** Omit when the non-dominant hand rests. */
  left?: HandPose;
}

export interface KidVisual {
  emoji: string;
  /** Tailwind gradient classes for the card background. */
  color: string;
  scene: string;
}

export interface AslSignEntry {
  gloss: string;
  english: string;
  /** Plain-English "how to sign it" used by the practice mirror. */
  howTo: string;
  durationMs: number;
  facialCue?: FacialCue;
  keyframes: AslKeyframe[];
  kid?: KidVisual;
}

/* ------------------------------------------------------------------ */
/* Handshape → finger extension (thumb, index, middle, ring, pinky)    */
/* 1 = straight or open, 0 = fully curled or opposed in this rig.     */
/* ------------------------------------------------------------------ */

// Use slightly different flexion for each finger, even when the whole hand is open or folded.
// The thumb value also controls how far it rotates toward the opposing fingertips.
export const HANDSHAPE_FINGERS: Record<Handshape, FingerValues> = {
  A: [0.66, 0.08, 0.06, 0.04, 0.02],
  B: [0.23, 0.98, 0.98, 0.96, 0.93],
  C: [0.57, 0.55, 0.53, 0.50, 0.47],
  S: [0.18, 0.05, 0.04, 0.03, 0.02],
  '1': [0.14, 0.98, 0.10, 0.06, 0.04],
  '5': [0.94, 0.98, 0.97, 0.95, 0.92],
  F: [0.28, 0.22, 0.97, 0.94, 0.91],
  L: [0.95, 0.98, 0.10, 0.06, 0.04],
  O: [0.29, 0.36, 0.35, 0.33, 0.31],
  V: [0.16, 0.98, 0.96, 0.07, 0.04],
  X: [0.14, 0.49, 0.08, 0.05, 0.03],
  Y: [0.92, 0.10, 0.08, 0.06, 0.94],
  'flat-O': [0.44, 0.60, 0.58, 0.56, 0.55],
  'bent-B': [0.24, 0.64, 0.62, 0.59, 0.57],
  ILY: [0.94, 0.98, 0.12, 0.09, 0.94],
  H: [0.20, 0.98, 0.96, 0.08, 0.05],
  I: [0.16, 0.09, 0.07, 0.05, 0.95],
  R: [0.17, 0.96, 0.94, 0.08, 0.04],
  T: [0.30, 0.08, 0.06, 0.04, 0.03],
  'bent-5': [0.73, 0.71, 0.68, 0.64, 0.60],
  'bent-V': [0.22, 0.22, 0.24, 0.08, 0.05],
  relaxed: [0.36, 0.65, 0.61, 0.56, 0.53],
};

/* ------------------------------------------------------------------ */
/* Authoring helpers                                                   */
/* ------------------------------------------------------------------ */

type HandArticulation = Pick<HandPose, 'fingerExtension' | 'fingerSpreadDeg' | 'wristRotationDeg'>;

const h = (
  x: number,
  y: number,
  z: number,
  shape: Handshape,
  palm: PalmFacing = 'out',
  articulation?: HandArticulation,
): HandPose => ({
  x, y, z, shape, palm, ...articulation,
});
const k = (t: number, right: HandPose, left?: HandPose): AslKeyframe => ({ t, right, left });

const learnBase = h(-0.155, 0.03, 0.28, 'B', 'up', { wristRotationDeg: 85 });
const whenBase = h(-0.14, 0.12, 0.25, '1', 'in');
const nameBase = h(-0.13, 0.07, 0.28, 'H', 'in', { wristRotationDeg: 75 });
const morningBase = h(-0.045, 0.04, 0.20, 'B', 'down', { wristRotationDeg: -90 });

const waitSpread: FingerValues = [-28, -9, 0, 9, 18];
const waitFlexA: FingerValues = [0.76, 0.65, 0.93, 0.59, 0.89];
const waitFlexB: FingerValues = [0.76, 0.94, 0.62, 0.90, 0.55];
const waitRightOpen = h(0.20, 0.11, 0.33, '5', 'up', { fingerSpreadDeg: waitSpread, fingerExtension: waitFlexA });
const waitRightBent = h(0.20, 0.11, 0.33, 'bent-5', 'up', { fingerSpreadDeg: waitSpread, fingerExtension: waitFlexB });
const waitLeftOpen = h(-0.17, 0.06, 0.28, '5', 'up', { fingerSpreadDeg: waitSpread, fingerExtension: waitFlexA });
const waitLeftBent = h(-0.17, 0.06, 0.28, 'bent-5', 'up', { fingerSpreadDeg: waitSpread, fingerExtension: waitFlexB });
const crossedFingers: FingerValues = [0, 12, -12, 0, 0];

const SIGNS: AslSignEntry[] = [
  {
    gloss: 'HELLO', english: 'hello', durationMs: 900,
    howTo: 'Flat hand at your forehead, then salute outward.',
    keyframes: [
      k(0, h(0.16, 0.51, 0.13, 'B')),
      k(1, h(0.255, 0.49, 0.24, 'B')),
    ],
    kid: { emoji: '👋', color: 'from-amber-200 to-orange-300', scene: 'A friendly wave hello' },
  },
  {
    gloss: 'THANK-YOU', english: 'thank you', durationMs: 900,
    howTo: 'Flat fingertips at your chin, then move the hand forward and down.',
    keyframes: [k(0, h(0.075, 0.36, 0.31, 'B', 'in')), k(1, h(0.08, 0.22, 0.38, 'B', 'up'))],
    kid: { emoji: '🙏', color: 'from-pink-200 to-rose-300', scene: 'Saying thank you with a smile' },
  },
  {
    gloss: 'PLEASE', english: 'please', durationMs: 1000,
    howTo: 'Rub a flat hand in a circle on your chest.',
    keyframes: [
      k(0, h(0.02, 0.075, 0.1, 'B', 'in')), k(0.25, h(0.08, 0.135, 0.1, 'B', 'in')),
      k(0.5, h(0.12, 0.055, 0.1, 'B', 'in')), k(0.75, h(0.05, 0.005, 0.1, 'B', 'in')),
      k(1, h(0.02, 0.075, 0.1, 'B', 'in')),
    ],
    kid: { emoji: '🥺', color: 'from-violet-200 to-fuchsia-300', scene: 'Asking nicely' },
  },
  {
    gloss: 'YES', english: 'yes', durationMs: 800,
    howTo: 'Make a fist and nod it up and down like a head nodding.',
    keyframes: [
      k(0, h(0.14, 0.16, 0.3, 'S')), k(0.33, h(0.14, 0.06, 0.32, 'S', 'down')),
      k(0.66, h(0.14, 0.16, 0.3, 'S')), k(1, h(0.14, 0.06, 0.32, 'S', 'down')),
    ],
    kid: { emoji: '👍', color: 'from-lime-200 to-green-300', scene: 'A big happy yes' },
  },
  {
    gloss: 'NO', english: 'no', durationMs: 800,
    howTo: 'Snap your index and middle fingers closed onto your thumb.',
    keyframes: [
      k(0, h(0.14, 0.2, 0.3, 'V')), k(0.4, h(0.14, 0.2, 0.3, 'bent-V')),
      k(0.7, h(0.14, 0.2, 0.3, 'V')), k(1, h(0.14, 0.2, 0.3, 'bent-V')),
    ],
  },
  {
    gloss: 'ME', english: 'me / I', durationMs: 600,
    howTo: 'Point to the middle of your chest.',
    keyframes: [k(0, h(0.06, 0.1, 0.28, '1', 'in')), k(1, h(0.02, 0.1, 0.08, '1', 'in'))],
  },
  {
    gloss: 'YOU', english: 'you', durationMs: 600,
    howTo: 'Point straight at the person you are talking to.',
    keyframes: [k(0, h(0.1, 0.1, 0.22, '1', 'down')), k(1, h(0.04, 0.14, 0.48, '1', 'down'))],
  },
  {
    gloss: 'MY', english: 'my', durationMs: 600,
    howTo: 'Place a flat palm on your chest.',
    keyframes: [k(0, h(0.04, 0.1, 0.26, 'B', 'in')), k(1, h(0.02, 0.1, 0.08, 'B', 'in'))],
  },
  {
    gloss: 'WHAT', english: 'what', durationMs: 900, facialCue: 'eyebrows_furrowed',
    howTo: 'Both open hands palm-up, shake them slightly side to side.',
    keyframes: [
      k(0, h(0.18, -0.02, 0.3, '5', 'up'), h(-0.18, -0.02, 0.3, '5', 'up')),
      k(0.5, h(0.22, -0.02, 0.3, '5', 'up'), h(-0.22, -0.02, 0.3, '5', 'up')),
      k(1, h(0.16, -0.02, 0.3, '5', 'up'), h(-0.16, -0.02, 0.3, '5', 'up')),
    ],
  },
  {
    gloss: 'WHERE', english: 'where', durationMs: 900, facialCue: 'eyebrows_furrowed',
    howTo: 'Hold up your index finger and wag it side to side.',
    keyframes: [
      k(0, h(0.18, 0.26, 0.3, '1')), k(0.33, h(0.25, 0.26, 0.3, '1')),
      k(0.66, h(0.13, 0.26, 0.3, '1')), k(1, h(0.22, 0.26, 0.3, '1')),
    ],
    kid: { emoji: '🔍', color: 'from-sky-200 to-cyan-300', scene: 'Looking everywhere' },
  },
  {
    gloss: 'HOW', english: 'how', durationMs: 900, facialCue: 'eyebrows_furrowed',
    howTo: 'Bent hands knuckle-to-knuckle, roll them forward and open.',
    keyframes: [
      k(0, h(0.135, 0.05, 0.25, 'bent-B', 'down'), h(-0.135, 0.05, 0.25, 'bent-B', 'down')),
      k(0.50, h(0.13, 0.09, 0.29, 'bent-B', 'out'), h(-0.13, 0.09, 0.29, 'bent-B', 'out')),
      k(1, h(0.125, 0.12, 0.34, 'bent-B', 'up'), h(-0.125, 0.12, 0.34, 'bent-B', 'up')),
    ],
  },
  {
    gloss: 'MEETING', english: 'meeting', durationMs: 1000,
    howTo: 'Two open hands, fingers pointing up, close together into flat-O shapes.',
    keyframes: [
      k(0, h(0.24, 0.08, 0.3, '5', 'side'), h(-0.24, 0.08, 0.3, '5', 'side')),
      k(0.65, h(0.13, 0.08, 0.35, 'bent-5', 'side'), h(-0.13, 0.08, 0.29, 'bent-5', 'side')),
      k(1, h(0.105, 0.08, 0.35, 'flat-O', 'side'), h(-0.105, 0.08, 0.29, 'flat-O', 'side')),
    ],
  },
  {
    gloss: 'WORK', english: 'work', durationMs: 900,
    howTo: 'Tap your right fist on the back of your left fist twice.',
    keyframes: [
      k(0, h(0.155, 0.16, 0.34, 'S', 'down'), h(-0.065, 0, 0.28, 'S', 'down')),
      k(0.3, h(0.145, 0.09, 0.34, 'S', 'down'), h(-0.065, 0, 0.28, 'S', 'down')),
      k(0.6, h(0.155, 0.15, 0.34, 'S', 'down'), h(-0.065, 0, 0.28, 'S', 'down')),
      k(1, h(0.145, 0.09, 0.34, 'S', 'down'), h(-0.065, 0, 0.28, 'S', 'down')),
    ],
  },
  {
    gloss: 'TODAY', english: 'today', durationMs: 1100,
    howTo: 'Sign NOW (both bent hands drop), then DAY (index arm sweeps across).',
    keyframes: [
      k(0, h(0.155, 0.1, 0.32, 'Y', 'up'), h(-0.15, 0.1, 0.3, 'Y', 'up')),
      k(0.4, h(0.155, 0.025, 0.32, 'Y', 'up'), h(-0.15, 0.025, 0.3, 'Y', 'up')),
      k(0.6, h(0.225, 0.25, 0.32, '1'), h(-0.14, 0.025, 0.29, 'B', 'down')),
      k(1, h(0.045, 0.055, 0.41, '1'), h(-0.14, 0.025, 0.29, 'B', 'down')),
    ],
  },
  {
    gloss: 'TOMORROW', english: 'tomorrow', durationMs: 900,
    howTo: 'Thumb of an A-hand on your cheek, arc it forward.',
    keyframes: [
      k(0, h(0.19, 0.44, 0.16, 'A', 'side')),
      k(0.45, h(0.21, 0.49, 0.22, 'A', 'side')),
      k(1, h(0.24, 0.44, 0.28, 'A', 'side')),
    ],
  },
  {
    gloss: 'NOW', english: 'now', durationMs: 700,
    howTo: 'Both bent/Y hands in front of you drop down together.',
    keyframes: [
      k(0, h(0.15, 0.12, 0.3, 'Y', 'up'), h(-0.15, 0.12, 0.3, 'Y', 'up')),
      k(1, h(0.15, -0.02, 0.3, 'Y', 'up'), h(-0.15, -0.02, 0.3, 'Y', 'up')),
    ],
  },
  {
    gloss: 'TIME', english: 'time', durationMs: 800,
    howTo: 'Tap your index finger on the back of your other wrist, like a watch.',
    keyframes: [
      k(0, h(0.115, 0.14, 0.34, 'X', 'down'), h(-0.14, 0, 0.27, 'S', 'down')),
      k(0.5, h(0.085, 0.085, 0.34, 'X', 'down'), h(-0.14, 0, 0.27, 'S', 'down')),
      k(1, h(0.115, 0.14, 0.34, 'X', 'down'), h(-0.14, 0, 0.27, 'S', 'down')),
    ],
  },
  {
    gloss: 'HELP', english: 'help', durationMs: 900,
    howTo: 'Rest a thumbs-up fist on your other flat palm and lift both up.',
    keyframes: [
      k(0, h(0.095, 0.155, 0.24, 'A', 'side'), h(-0.08, 0.03, 0.31, 'B', 'up')),
      k(1, h(0.095, 0.295, 0.26, 'A', 'side'), h(-0.08, 0.17, 0.33, 'B', 'up')),
    ],
    kid: { emoji: '🤝', color: 'from-teal-200 to-emerald-300', scene: 'Friends helping each other' },
  },
  {
    gloss: 'NEED', english: 'need', durationMs: 800,
    howTo: 'Hooked index finger bends down firmly twice.',
    keyframes: [
      k(0, h(0.15, 0.12, 0.3, 'X', 'down')), k(0.4, h(0.15, 0.02, 0.33, 'X', 'down')),
      k(0.7, h(0.15, 0.12, 0.3, 'X', 'down')), k(1, h(0.15, 0.02, 0.33, 'X', 'down')),
    ],
  },
  {
    gloss: 'UNDERSTAND', english: 'understand', durationMs: 800,
    howTo: 'Fist beside your forehead, flick the index finger up.',
    keyframes: [k(0, h(0.16, 0.51, 0.15, 'S', 'in')), k(1, h(0.16, 0.52, 0.17, '1', 'in'))],
    kid: { emoji: '💡', color: 'from-yellow-200 to-amber-300', scene: 'A light bulb idea' },
  },
  {
    gloss: 'FINISH', english: 'finish / done', durationMs: 800,
    howTo: 'Both open hands palms-in, twist them out quickly.',
    keyframes: [
      k(0, h(0.12, 0.16, 0.28, '5', 'in'), h(-0.12, 0.16, 0.28, '5', 'in')),
      k(1, h(0.225, 0.14, 0.32, '5', 'out'), h(-0.225, 0.14, 0.32, '5', 'out')),
    ],
  },
  {
    gloss: 'GOOD', english: 'good', durationMs: 900,
    howTo: 'Flat fingertips at your chin, then lower the hand onto your other palm.',
    keyframes: [
      k(0, h(0.11, 0.305, 0.27, 'B', 'in'), h(-0.10, 0.06, 0.28, 'B', 'up')),
      k(1, h(0.105, 0.125, 0.33, 'B', 'up'), h(-0.10, 0.06, 0.28, 'B', 'up')),
    ],
    kid: { emoji: '⭐', color: 'from-yellow-200 to-orange-300', scene: 'A shiny gold star' },
  },
  {
    gloss: 'HAPPY', english: 'happy', durationMs: 1000,
    howTo: 'Brush a flat hand up your chest in small circles.',
    keyframes: [
      k(0, h(0.03, 0.04, 0.1, 'B', 'in')), k(0.33, h(0.05, 0.2, 0.13, 'B', 'in')),
      k(0.66, h(0.03, 0.04, 0.1, 'B', 'in')), k(1, h(0.05, 0.2, 0.13, 'B', 'in')),
    ],
    kid: { emoji: '😄', color: 'from-yellow-200 to-lime-300', scene: 'A big sunny smile' },
  },
  {
    gloss: 'LOVE', english: 'love', durationMs: 1000,
    howTo: 'Cross both fists over your heart, like a hug.',
    keyframes: [
      k(0, h(0.15, 0.02, 0.3, 'S', 'in'), h(-0.15, 0.02, 0.3, 'S', 'in')),
      k(1, h(-0.06, 0.12, 0.08, 'S', 'in'), h(0.06, 0.12, 0.08, 'S', 'in')),
    ],
    kid: { emoji: '❤️', color: 'from-rose-200 to-pink-300', scene: 'A warm hug full of hearts' },
  },
  {
    gloss: 'PLAY', english: 'play', durationMs: 900,
    howTo: 'Shake both Y-hands (thumb and pinky out) back and forth.',
    keyframes: [
      k(0, h(0.18, 0.06, 0.3, 'Y', 'in'), h(-0.18, 0.06, 0.3, 'Y', 'in')),
      k(0.33, h(0.2, 0.1, 0.3, 'Y', 'side'), h(-0.2, 0.1, 0.3, 'Y', 'side')),
      k(0.66, h(0.18, 0.06, 0.3, 'Y', 'in'), h(-0.18, 0.06, 0.3, 'Y', 'in')),
      k(1, h(0.2, 0.1, 0.3, 'Y', 'side'), h(-0.2, 0.1, 0.3, 'Y', 'side')),
    ],
    kid: { emoji: '⚽', color: 'from-green-200 to-emerald-300', scene: 'Playing ball in the park' },
  },
  {
    gloss: 'EAT', english: 'eat', durationMs: 800,
    howTo: 'Bring your fingertips (flat-O) to your mouth twice.',
    keyframes: [
      k(0, h(0.05, 0.46, 0.16, 'flat-O', 'in')), k(0.4, h(0.03, 0.47, 0.07, 'flat-O', 'in')),
      k(0.7, h(0.05, 0.46, 0.16, 'flat-O', 'in')), k(1, h(0.03, 0.47, 0.07, 'flat-O', 'in')),
    ],
    kid: { emoji: '🍎', color: 'from-red-200 to-orange-300', scene: 'A yummy apple snack' },
  },
  {
    gloss: 'DOG', english: 'dog', durationMs: 1000,
    howTo: 'Pat your leg, then snap your fingers, like calling a dog.',
    keyframes: [
      k(0, h(0.2, -0.26, 0.14, 'B', 'in')), k(0.35, h(0.2, -0.18, 0.18, 'B', 'in')),
      k(0.7, h(0.18, 0.06, 0.26, 'flat-O')), k(1, h(0.18, 0.08, 0.26, 'X')),
    ],
    kid: { emoji: '🐶', color: 'from-amber-200 to-yellow-300', scene: 'A playful puppy wagging its tail' },
  },
  {
    gloss: 'CAT', english: 'cat', durationMs: 1000,
    howTo: 'Pinch beside your mouth and pull outward, like stroking whiskers.',
    keyframes: [
      k(0, h(0.07, 0.47, 0.12, 'F', 'side')), k(0.5, h(0.22, 0.47, 0.15, 'F', 'side')),
      k(0.6, h(0.07, 0.47, 0.12, 'F', 'side')), k(1, h(0.22, 0.47, 0.15, 'F', 'side')),
    ],
    kid: { emoji: '🐱', color: 'from-orange-200 to-amber-300', scene: 'A fluffy kitten with whiskers' },
  },
  {
    gloss: 'BIRD', english: 'bird', durationMs: 900,
    howTo: 'Index and thumb at your mouth open and close like a beak.',
    keyframes: [
      k(0, h(0.05, 0.47, 0.14, 'L', 'side')), k(0.33, h(0.05, 0.47, 0.14, 'flat-O', 'side')),
      k(0.66, h(0.05, 0.47, 0.14, 'L', 'side')), k(1, h(0.05, 0.47, 0.14, 'flat-O', 'side')),
    ],
    kid: { emoji: '🐦', color: 'from-sky-200 to-blue-300', scene: 'A little bird singing in a tree' },
  },
  {
    gloss: 'MOM', english: 'mom', durationMs: 800,
    howTo: 'Open hand, tap your thumb on your chin twice.',
    keyframes: [
      k(0, h(0.05, 0.42, 0.13, '5', 'side')), k(0.4, h(0.04, 0.42, 0.05, '5', 'side')),
      k(0.7, h(0.05, 0.42, 0.13, '5', 'side')), k(1, h(0.04, 0.42, 0.05, '5', 'side')),
    ],
    kid: { emoji: '👩', color: 'from-fuchsia-200 to-pink-300', scene: 'Mom giving a big hug' },
  },
  {
    gloss: 'QUESTION', english: 'question', durationMs: 900,
    howTo: 'With your palm forward, trace a small question mark in the air and hook your index finger as you finish.',
    keyframes: [
      k(0, h(0.10, 0.23, 0.30, '1')),
      k(0.20, h(0.16, 0.30, 0.30, '1')),
      k(0.40, h(0.22, 0.25, 0.30, '1', 'out', { wristRotationDeg: -12 })),
      k(0.70, h(0.16, 0.16, 0.30, 'X')),
      k(1, h(0.16, 0.10, 0.32, 'X')),
    ],
    kid: { emoji: '❓', color: 'from-violet-200 to-indigo-300', scene: 'Asking a question in class' },
  },
  {
    gloss: 'LEARN', english: 'learn', durationMs: 950,
    howTo: 'Pick up imaginary information from your flat, upturned palm. Bring your gathered fingertips to your forehead.',
    keyframes: [
      k(0, h(0.07, 0.10, 0.35, 'C', 'down', { wristRotationDeg: 40 }), learnBase),
      k(0.22, h(0.06, 0.075, 0.36, 'flat-O', 'down', { wristRotationDeg: 40 }), learnBase),
      k(0.58, h(0.205, 0.37, 0.27, 'flat-O', 'in', { wristRotationDeg: 20 }), learnBase),
      k(1, h(0.245, 0.49, 0.19, 'flat-O', 'in'), learnBase),
    ],
    kid: { emoji: '📚', color: 'from-sky-200 to-blue-300', scene: 'Learning something from a book' },
  },
  {
    gloss: 'FRIEND', english: 'friend', durationMs: 1000,
    howTo: 'Hook your index fingers together. Separate them, switch which hand is on top, and hook them together again.',
    keyframes: [
      k(0, h(0.10, 0.13, 0.30, 'X', 'down', { wristRotationDeg: 85 }), h(-0.10, 0.05, 0.30, 'X', 'up', { wristRotationDeg: 85 })),
      k(0.24, h(0.105, 0.11, 0.33, 'X', 'down', { wristRotationDeg: 85 }), h(-0.105, 0.06, 0.28, 'X', 'up', { wristRotationDeg: 85 })),
      k(0.55, h(0.14, 0.08, 0.34, 'X', 'in', { wristRotationDeg: 85 }), h(-0.14, 0.09, 0.29, 'X', 'in', { wristRotationDeg: -85 })),
      k(0.82, h(0.105, 0.06, 0.33, 'X', 'up', { wristRotationDeg: -85 }), h(-0.105, 0.11, 0.28, 'X', 'down', { wristRotationDeg: -85 })),
      k(1, h(0.105, 0.06, 0.33, 'X', 'up', { wristRotationDeg: -85 }), h(-0.105, 0.11, 0.28, 'X', 'down', { wristRotationDeg: -85 })),
    ],
    kid: { emoji: '🤝', color: 'from-amber-200 to-orange-300', scene: 'Two friends greeting each other' },
  },
  {
    gloss: 'MORNING', english: 'morning', durationMs: 900,
    howTo: 'Hold your non-dominant forearm across your body. Raise your palm-up dominant hand from below it, like the sun rising.',
    keyframes: [
      k(0, h(0.185, 0.015, 0.31, 'B', 'up'), morningBase),
      k(0.45, h(0.185, 0.09, 0.31, 'B', 'up'), morningBase),
      k(1, h(0.165, 0.24, 0.28, 'bent-B', 'in'), morningBase),
    ],
    kid: { emoji: '🌅', color: 'from-orange-200 to-amber-300', scene: 'The sun rising over the horizon' },
  },
  {
    gloss: 'SORRY', english: 'sorry', durationMs: 1050,
    howTo: 'Make an A-hand fist with your thumb beside your index finger. Rub the fist in small circles on your chest.',
    keyframes: [
      k(0, h(0.04, 0.14, 0.09, 'A', 'in')),
      k(0.125, h(-0.01, 0.09, 0.09, 'A', 'in')),
      k(0.25, h(0.04, 0.04, 0.09, 'A', 'in')),
      k(0.375, h(0.09, 0.09, 0.09, 'A', 'in')),
      k(0.5, h(0.04, 0.14, 0.09, 'A', 'in')),
      k(0.625, h(-0.01, 0.09, 0.09, 'A', 'in')),
      k(0.75, h(0.04, 0.04, 0.09, 'A', 'in')),
      k(0.875, h(0.09, 0.09, 0.09, 'A', 'in')),
      k(1, h(0.04, 0.14, 0.09, 'A', 'in')),
    ],
    kid: { emoji: '💛', color: 'from-amber-200 to-yellow-300', scene: 'Apologizing to a friend' },
  },
  {
    gloss: 'WELCOME', english: 'welcome / invite in', durationMs: 850,
    howTo: 'Reach forward and slightly to your dominant side with a flat palm up, then sweep your hand in toward your torso.',
    keyframes: [
      k(0, h(0.21, 0.04, 0.35, 'B', 'up', { wristRotationDeg: 20 })),
      k(0.50, h(0.18, 0.03, 0.28, 'B', 'up', { wristRotationDeg: -10 })),
      k(1, h(0.07, 0.03, 0.14, 'B', 'up', { wristRotationDeg: -55 })),
    ],
    kid: { emoji: '🚪', color: 'from-emerald-200 to-teal-300', scene: 'Welcoming someone through the door' },
  },
  {
    gloss: 'NAME', english: 'name', durationMs: 800,
    howTo: 'Extend your index and middle fingers together on each hand. Cross the pairs and tap the dominant pair on the other pair twice.',
    keyframes: [
      k(0, h(0.09, 0.20, 0.32, 'H', 'down', { wristRotationDeg: 48 }), nameBase),
      k(0.26, h(0.09, 0.14, 0.33, 'H', 'down', { wristRotationDeg: 48 }), nameBase),
      k(0.51, h(0.09, 0.19, 0.32, 'H', 'down', { wristRotationDeg: 48 }), nameBase),
      k(0.78, h(0.09, 0.14, 0.33, 'H', 'down', { wristRotationDeg: 48 }), nameBase),
      k(1, h(0.09, 0.14, 0.33, 'H', 'down', { wristRotationDeg: 48 }), nameBase),
    ],
    kid: { emoji: '🏷️', color: 'from-blue-200 to-indigo-300', scene: 'Writing your name on a name tag' },
  },
  {
    gloss: 'WHEN', english: 'when?', durationMs: 1050, facialCue: 'eyebrows_furrowed',
    howTo: 'Hold your non-dominant index finger upright. Circle its tip once with your dominant index finger, then touch the tips together.',
    keyframes: [
      k(0, h(0.085, 0.24, 0.34, '1', 'down', { wristRotationDeg: 85 }), whenBase),
      k(0.22, h(0.065, 0.30, 0.33, '1', 'down', { wristRotationDeg: 70 }), whenBase),
      k(0.45, h(0.135, 0.26, 0.34, '1', 'down', { wristRotationDeg: 75 }), whenBase),
      k(0.69, h(0.125, 0.19, 0.36, '1', 'down', { wristRotationDeg: 85 }), whenBase),
      k(0.88, h(0.065, 0.20, 0.36, '1', 'down', { wristRotationDeg: 88 }), whenBase),
      k(1, h(0.085, 0.24, 0.34, '1', 'down', { wristRotationDeg: 85 }), whenBase),
    ],
    kid: { emoji: '📅', color: 'from-sky-200 to-cyan-300', scene: 'Asking when something will happen' },
  },
  {
    gloss: 'WHY', english: 'why', durationMs: 850, facialCue: 'eyebrows_furrowed',
    howTo: 'Touch your forehead with your fingertips. Move your hand forward and down into a Y-hand with the palm still facing you.',
    keyframes: [
      k(0, h(0.18, 0.48, 0.15, 'B', 'in')),
      k(0.45, h(0.20, 0.41, 0.21, 'Y', 'in', { wristRotationDeg: 8 })),
      k(1, h(0.21, 0.29, 0.30, 'Y', 'in')),
    ],
    kid: { emoji: '🤔', color: 'from-purple-200 to-violet-300', scene: 'Wondering why something happened' },
  },
  {
    gloss: 'TEAM', english: 'team', durationMs: 1050,
    howTo: 'Make two T-hands with your thumbs tucked between index and middle fingers. Start with your hands together, then trace a horizontal circle and bring them back together.',
    keyframes: [
      k(0, h(0.10, 0.12, 0.20, 'T'), h(-0.10, 0.12, 0.18, 'T')),
      k(0.25, h(0.145, 0.12, 0.24, 'T'), h(-0.145, 0.12, 0.24, 'T')),
      k(0.50, h(0.185, 0.12, 0.33, 'T', 'side'), h(-0.185, 0.12, 0.33, 'T', 'side')),
      k(0.75, h(0.125, 0.12, 0.41, 'T', 'in'), h(-0.125, 0.12, 0.41, 'T', 'in')),
      k(1, h(0.095, 0.12, 0.40, 'T', 'in'), h(-0.095, 0.12, 0.38, 'T', 'in')),
    ],
    kid: { emoji: '🏅', color: 'from-green-200 to-emerald-300', scene: 'A team gathering before a game' },
  },
  {
    gloss: 'IDEA', english: 'idea', durationMs: 800,
    howTo: 'Touch your forehead with the tip of your extended pinky, then move the I-hand outward and up.',
    keyframes: [
      k(0, h(0.15, 0.48, 0.10, 'I', 'in', { wristRotationDeg: 25 })),
      k(0.42, h(0.18, 0.51, 0.15, 'I', 'in', { wristRotationDeg: 15 })),
      k(1, h(0.23, 0.55, 0.20, 'I', 'out')),
    ],
    kid: { emoji: '💡', color: 'from-yellow-200 to-amber-300', scene: 'A light bulb switching on' },
  },
  {
    gloss: 'AGREE', english: 'agree', durationMs: 1000,
    howTo: 'Point to your forehead, then slide a Y-hand between yourself and the person you agree with.',
    keyframes: [
      k(0, h(0.15, 0.49, 0.15, '1', 'in', { wristRotationDeg: 25 })),
      k(0.38, h(0.13, 0.18, 0.19, 'Y', 'down')),
      k(0.60, h(0.13, 0.18, 0.37, 'Y', 'down')),
      k(0.78, h(0.13, 0.18, 0.24, 'Y', 'down')),
      k(1, h(0.13, 0.18, 0.39, 'Y', 'down')),
    ],
    kid: { emoji: '🤝', color: 'from-teal-200 to-cyan-300', scene: 'Two people agreeing on a plan' },
  },
  {
    gloss: 'WAIT', english: 'wait', durationMs: 1000,
    howTo: 'Hold both hands palm-up in front of you with the fingers loose and spread. Wiggle your fingers in place.',
    keyframes: [
      k(0, waitRightOpen, waitLeftBent),
      k(0.25, waitRightBent, waitLeftOpen),
      k(0.50, waitRightOpen, waitLeftBent),
      k(0.75, waitRightBent, waitLeftOpen),
      k(1, waitRightOpen, waitLeftBent),
    ],
    kid: { emoji: '⏳', color: 'from-yellow-200 to-orange-300', scene: 'Waiting for your turn' },
  },
  {
    gloss: 'READY', english: 'ready', durationMs: 750,
    howTo: 'Cross your index and middle fingers on each hand. Start with both R-hands close in front of you, then move them sharply apart.',
    keyframes: [
      k(0, h(0.11, 0.14, 0.34, 'R', 'down', { fingerSpreadDeg: crossedFingers, wristRotationDeg: 32 }), h(-0.11, 0.14, 0.29, 'R', 'down', { fingerSpreadDeg: crossedFingers, wristRotationDeg: -32 })),
      k(0.68, h(0.175, 0.14, 0.30, 'R', 'down', { fingerSpreadDeg: crossedFingers }), h(-0.175, 0.14, 0.30, 'R', 'down', { fingerSpreadDeg: crossedFingers })),
      k(1, h(0.175, 0.14, 0.30, 'R', 'down', { fingerSpreadDeg: crossedFingers }), h(-0.175, 0.14, 0.30, 'R', 'down', { fingerSpreadDeg: crossedFingers })),
    ],
    kid: { emoji: '🚦', color: 'from-lime-200 to-green-300', scene: 'Ready for the light to turn green' },
  },
];

/** Rest pose used between signs and when idle. */
export const REST_POSE: AslKeyframe = k(
  0,
  h(0.16, -0.09, 0.24, 'relaxed', 'in'),
  h(-0.16, -0.09, 0.24, 'relaxed', 'in'),
);

// These endings need a short release before blending into the next sign.
const RELEASE_TO_REST = new Set([
  'FRIEND', 'GOOD', 'HELP', 'HOW', 'MEETING', 'MORNING', 'NAME',
  'PLEASE', 'SORRY', 'TEAM', 'TIME', 'TODAY', 'WHEN', 'WORK',
]);

function withRestRelease(sign: AslSignEntry): AslSignEntry {
  const releaseEnd = sign.durationMs + 140;
  const durationMs = releaseEnd + 90;
  return {
    ...sign,
    durationMs,
    keyframes: [
      ...sign.keyframes.map((frame) => ({ ...frame, t: frame.t * sign.durationMs / durationMs })),
      { ...REST_POSE, t: releaseEnd / durationMs },
      { ...REST_POSE, t: 1 },
    ],
  };
}

export const ASL_SIGN_LIBRARY: Readonly<Record<string, AslSignEntry>> = Object.fromEntries(
  SIGNS.map((sign) => [sign.gloss, RELEASE_TO_REST.has(sign.gloss) ? withRestRelease(sign) : sign]),
);

/** Fingerspelling happens just in front of the dominant shoulder. */
export const FINGERSPELL_POSITION = { x: 0.2, y: 0.24, z: 0.3 } as const;

export function normalizeGloss(token: string): string {
  return token.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function getSign(token: string): AslSignEntry | undefined {
  return ASL_SIGN_LIBRARY[normalizeGloss(token)];
}

/** True when the avatar has no keyframes and must fingerspell the token. */
export function needsFingerspelling(token: string): boolean {
  return getSign(token) === undefined;
}

/** Default visual for tokens without a kid mapping. */
export function getKidVisual(token: string): KidVisual {
  return (
    getSign(token)?.kid ?? {
      emoji: '🔤',
      color: 'from-slate-100 to-slate-200',
      scene: `Spelling ${normalizeGloss(token)} letter by letter`,
    }
  );
}

/** Rough handshape for each fingerspelled letter, used by the 3D avatar. */
export const LETTER_HANDSHAPES: Record<string, Handshape> = {
  A: 'A', B: 'B', C: 'C', D: '1', E: 'bent-B', F: 'F', G: '1', H: 'V', I: 'Y', J: 'Y', K: 'V',
  L: 'L', M: 'S', N: 'S', O: 'O', P: 'V', Q: 'L', R: 'V', S: 'S', T: 'S', U: 'V', V: 'V',
  W: '5', X: 'X', Y: 'Y', Z: '1',
};
