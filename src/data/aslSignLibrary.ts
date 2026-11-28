/**
 * PERSON 2 — ASL sign keyframe dictionary (30 signs) + kid-friendly visuals.
 *
 * COORDINATE FRAME (signer's own body, in metres-ish units):
 *   x: + = signer's RIGHT (dominant hand side), − = signer's left
 *   y: 0 = mid-chest, 0.25 = shoulders, 0.42 = chin, 0.47 = mouth, 0.62 = forehead, −0.25 = waist
 *   z: 0 = chest surface, + = toward the viewer (max comfortable reach ≈ 0.5)
 *
 * Keyframes are hand-authored approximations of each sign's location + movement,
 * good enough for a stylised avatar. Refine them, or replace them with mocap /
 * MediaPipe-recorded data later; the shape of `AslSignEntry` is the contract.
 */
import type { FacialCue } from '../types/voiceOs';

export type Handshape =
  | 'A' | 'B' | 'C' | 'S' | '1' | '5' | 'F' | 'L' | 'O' | 'V' | 'X' | 'Y'
  | 'flat-O' | 'bent-B' | 'ILY';

export type PalmFacing = 'in' | 'out' | 'up' | 'down' | 'side';

export interface HandPose {
  x: number;
  y: number;
  z: number;
  shape: Handshape;
  palm: PalmFacing;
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
/* 1 = straight, 0.5 = bent / curved, 0 = folded into the palm.        */
/* ------------------------------------------------------------------ */

export const HANDSHAPE_FINGERS: Record<Handshape, [number, number, number, number, number]> = {
  A: [0.6, 0, 0, 0, 0],
  B: [0.2, 1, 1, 1, 1],
  C: [0.6, 0.5, 0.5, 0.5, 0.5],
  S: [0.2, 0, 0, 0, 0],
  '1': [0.1, 1, 0, 0, 0],
  '5': [1, 1, 1, 1, 1],
  F: [0.4, 0.3, 1, 1, 1],
  L: [1, 1, 0, 0, 0],
  O: [0.4, 0.4, 0.4, 0.4, 0.4],
  V: [0.1, 1, 1, 0, 0],
  X: [0.1, 0.5, 0, 0, 0],
  Y: [1, 0, 0, 0, 1],
  'flat-O': [0.5, 0.6, 0.6, 0.6, 0.6],
  'bent-B': [0.2, 0.6, 0.6, 0.6, 0.6],
  ILY: [1, 1, 0, 0, 1],
};

/* ------------------------------------------------------------------ */
/* Authoring helpers                                                   */
/* ------------------------------------------------------------------ */

const h = (x: number, y: number, z: number, shape: Handshape, palm: PalmFacing = 'out'): HandPose => ({
  x, y, z, shape, palm,
});
const k = (t: number, right: HandPose, left?: HandPose): AslKeyframe => ({ t, right, left });

/* ------------------------------------------------------------------ */
/* The 30-sign library                                                 */
/* ------------------------------------------------------------------ */

const SIGNS: AslSignEntry[] = [
  {
    gloss: 'HELLO', english: 'hello', durationMs: 900,
    howTo: 'Flat hand at your forehead, then salute outward.',
    keyframes: [k(0, h(0.12, 0.62, 0.12, 'B')), k(1, h(0.32, 0.6, 0.28, 'B'))],
    kid: { emoji: '👋', color: 'from-amber-200 to-orange-300', scene: 'A friendly wave hello' },
  },
  {
    gloss: 'THANK-YOU', english: 'thank you', durationMs: 900,
    howTo: 'Flat fingertips at your chin, then move the hand forward and down.',
    keyframes: [k(0, h(0.03, 0.43, 0.1, 'B', 'in')), k(1, h(0.08, 0.22, 0.38, 'B', 'up'))],
    kid: { emoji: '🙏', color: 'from-pink-200 to-rose-300', scene: 'Saying thank you with a smile' },
  },
  {
    gloss: 'PLEASE', english: 'please', durationMs: 1000,
    howTo: 'Rub a flat hand in a circle on your chest.',
    keyframes: [
      k(0, h(0.02, 0.1, 0.1, 'B', 'in')), k(0.25, h(0.08, 0.16, 0.1, 'B', 'in')),
      k(0.5, h(0.12, 0.08, 0.1, 'B', 'in')), k(0.75, h(0.05, 0.03, 0.1, 'B', 'in')),
      k(1, h(0.02, 0.1, 0.1, 'B', 'in')),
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
      k(0, h(0.14, 0.2, 0.3, 'V')), k(0.4, h(0.14, 0.2, 0.3, 'flat-O')),
      k(0.7, h(0.14, 0.2, 0.3, 'V')), k(1, h(0.14, 0.2, 0.3, 'flat-O')),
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
      k(0, h(0.04, 0.05, 0.25, 'bent-B', 'down'), h(-0.04, 0.05, 0.25, 'bent-B', 'down')),
      k(1, h(0.06, 0.12, 0.34, 'bent-B', 'up'), h(-0.06, 0.12, 0.34, 'bent-B', 'up')),
    ],
  },
  {
    gloss: 'MEETING', english: 'meeting', durationMs: 1000,
    howTo: 'Two open hands, fingers pointing up, close together into flat-O shapes.',
    keyframes: [
      k(0, h(0.24, 0.08, 0.3, '5', 'side'), h(-0.24, 0.08, 0.3, '5', 'side')),
      k(1, h(0.05, 0.08, 0.3, 'flat-O', 'side'), h(-0.05, 0.08, 0.3, 'flat-O', 'side')),
    ],
  },
  {
    gloss: 'WORK', english: 'work', durationMs: 900,
    howTo: 'Tap your right fist on the back of your left fist twice.',
    keyframes: [
      k(0, h(0.05, 0.14, 0.3, 'S', 'down'), h(-0.05, 0.0, 0.3, 'S', 'down')),
      k(0.3, h(0.03, 0.04, 0.3, 'S', 'down'), h(-0.05, 0.0, 0.3, 'S', 'down')),
      k(0.6, h(0.05, 0.12, 0.3, 'S', 'down'), h(-0.05, 0.0, 0.3, 'S', 'down')),
      k(1, h(0.03, 0.04, 0.3, 'S', 'down'), h(-0.05, 0.0, 0.3, 'S', 'down')),
    ],
  },
  {
    gloss: 'TODAY', english: 'today', durationMs: 1100,
    howTo: 'Sign NOW (both bent hands drop), then DAY (index arm sweeps across).',
    keyframes: [
      k(0, h(0.15, 0.1, 0.3, 'Y', 'up'), h(-0.15, 0.1, 0.3, 'Y', 'up')),
      k(0.4, h(0.15, -0.02, 0.3, 'Y', 'up'), h(-0.15, -0.02, 0.3, 'Y', 'up')),
      k(0.6, h(0.22, 0.25, 0.3, '1'), h(-0.12, -0.02, 0.3, 'B', 'down')),
      k(1, h(-0.05, 0.02, 0.32, '1'), h(-0.12, -0.02, 0.3, 'B', 'down')),
    ],
  },
  {
    gloss: 'TOMORROW', english: 'tomorrow', durationMs: 900,
    howTo: 'Thumb of an A-hand on your cheek, arc it forward.',
    keyframes: [k(0, h(0.14, 0.5, 0.06, 'A', 'side')), k(1, h(0.2, 0.5, 0.26, 'A', 'side'))],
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
      k(0, h(-0.06, 0.1, 0.3, 'X', 'down'), h(-0.1, 0.0, 0.3, 'S', 'down')),
      k(0.5, h(-0.07, 0.03, 0.3, 'X', 'down'), h(-0.1, 0.0, 0.3, 'S', 'down')),
      k(1, h(-0.06, 0.1, 0.3, 'X', 'down'), h(-0.1, 0.0, 0.3, 'S', 'down')),
    ],
  },
  {
    gloss: 'HELP', english: 'help', durationMs: 900,
    howTo: 'Rest a thumbs-up fist on your other flat palm and lift both up.',
    keyframes: [
      k(0, h(0.0, 0.0, 0.3, 'A', 'side'), h(0.0, -0.06, 0.3, 'B', 'up')),
      k(1, h(0.0, 0.14, 0.32, 'A', 'side'), h(0.0, 0.08, 0.32, 'B', 'up')),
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
    keyframes: [k(0, h(0.13, 0.6, 0.1, 'S', 'in')), k(1, h(0.13, 0.63, 0.12, '1', 'in'))],
    kid: { emoji: '💡', color: 'from-yellow-200 to-amber-300', scene: 'A light bulb idea' },
  },
  {
    gloss: 'FINISH', english: 'finish / done', durationMs: 800,
    howTo: 'Both open hands palms-in, twist them out quickly.',
    keyframes: [
      k(0, h(0.12, 0.16, 0.28, '5', 'in'), h(-0.12, 0.16, 0.28, '5', 'in')),
      k(1, h(0.24, 0.14, 0.32, '5', 'out'), h(-0.24, 0.14, 0.32, '5', 'out')),
    ],
  },
  {
    gloss: 'GOOD', english: 'good', durationMs: 900,
    howTo: 'Flat fingertips at your chin, then lower the hand onto your other palm.',
    keyframes: [
      k(0, h(0.03, 0.43, 0.1, 'B', 'in')),
      k(1, h(0.03, 0.04, 0.3, 'B', 'up'), h(-0.02, -0.02, 0.3, 'B', 'up')),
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
];

export const ASL_SIGN_LIBRARY: Readonly<Record<string, AslSignEntry>> = Object.fromEntries(
  SIGNS.map((s) => [s.gloss, s]),
);

/** Rest pose used between signs and when idle. */
export const REST_POSE: AslKeyframe = k(
  0,
  h(0.16, -0.26, 0.12, 'B', 'in'),
  h(-0.16, -0.26, 0.12, 'B', 'in'),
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
