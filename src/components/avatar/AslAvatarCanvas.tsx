/**
 * PERSON 2 — ASL stage: hero-scaled floating 3D hands + floating 3D lips.
 *
 * No character at all (no head, face, torso or forearms). The 3D scene holds
 * only two sculpted hands (ending at the wrist in a tailored cuff) and a
 * sculpted upper + lower lip pair, on a radial-spotlight studio backdrop.
 *
 * View modes (top-bar toggle): `Sign + Lips` (default), `Sign Only`
 * (lips hidden, hands larger) and `Read Lips` (hands hidden, lips in hero
 * close-up with stronger articulation). Modes blend smoothly.
 *
 * Human-like motion:
 *  - Wrist position and palm roll follow their targets through under-damped
 *    springs (momentum, slight overshoot, settle) instead of linear tweens.
 *  - Fingers lag the wrist and cascade index → pinky (~20 ms apart), each on
 *    its own spring, so hands flex like tendons rather than in unison.
 *  - Breathing drift, low-frequency wander, pronation coupled to vertical
 *    velocity, and dominant / non-dominant asymmetry keep hands alive.
 *  - Lips co-articulate: visemes blend into their neighbours and run through
 *    muscle-like springs (open / round / wide / corner tension / lower-lip tuck).
 *
 * Around the stage: sign checklist rail, top bar (title, view toggle, EDU/CORP
 * badge), live subtitle bar, and a speed slider dock (0.5×–1.5×) with replay.
 *
 * Edition: `edition` (or `theme`: 'kids' → Education, 'dark' → Corporate).
 * Props are read through refs inside the render loop, so changing them never
 * rebuilds the WebGL scene.
 */
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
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
  /** Follows the app's light / dark mode: soft sky studio in light, deep cerulean in dark. */
  colorMode?: ColorMode;
  /** Song / lesson / phrase title shown in the top bar (defaults to the gloss phrase). */
  title?: string;
  className?: string;
  /** Show the live subtitle bar. */
  showLabel?: boolean;
  /** Show the speed slider + replay dock. */
  showControls?: boolean;
  onTokenChange?: (index: number, token: string | null, fingerspelled: boolean) => void;
  onSequenceEnd?: () => void;
}

type ViewMode = 'both' | 'hands' | 'lips';
type ColorMode = 'light' | 'dark';

const VIEW_MODES: Array<{ value: ViewMode; label: string }> = [
  { value: 'both', label: 'Sign + Lips' },
  { value: 'hands', label: 'Sign Only' },
  { value: 'lips', label: 'Read Lips' },
];

/* ------------------------------------------------------------------ */
/* Sequencing                                                          */
/* ------------------------------------------------------------------ */

/** Hold + glide time between signs (playback ms). */
const GAP_MS = 220;
const LETTER_MS = 380;
/** Glide from the rest pose into the first sign. */
const LEAD_IN_MS = 320;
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
  /** Jaw drop / lip parting. */
  open: number;
  /** Pucker (rounded vowels). */
  round: number;
  /** Spread (smile / E / I). */
  wide: number;
  /** Corner tension / lip press (bilabials, tense vowels). */
  tension: number;
  /** Lower lip tucked under the upper teeth (F / V). */
  tuck: number;
}

const VIS_KEYS = ['open', 'round', 'wide', 'tension', 'tuck'] as const;

const vis = (open: number, round: number, wide: number, tension: number, tuck: number): Viseme => ({ open, round, wide, tension, tuck });
const VIS_REST = vis(0.04, 0, 0.05, 0, 0);
const VIS_CLOSED = vis(0, 0, 0.05, 0.7, 0); // M B P: bilabial closure
const VIS_A = vis(1, 0, 0.25, 0, 0);
const VIS_E = vis(0.45, 0, 0.85, 0.35, 0);
const VIS_I = vis(0.3, 0, 1, 0.45, 0);
const VIS_O = vis(0.72, 0.9, 0, 0.1, 0);
const VIS_U = vis(0.25, 1, 0, 0.25, 0);
const VIS_F = vis(0.1, 0, 0.3, 0.2, 1);
const VIS_R = vis(0.3, 0.55, 0, 0.15, 0);
const VIS_CONS = vis(0.3, 0, 0.35, 0.1, 0);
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
  /** English word being mouthed / shown in the subtitle. */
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
const smootherstep = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);
/** Frame-rate independent smoothing factor. */
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const letterOffset = (u: number, length: number) => clamp(u, 0, 0.9999) * length;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function mixViseme(a: Viseme, b: Viseme, e: number, out: Viseme): Viseme {
  for (const k of VIS_KEYS) out[k] = a[k] + (b[k] - a[k]) * e;
  return out;
}

/**
 * Co-articulated viseme sample: each viseme peaks at the centre of its slot and
 * blends smoothly into its neighbours (anticipation + carry-over), easing in
 * from rest at the start of the word and back toward rest at the end.
 */
function sampleVisemeCoart(track: Viseme[], u: number, out: Viseme): Viseme {
  const n = track.length;
  const f = clamp(u, 0, 1) * n - 0.5;
  if (f <= 0) return mixViseme(VIS_REST, track[0], smootherstep(clamp((f + 0.5) / 0.5, 0, 1)), out);
  const i = Math.floor(f);
  const a = track[Math.min(i, n - 1)];
  const b = i + 1 < n ? track[i + 1] : VIS_REST;
  return mixViseme(a, b, smootherstep(f - i), out);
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

/**
 * Interpreter-style neutral rest: hands relaxed in front of the waist, upright
 * with palms turned inward (three-quarter view) rather than showing their backs.
 */
const REST_RIGHT: HandPose = {
  ...REST_POSE.right,
  // Distinct, symmetric resting anchors with generous centre clearance.
  x: Math.max(REST_POSE.right.x, 0.19),
  y: Math.max(REST_POSE.right.y, -0.18),
  z: Math.max(REST_POSE.right.z, 0.2),
  palm: 'side',
};
const REST_LEFT: HandPose = REST_POSE.left
  ? {
      ...REST_POSE.left,
      x: Math.min(REST_POSE.left.x, -0.19),
      y: Math.max(REST_POSE.left.y, -0.18),
      z: Math.max(REST_POSE.left.z, 0.2),
      palm: 'side',
    }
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

/**
 * Global Cerulean & Teal theme: both editions share the luminous ocean stage;
 * they differ in skin tone, cuffs, lips, posture and the edition pill.
 */
const EDITION_STYLES: Record<AppMode, EditionStyle> = {
  education: {
    badge: 'EDU',
    backdropCore: '#0369A1',
    backdropGlow: '#0C4A6E',
    backdropEdge: '#083344',
    skin: '#d49a63',
    skinSheen: '#ffb98a',
    nail: '#efc6ad',
    lips: '#FB7185',
    lipsSheen: '#ffe4e6',
    mouthInterior: '#4a1020',
    cuff: '#14B8A6',
    cuffPiping: '#F59E0B',
    key: '#ffdcb5',
    rimA: '#bae6fd',
    rimB: '#ffc4a8',
    bounce: '#0e7490',
    hemiSky: '#e0f2fe',
    hemiGround: '#083344',
    amplitude: 1.08,
    shoulderX: 0.2,
    idle: 1,
  },
  corporate: {
    badge: 'CORP',
    backdropCore: '#0369A1',
    backdropGlow: '#0C4A6E',
    backdropEdge: '#083344',
    skin: '#b87856',
    skinSheen: '#f2ae8a',
    nail: '#e4b7a2',
    lips: '#F472B6',
    lipsSheen: '#fce7f3',
    mouthInterior: '#45122f',
    cuff: '#0EA5E9',
    cuffPiping: '#bae6fd',
    key: '#ffe2c4',
    rimA: '#bae6fd',
    rimB: '#7dd3fc',
    bounce: '#0e7490',
    hemiSky: '#e0f2fe',
    hemiGround: '#083344',
    amplitude: 0.9,
    shoulderX: 0.18,
    idle: 0.6,
  },
};

/** Shared chrome classes (deep slate-teal surfaces, ice-cyan hairlines, cerulean accents). */
const CHROME = {
  rail: 'bg-[var(--stage-rail)] border-r border-[var(--stage-border)]',
  accentText: 'text-[#38BDF8]',
  activeBox: 'border-2 border-[#0EA5E9] bg-[#0EA5E9]/20 shadow-[0_0_10px_rgba(14,165,233,0.45)]',
  activeDot: 'bg-[#38BDF8]',
  mark: 'bg-[#0EA5E9] text-white shadow-[0_0_18px_rgba(14,165,233,0.6)]',
  segmentActive: 'bg-[#0284C7] text-white shadow-[0_0_12px_rgba(14,165,233,0.45)] ring-1 ring-[#0EA5E9]',
  thumb: '[&::-webkit-slider-thumb]:bg-[#38BDF8] [&::-moz-range-thumb]:bg-[#38BDF8]',
} as const;

/** Edition pill colours. */
const BADGE: Record<AppMode, string> = {
  education: 'bg-[#14B8A6] text-[#03241f]',
  corporate: 'bg-[#38BDF8] text-[#04243a]',
};

/** Shared surface for the subtitle bar and control dock. */
const SURFACE = 'bg-[var(--stage-surface)] backdrop-blur-md border border-[var(--stage-border)] rounded-xl';

/** Chrome colours for each app colour mode (read through CSS variables). */
const STAGE_TOKENS: Record<ColorMode, Record<string, string>> = {
  dark: {
    '--stage-bg': 'radial-gradient(120% 90% at 60% 40%, #0C4A6E 0%, #083344 75%)',
    '--stage-rail': '#062438',
    '--stage-surface': 'rgba(6, 36, 56, 0.85)',
    '--stage-border': 'rgba(125, 211, 252, 0.15)',
    '--stage-ink': '#ffffff',
    '--stage-muted': 'rgba(255, 255, 255, 0.64)',
    '--stage-faint': 'rgba(255, 255, 255, 0.42)',
    '--stage-hover': 'rgba(255, 255, 255, 0.1)',
    '--stage-chip': 'rgba(255, 255, 255, 0.06)',
    '--stage-box': 'rgba(255, 255, 255, 0.25)',
    '--stage-track': 'rgba(255, 255, 255, 0.14)',
    '--stage-spell': 'rgba(252, 211, 77, 0.9)',
  },
  light: {
    '--stage-bg': 'radial-gradient(120% 90% at 60% 40%, #ffffff 0%, #e3f2fb 75%)',
    '--stage-rail': '#eef7fc',
    '--stage-surface': 'rgba(255, 255, 255, 0.88)',
    '--stage-border': 'rgba(2, 132, 199, 0.2)',
    '--stage-ink': '#0b2a3f',
    '--stage-muted': 'rgba(11, 42, 63, 0.68)',
    '--stage-faint': 'rgba(11, 42, 63, 0.46)',
    '--stage-hover': 'rgba(2, 132, 199, 0.08)',
    '--stage-chip': 'rgba(2, 132, 199, 0.05)',
    '--stage-box': 'rgba(11, 42, 63, 0.28)',
    '--stage-track': 'rgba(11, 42, 63, 0.14)',
    '--stage-spell': '#b45309',
  },
};

/** Light-mode studio: soft white centre fading to light sky (the dark backdrop comes from the edition style). */
const LIGHT_BACKDROP = { core: '#FFFFFF', glow: '#EEF8FD', edge: '#CFE8F6' };

const ACCENT = '#38BDF8';

/* ------------------------------------------------------------------ */
/* World-map motif (simplified continents, equirectangular lon/lat)     */
/* ------------------------------------------------------------------ */

const CONTINENTS: Array<Array<[number, number]>> = [
  // North America
  [[-168, 65], [-162, 70], [-150, 71], [-140, 69.5], [-125, 70], [-110, 73], [-95, 72], [-82, 73], [-78, 68], [-90, 63], [-82, 59], [-78, 62], [-70, 60], [-64, 60], [-56, 52], [-60, 47], [-66, 44], [-70, 42], [-74, 40], [-76, 35], [-81, 31], [-80, 26], [-82, 25], [-84, 30], [-90, 29], [-97, 27], [-97, 22], [-92, 18], [-87, 21], [-88, 16], [-83, 10], [-79, 9], [-81, 8], [-86, 12], [-92, 15], [-98, 16], [-105, 20], [-110, 23], [-112, 29], [-115, 31], [-117, 32], [-121, 35], [-124, 40], [-124, 46], [-125, 49], [-130, 54], [-135, 58], [-142, 60], [-150, 60], [-152, 58], [-158, 57], [-162, 58], [-165, 62]],
  // Greenland
  [[-73, 78], [-60, 82], [-40, 83], [-22, 81], [-20, 74], [-24, 70], [-32, 68], [-42, 60], [-48, 61], [-53, 66], [-56, 72], [-66, 76]],
  // South America
  [[-80, 9], [-75, 11], [-72, 12], [-62, 11], [-60, 8], [-52, 5], [-50, 1], [-44, -2], [-35, -5], [-35, -9], [-39, -15], [-40, -22], [-48, -26], [-53, -34], [-58, -38], [-62, -41], [-65, -45], [-68, -50], [-69, -55], [-73, -52], [-75, -45], [-73, -37], [-71, -30], [-71, -18], [-76, -14], [-81, -6], [-80, -2], [-80, 1], [-78, 4]],
  // Eurasia
  [[-10, 36], [-9, 43], [-2, 44], [-1, 46], [-5, 48], [2, 51], [5, 53], [8, 55], [9, 57], [5, 59], [5, 62], [11, 64], [15, 68], [20, 70], [28, 71], [40, 67], [44, 68], [56, 69], [60, 70], [68, 73], [73, 72], [80, 73], [88, 75], [100, 77], [112, 76], [120, 73], [130, 71], [140, 72], [150, 71], [160, 70], [170, 70], [180, 68], [180, 65], [172, 64], [163, 60], [160, 54], [156, 51], [155, 58], [143, 59], [137, 54], [141, 48], [135, 43], [130, 42], [129, 35], [126, 35], [126, 38], [122, 40], [121, 37], [119, 35], [121, 31], [122, 28], [119, 25], [114, 22], [110, 21], [108, 17], [109, 12], [105, 9], [103, 10], [100, 13], [100, 8], [103, 4], [101, 2], [98, 8], [98, 15], [94, 17], [92, 22], [88, 22], [86, 20], [80, 15], [78, 8], [76, 10], [73, 17], [72, 21], [67, 24], [62, 25], [57, 25], [56, 27], [52, 27], [50, 30], [48, 29], [51, 25], [56, 24], [59, 22], [55, 17], [52, 16], [45, 13], [43, 13], [39, 20], [35, 28], [34, 31], [36, 36], [30, 36], [27, 37], [26, 40], [24, 38], [22, 37], [21, 40], [19, 42], [15, 45], [13, 45], [16, 41], [18, 40], [16, 38], [12, 38], [10, 44], [7, 44], [3, 43], [3, 42], [0, 39], [-2, 37], [-5, 36]],
  // Great Britain
  [[-5, 50], [1, 51], [2, 53], [-1, 55], [-2, 58], [-5, 58], [-6, 56], [-5, 54], [-3, 53]],
  // Japan
  [[130, 31], [132, 34], [136, 35], [140, 36], [142, 40], [141, 45], [145, 44], [142, 39], [140, 34], [135, 33]],
  // Africa
  [[-17, 21], [-16, 27], [-10, 30], [-9, 33], [-6, 36], [0, 36], [10, 37], [11, 33], [20, 31], [25, 32], [32, 31], [34, 28], [37, 22], [39, 16], [43, 12], [51, 12], [48, 8], [42, -1], [40, -6], [39, -10], [40, -15], [35, -20], [35, -24], [32, -29], [28, -33], [20, -35], [18, -32], [15, -26], [12, -18], [13, -10], [12, -5], [9, -1], [9, 4], [4, 6], [-2, 5], [-8, 4], [-12, 7], [-15, 11], [-17, 14]],
  // Madagascar
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
  // Sumatra / Java
  [[95, 5], [98, 4], [104, -2], [106, -6], [114, -8], [120, -9], [118, -8], [110, -6], [105, -3], [100, 1]],
  // Borneo
  [[109, 1], [110, -3], [116, -4], [119, 1], [117, 7], [113, 3]],
  // Australia
  [[114, -22], [114, -34], [118, -35], [124, -33], [131, -31], [136, -35], [140, -38], [147, -39], [150, -37], [153, -28], [153, -25], [146, -19], [142, -11], [141, -17], [137, -12], [132, -11], [129, -15], [125, -14], [122, -18]],
  // New Zealand
  [[172, -34], [178, -38], [175, -41], [171, -44], [167, -46], [170, -42], [173, -39]],
];

/** Continents as an SVG path string in a 360 × 180 equirectangular box. */
const WORLD_MAP_PATH = CONTINENTS.map(
  (poly) => poly.map(([lon, lat], i) => `${i === 0 ? 'M' : 'L'}${(lon + 180).toFixed(1)} ${(90 - lat).toFixed(1)}`).join(' ') + ' Z',
).join(' ');

/** Rasterises the vector world-map path into a soft alpha mask texture. */
function worldMapTexture(): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(w / 360, h / 180);
    ctx.fillStyle = '#ffffff';
    ctx.fill(new Path2D(WORLD_MAP_PATH));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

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
    // ~25% slimmer than before; the upper lip thins toward the corners, the lower
    // lip is fullest just either side of centre with a soft central flattening.
    const t = upper
      ? Math.pow(falloff, 0.75) * 0.0064
      : Math.pow(falloff, 0.6) * 0.0083 * (1 - 0.12 * Math.exp(-(u * u) / 0.015));
    // Crisp cupid's bow: two defined peaks with a narrow central dip (philtrum).
    const bow = upper ? 0.0016 * Math.exp(-((Math.abs(u) - 0.17) ** 2) / 0.007) - 0.001 * Math.exp(-(u * u) / 0.0035) : 0;
    const yc = upper ? t * 0.6 + bow : -t * 0.56;
    const zc = 0.0055 * falloff;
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

/**
 * Velvety radial backdrop (core → glow → edge), computed per pixel with a
 * smooth falloff curve and ±1.5-level dither so there is no visible banding.
 */
function backdropTexture(colors: { core: string; glow: string; edge: string }): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const core = new THREE.Color(colors.core);
    const glow = new THREE.Color(colors.glow);
    const edge = new THREE.Color(colors.edge);
    const c = new THREE.Color();
    const img = ctx.createImageData(size, size);
    const cx = 0.5;
    const cy = 0.42;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x / size - cx;
        const dy = (y / size - cy) * 1.15;
        const r = clamp(Math.sqrt(dx * dx + dy * dy) / 0.78, 0, 1);
        // Smooth two-stage falloff: core → glow over the first 45%, glow → edge after.
        if (r < 0.45) c.copy(core).lerp(glow, smootherstep(r / 0.45));
        else c.copy(glow).lerp(edge, smootherstep((r - 0.45) / 0.55));
        // Soft overhead key-light pool above the stage centre.
        const py = y / size - 0.3;
        const pool = Math.exp(-(dx * dx * 6 + py * py * 9)) * 0.05;
        const i = (y * size + x) * 4;
        const dither = Math.random() * 3 - 1.5;
        img.data[i] = clamp(c.r * 255 + pool * 255 + dither, 0, 255);
        img.data[i + 1] = clamp(c.g * 255 + pool * 235 + dither, 0, 255);
        img.data[i + 2] = clamp(c.b * 255 + pool * 225 + dither, 0, 255);
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  // Pixel values are written as display (sRGB) colours.
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Rig + biomechanics                                                  */
/* ------------------------------------------------------------------ */

const UP = new THREE.Vector3(0, 1, 0);
/** Body-frame centre that amplitude scales around. */
const SIGN_CENTER = new THREE.Vector3(0, 0.2, 0.22);
/** Hero scale applied to the hand models (~35% larger than the previous 1.5). */
const HAND_SCALE = 2.02;
/** Extra scale / lift for the hands in `Sign Only`. */
const HANDS_FOCUS_SCALE = 0.08;
/** `Sign Only`: lift the hands toward the stage centre (the frame clamp keeps fingertips in view). */
const HANDS_FOCUS_LIFT = 0.06;
/** Lip sculpture scale in `Sign + Lips`, and in the `Read Lips` close-up (~40% of width). */
const LIP_SCALE = 4;
const LIP_SCALE_FOCUS = 6.25;
/**
 * Hard layout zones, in stage units (visible frame ≈ x −0.50…0.50, y −0.32…0.42):
 *  - `Sign + Lips`: lips locked high (~80% of frame height); the top of either
 *    hand can never rise above HANDS_CEILING_Y (~42% of height) → ≥ 0.16 clear
 *    space under the lips even with the mouth fully open.
 *  - `Read Lips`: lips centred slightly above middle.
 *  - Always: each hand's inner edge stays ≥ CENTER_BUFFER from x = 0 (≥ 0.12
 *    empty gap between the hands), and no hand leaves the top of the frame.
 */
const LIPS_POS = new THREE.Vector3(0, 0.27, 0.06);
const LIPS_FOCUS_Y = 0.08;
const HANDS_CEILING_Y = -0.01;
const CENTER_BUFFER = 0.06;
const FRAME_TOP_Y = 0.41;
/**
 * Wrist pitch: the virtual forearm direction is flattened toward the screen
 * plane and lifted slightly.
 */
const WRIST_DEPTH_FLATTEN = 0.35;
const WRIST_MIN_UP = 0.45;
/** Minimum clear gap kept between the hands and the lips in `Sign + Lips`. */
const LIP_CLEARANCE = 0.02;

/** Wrist spring: slightly under-damped → momentum, small overshoot, settle. */
const WRIST_OMEGA = 17;
const WRIST_ZETA = 0.72;
const ROLL_ZETA = 0.8;
/** Finger springs: near-critical so curls land cleanly. */
const FINGER_OMEGA = 24;
const FINGER_ZETA = 0.9;
/** Fingers trail the wrist, cascading index → pinky. */
const THUMB_DELAY_MS = 22;
const FINGER_BASE_DELAY_MS = 30;
const FINGER_STAGGER_MS = 20;
/** Finger target history (ring buffer) used for the stagger. */
const HISTORY = 48;

/** Body-space (IK space) → stage space: wide and readable, vertically compressed. */
const STAGE = { sx: 1.25, sy: 0.3, sz: 0.5, y0: -0.19, yRef: -0.2, zRef: 0.3 };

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

/** Per-hand personality so the two hands never mirror each other exactly. */
interface HandCharacter {
  ampScale: number;
  omegaScale: number;
  /** Body-frame offset. */
  offset: THREE.Vector3;
  rollBias: number;
  phase: number;
  extraDelayMs: number;
  /** Multiplies straight-finger extension (non-dominant hand stays a touch relaxed). */
  relax: number;
}

const DOMINANT: HandCharacter = { ampScale: 1, omegaScale: 1, offset: new THREE.Vector3(), rollBias: 0, phase: 0, extraDelayMs: 0, relax: 1 };
const NON_DOMINANT: HandCharacter = {
  ampScale: 0.93,
  omegaScale: 0.88,
  offset: new THREE.Vector3(0, -0.012, -0.01),
  rollBias: 0.12,
  phase: 1.7,
  extraDelayMs: 10,
  relax: 0.95,
};

interface ArmRig {
  side: 1 | -1;
  character: HandCharacter;
  shoulderBase: THREE.Vector3;
  shoulder: THREE.Vector3;
  pole: THREE.Vector3;
  hand: HandRig;
  /** Live target for the current segment (body frame). */
  target: ResolvedPose;
  /** Spring state: wrist position / velocity (IK space). */
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  roll: number;
  rollVel: number;
  /** Displayed finger extension + velocity (thumb, index … pinky). */
  ext: number[];
  extVel: number[];
  histT: Float64Array;
  histExt: Float32Array;
  histHead: number;
}

interface HandLayout {
  scale: number;
  spread: number;
  offsetY: number;
  visible: boolean;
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
const tmpGoal = new THREE.Vector3();
const tmpAccel = new THREE.Vector3();
const tmpAmp = new THREE.Vector3();
const tmpStage = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const rollQ = new THREE.Quaternion();

/** Semi-implicit Euler step of a damped spring toward `goal`. */
function springVec(pos: THREE.Vector3, vel: THREE.Vector3, goal: THREE.Vector3, omega: number, zeta: number, h: number) {
  tmpAccel.subVectors(goal, pos).multiplyScalar(omega * omega).addScaledVector(vel, -2 * zeta * omega);
  vel.addScaledVector(tmpAccel, h);
  pos.addScaledVector(vel, h);
}

function pushHistory(arm: ArmRig, now: number, ext: number[]) {
  arm.histHead = (arm.histHead + 1) % HISTORY;
  arm.histT[arm.histHead] = now;
  for (let f = 0; f < 5; f++) arm.histExt[arm.histHead * 5 + f] = ext[f];
}

/** Finger target as it was `time` ms ago-ish (newest sample at or before `time`). */
function sampleHistory(arm: ArmRig, time: number, finger: number): number {
  let idx = arm.histHead;
  for (let k = 0; k < HISTORY; k++) {
    idx = (arm.histHead - k + HISTORY) % HISTORY;
    if (arm.histT[idx] <= time) break;
  }
  return arm.histExt[idx * 5 + finger];
}

/**
 * One frame of hand biomechanics: spring-driven wrist + roll, staggered finger
 * springs, idle micro-motion, invisible IK for a natural wrist angle, placement.
 */
function stepArm(arm: ArmRig, now: number, dt: number, speedK: number, style: EditionStyle, layout: HandLayout, tSec: number) {
  const c = arm.character;
  const pace = Math.pow(speedK, 0.6);

  // Goal: amplitude + asymmetry + breathing drift + slow wander.
  tmpAmp.copy(arm.target.pos).sub(SIGN_CENTER).multiplyScalar(style.amplitude * c.ampScale).add(SIGN_CENTER).add(c.offset);
  const breath = Math.sin((tSec * Math.PI * 2) / 4.2 + c.phase * 0.3);
  const wanderA = Math.sin(tSec * 0.73 + c.phase) * 0.6 + Math.sin(tSec * 1.31 + c.phase * 2.1) * 0.4;
  const wanderB = Math.sin(tSec * 0.57 + c.phase * 1.4);
  tmpAmp.y += (breath * 0.012 + wanderA * 0.006) * style.idle;
  tmpAmp.x += wanderB * 0.004 * style.idle;
  bodyToIk(tmpAmp, tmpGoal);

  // Springs (sub-stepped for stability on slow frames).
  const omega = WRIST_OMEGA * c.omegaScale * pace;
  const rollGoal = arm.target.roll + c.rollBias + (breath * 0.03 + wanderB * 0.02) * style.idle;
  const fOmega = FINGER_OMEGA * pace;
  pushHistory(arm, now, arm.target.ext);
  const fingerGoals = [0, 0, 0, 0, 0];
  for (let f = 0; f < 5; f++) {
    const delay = (f === 0 ? THUMB_DELAY_MS : FINGER_BASE_DELAY_MS + (f - 1) * FINGER_STAGGER_MS) + c.extraDelayMs;
    const g = sampleHistory(arm, now - delay / speedK, f);
    fingerGoals[f] = g > 0.6 ? g * c.relax : g;
  }

  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    springVec(arm.pos, arm.vel, tmpGoal, omega, WRIST_ZETA, h);
    const ra = omega * omega * (rollGoal - arm.roll) - 2 * ROLL_ZETA * omega * arm.rollVel;
    arm.rollVel += ra * h;
    arm.roll += arm.rollVel * h;
    for (let f = 0; f < 5; f++) {
      const a = fOmega * fOmega * (fingerGoals[f] - arm.ext[f]) - 2 * FINGER_ZETA * fOmega * arm.extVel[f];
      arm.extVel[f] += a * h;
      arm.ext[f] += arm.extVel[f] * h;
    }
  }
  // Pronation follows vertical motion a little (forearm rotates as the hand lifts / drops).
  const roll = arm.roll - clamp(arm.vel.y * 0.35, -0.3, 0.3);

  // Invisible two-bone IK → natural wrist angle.
  const raise = clamp((arm.pos.y - 0.35) * 0.12, 0, 0.025);
  arm.shoulder.copy(arm.shoulderBase);
  arm.shoulder.y += raise;
  const { shoulder, pole } = arm;
  tmpDir.subVectors(arm.pos, shoulder);
  const d = clamp(tmpDir.length(), 0.06, UPPER_LEN + FORE_LEN - 0.002);
  tmpDir.normalize();
  tmpWrist.copy(shoulder).addScaledVector(tmpDir, d);
  const cosA = clamp((UPPER_LEN ** 2 + d * d - FORE_LEN ** 2) / (2 * UPPER_LEN * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  tmpBend.copy(pole).addScaledVector(tmpDir, -pole.dot(tmpDir));
  if (tmpBend.lengthSq() < 1e-6) tmpBend.set(0, -1, 0);
  tmpBend.normalize();
  tmpElbow.copy(shoulder).addScaledVector(tmpDir, UPPER_LEN * cosA).addScaledVector(tmpBend, UPPER_LEN * sinA);

  // Placement on the stage, with the current view-mode layout.
  const hand = arm.hand;
  ikToStage(tmpWrist, tmpStage);
  tmpStage.x *= layout.spread;
  tmpStage.y += layout.offsetY;
  hand.group.position.copy(tmpStage);
  hand.group.scale.setScalar(layout.scale);
  hand.group.visible = layout.visible;

  tmpDir.subVectors(tmpWrist, tmpElbow).normalize();
  tmpDir.z *= WRIST_DEPTH_FLATTEN;
  if (tmpDir.y < WRIST_MIN_UP) tmpDir.y = lerp(tmpDir.y, WRIST_MIN_UP, 0.7);
  tmpDir.normalize();
  tmpQ.setFromUnitVectors(UP, tmpDir);
  rollQ.setFromAxisAngle(UP, roll * hand.side);
  tmpQ.multiply(rollQ);
  hand.group.quaternion.slerp(tmpQ, damp(30, dt));

  // Fingers: three-joint curl (distal joints lag slightly more) + splay; thumb opposition.
  for (let i = 0; i < 4; i++) {
    const e = clamp(arm.ext[i + 1], -0.05, 1.05);
    const curl = 1 - e;
    const [knuckle, middle, tip] = hand.fingers[i];
    knuckle.rotation.x = curl * 0.95;
    knuckle.rotation.z = -hand.side * (1.5 - i) * 0.06 * e;
    middle.rotation.x = curl * 1.15 + arm.extVel[i + 1] * -0.012;
    tip.rotation.x = curl * 0.8 + arm.extVel[i + 1] * -0.018;
  }
  const te = clamp(arm.ext[0], -0.05, 1.05);
  const [t0, t1, t2] = hand.thumb;
  t0.rotation.set((1 - te) * 0.55, (1 - te) * 0.35 * hand.side, -hand.side * (0.9 * te - 0.2 * (1 - te)));
  t1.rotation.x = (1 - te) * 0.65;
  t2.rotation.x = (1 - te) * 0.55;
}

/* ------------------------------------------------------------------ */
/* Camera framing                                                      */
/* ------------------------------------------------------------------ */

/** Stage box that must stay visible; tight so the hands fill ~55–65% of the width. */
const FRAME = { minX: -0.5, maxX: 0.5, minY: -0.32, maxY: 0.42, planeZ: 0.04 };

function frameCamera(camera: THREE.PerspectiveCamera, aspect: number) {
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const h = FRAME.maxY - FRAME.minY;
  const w = FRAME.maxX - FRAME.minX;
  const dist = Math.max(h / 2 / tanHalf, w / 2 / (tanHalf * aspect)) * 1.02;
  const cy = (FRAME.minY + FRAME.maxY) / 2;
  camera.aspect = aspect;
  // Slightly raised eye line → natural, gently downward three-quarter view of the hands.
  camera.position.set(0, cy + 0.09, FRAME.planeZ + dist);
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
  colorMode = 'dark',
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
  const [viewMode, setViewMode] = useState<ViewMode>('both');

  const resolvedEdition: AppMode = edition ?? (theme === 'kids' ? 'education' : 'corporate');
  const tokensKey = glossTokens.join(' ');
  const sequence = useMemo(() => buildSequence(tokensKey ? tokensKey.split(' ') : []), [tokensKey]);
  const sequenceRef = useRef<Sequence>(sequence);
  const playheadRef = useRef(0);
  const endedRef = useRef(false);
  const activeRef = useRef(-1);

  const effectiveSpeed = clamp(speed * speedChoice, MIN_SPEED, MAX_SPEED);
  const propsRef = useRef({ facialCue, emotionTag, speed: effectiveSpeed, loop, viewMode, onTokenChange, onSequenceEnd });
  propsRef.current = { facialCue, emotionTag, speed: effectiveSpeed, loop, viewMode, onTokenChange, onSequenceEnd };

  // Restart playback when tokens change or a replay is requested.
  useEffect(() => {
    sequenceRef.current = sequence;
    playheadRef.current = sequence.items.length > 0 ? -LEAD_IN_MS : 0;
    endedRef.current = false;
    setFinished(false);
  }, [sequence, playKey, replayNonce]);

  // Scene setup (rebuilt only when the edition or colour mode changes).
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
    const light = colorMode === 'light';
    renderer.toneMappingExposure = light ? 1.0 : 1.08;
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    const backdrop = backdropTexture(
      light ? LIGHT_BACKDROP : { core: style.backdropCore, glow: style.backdropGlow, edge: style.backdropEdge },
    );
    scene.background = backdrop;
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 10);

    // Faint world-map silhouette (ice-blue on dark, cerulean on light), behind the hands and lips.
    const mapTexture = worldMapTexture();
    const mapMat = new THREE.MeshBasicMaterial({
      color: light ? '#0369A1' : '#E0F2FE',
      alphaMap: mapTexture,
      transparent: true,
      opacity: light ? 0.07 : 0.08,
      depthWrite: false,
      toneMapped: false,
    });
    const worldMap = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), mapMat);
    worldMap.position.set(0, 0.06, -0.3);
    worldMap.renderOrder = -1;
    scene.add(worldMap);

    /* ---------- materials ---------- */
    // Matte-satin skin; warm sheen at grazing angles reads as soft subsurface glow.
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: style.skin,
      roughness: 0.65,
      metalness: 0.02,
      sheen: 0.45,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(style.skinSheen),
    });
    // Dominant hand gets its own copy so its highlight can animate.
    const dominantSkinMat = skinMat.clone();
    dominantSkinMat.emissive = new THREE.Color('#000000');
    const nailMat = new THREE.MeshPhysicalMaterial({ color: style.nail, roughness: 0.42, clearcoat: 0.15, clearcoatRoughness: 0.4 });
    const lipMat = new THREE.MeshPhysicalMaterial({
      color: style.lips,
      roughness: 0.55,
      metalness: 0,
      sheen: 0.25,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(style.lipsSheen),
      clearcoat: 0.04,
      clearcoatRoughness: 0.6,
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
    scene.add(new THREE.HemisphereLight(style.hemiSky, light ? '#cfe8f6' : style.hemiGround, 0.6)); // soft ambient fill
    const key = new THREE.DirectionalLight(style.key, 2.4); // subtle warm key, high front-right
    key.position.set(1.3, 1.8, 2.3);
    const rimA = new THREE.DirectionalLight(style.rimA, 2.6); // cool rim, carves finger silhouettes
    rimA.position.set(-1.6, 1.2, -1.6);
    const rimB = new THREE.DirectionalLight(style.rimB, 1.5); // warm back-kicker: subsurface-like edge glow on skin
    rimB.position.set(1.7, 0.4, -1.5);
    const bounce = new THREE.DirectionalLight(style.bounce, 0.35); // gentle tinted bounce from below
    bounce.position.set(-0.6, -1.4, 1.2);
    const fill = new THREE.DirectionalLight('#fff4ea', 0.45); // soft frontal fill keeps skin smooth
    fill.position.set(-1.3, 0.4, 2);
    scene.add(key, rimA, rimB, bounce, fill);

    /* ---------- floating lips ---------- */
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
      const character = side === 1 ? DOMINANT : NON_DOMINANT;
      const shoulderBase = new THREE.Vector3(-style.shoulderX * side, 0.25, 0);
      const hand = buildHand(side === 1 ? dominantSkinMat : skinMat, nailMat, cuffMat, pipingMat, side);
      scene.add(hand.group);
      const rest = resolveInto(side === 1 ? REST_RIGHT : REST_LEFT, makeResolved());
      const histExt = new Float32Array(HISTORY * 5);
      for (let k = 0; k < HISTORY; k++) for (let f = 0; f < 5; f++) histExt[k * 5 + f] = rest.ext[f];
      const histT = new Float64Array(HISTORY).fill(-1e9);
      return {
        side,
        character,
        shoulderBase,
        shoulder: shoulderBase.clone(),
        pole: new THREE.Vector3(-0.6 * side, -1, -0.35).normalize(),
        hand,
        target: rest,
        pos: bodyToIk(rest.pos, new THREE.Vector3()),
        vel: new THREE.Vector3(),
        roll: rest.roll,
        rollVel: 0,
        ext: [...rest.ext],
        extVel: [0, 0, 0, 0, 0],
        histT,
        histExt,
        histHead: 0,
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
    let activity = 0;
    let spellAmount = 0;
    // View-mode blends (0..1).
    let handsVis = propsRef.current.viewMode === 'lips' ? 0 : 1;
    let lipsVis = propsRef.current.viewMode === 'hands' ? 0 : 1;
    let focusHands = propsRef.current.viewMode === 'hands' ? 1 : 0;
    let focusLips = propsRef.current.viewMode === 'lips' ? 1 : 0;
    // Lip muscle springs.
    const lip: Viseme = { ...VIS_REST };
    const lipVel: Viseme = vis(0, 0, 0, 0, 0);
    const lipTarget: Viseme = { ...VIS_REST };
    const glowWarm = new THREE.Color('#ffb46b');
    const glowAmber = new THREE.Color('#f59e0b');
    const layout: HandLayout = { scale: HAND_SCALE, spread: 1, offsetY: 0, visible: true };
    const handBox = new THREE.Box3();
    const lipBox = new THREE.Box3();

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

      // Targets (the springs supply the human timing between them).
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

      /* ---- view-mode blends ---- */
      const mk = damp(7, dt);
      handsVis += ((p.viewMode === 'lips' ? 0 : 1) - handsVis) * mk;
      lipsVis += ((p.viewMode === 'hands' ? 0 : 1) - lipsVis) * mk;
      focusHands += ((p.viewMode === 'hands' ? 1 : 0) - focusHands) * mk;
      focusLips += ((p.viewMode === 'lips' ? 1 : 0) - focusLips) * mk;
      const hv = smootherstep(clamp(handsVis, 0, 1));
      const lv = smootherstep(clamp(lipsVis, 0, 1));

      /* ---- hands ---- */
      const tSec = now / 1000;
      layout.scale = HAND_SCALE * (1 + HANDS_FOCUS_SCALE * focusHands) * (0.35 + 0.65 * hv);
      layout.spread = 1 + 0.04 * focusHands;
      layout.offsetY = HANDS_FOCUS_LIFT * focusHands - (1 - hv) * 0.3;
      layout.visible = hv > 0.02;
      for (const arm of arms) stepArm(arm, now, dt, p.speed, style, layout, tSec);

      // Dominant-hand highlight: warm while signing, amber while fingerspelling.
      const wristSpeed = rightArm.vel.length();
      const activityTarget = (kind === 'sign' ? 0.55 : 0) + clamp(wristSpeed * 0.9, 0, 0.45);
      activity += (activityTarget - activity) * damp(8, dt);
      spellAmount += ((item?.fingerspelled && kind === 'sign' ? 1 : 0) - spellAmount) * damp(8, dt);
      const highlight = Math.max(activity, spellAmount);
      dominantSkinMat.sheen = 0.3 + 0.7 * highlight;
      dominantSkinMat.sheenRoughness = 0.32;
      dominantSkinMat.sheenColor.copy(glowWarm).lerp(glowAmber, spellAmount);
      dominantSkinMat.emissive.copy(dominantSkinMat.sheenColor);
      dominantSkinMat.emissiveIntensity = 0.05 * Math.max(activity, spellAmount * 1.4);

      /* ---- lips: co-articulated visemes through muscle springs ---- */
      const cue = item?.facialCue ?? p.facialCue;
      if (kind === 'sign' && item) {
        sampleVisemeCoart(item.visemes, u, lipTarget);
        if (AFFIRMATIONS.has(item.token)) lipTarget.wide = Math.min(1.2, lipTarget.wide + 0.3);
      } else if (cue === 'eyebrows_up' || p.emotionTag === 'QUESTION') {
        mixViseme(VIS_REST, VIS_O, 0.18, lipTarget); // slightly parted, expectant
      } else if (p.emotionTag === 'URGENT') {
        Object.assign(lipTarget, vis(0, 0.1, -0.15, 0.5, 0)); // pressed
      } else {
        Object.assign(lipTarget, VIS_REST);
      }
      const lOmega = (26 + 6 * focusLips) * Math.pow(p.speed, 0.5);
      const lSteps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const lh = dt / lSteps;
      for (let s = 0; s < lSteps; s++) {
        for (const k of VIS_KEYS) {
          const a = lOmega * lOmega * (lipTarget[k] - lip[k]) - 2 * 0.82 * lOmega * lipVel[k];
          lipVel[k] += a * lh;
          lip[k] += lipVel[k] * lh;
        }
      }

      const enhance = 1 + 0.25 * focusLips; // stronger articulation in Read Lips
      const open = clamp(lip.open * enhance, 0, 1);
      const round = lip.round * enhance;
      const width = 1 + lip.wide * 0.14 * enhance - round * 0.3 + lip.tension * 0.04;
      lipsRig.scale.set(width, 1 - lip.tension * 0.1, 1 + round * 0.45);
      lipsRig.position.z = round * 0.006 - lip.tuck * 0.002;
      upperInfluences[0] = open;
      lowerInfluences[0] = open;
      upperLip.position.y = -lip.tension * 0.0006;
      lowerLip.rotation.x = -round * 0.18 + lip.tuck * 0.35;
      lowerLip.position.y = -round * 0.003 + lip.tuck * 0.004 + lip.tension * 0.001;
      const gap = 0.0195 * open + round * 0.003;
      interior.scale.set(0.026 * (1 - round * 0.25), Math.max(0.0004, gap * 0.55 + round * 0.004), 1);
      interior.position.y = (0.0035 * open - 0.016 * open) / 2 - 0.001;

      // Lip placement per view mode + gentle float.
      const lipScale = lerp(LIP_SCALE, LIP_SCALE_FOCUS, focusLips) * (0.3 + 0.7 * lv);
      mouth.scale.setScalar(lipScale);
      mouth.position.set(
        0,
        lerp(LIPS_POS.y, LIPS_FOCUS_Y, focusLips) + (1 - lv) * 0.12 + Math.sin(tSec * 1.2) * 0.003 * style.idle,
        LIPS_POS.z,
      );
      mouth.visible = lv > 0.02;

      /* ---- hard spatial locks (measured on each hand's real 3D bounds) ---- */
      if (layout.visible) {
        // Vertical ceiling: the frame top always; in Sign + Lips the hands' zone ceiling
        // (blended by how visible both are, so mode switches stay smooth).
        const bothW = Math.min(hv, lv);
        let ceiling = lerp(FRAME_TOP_Y, HANDS_CEILING_Y, bothW);
        let lipBottom = Infinity;
        if (mouth.visible) {
          mouth.updateMatrixWorld(true);
          lipBox.setFromObject(mouth);
          // Leave room for a fully open mouth (the open morph isn't in the bounds).
          lipBottom = lipBox.min.y - 0.016 * mouth.scale.y - LIP_CLEARANCE;
          ceiling = Math.min(ceiling, lipBottom);
        }

        for (const arm of arms) {
          const group = arm.hand.group;
          group.updateMatrixWorld(true);
          handBox.setFromObject(group);

          // Horizontal lock: the dominant hand lives left of centre (stage −x), the
          // non-dominant hand right of it; neither inner edge may cross the buffer.
          let dx = 0;
          if (arm.side === 1 && handBox.max.x > -CENTER_BUFFER) dx = -CENTER_BUFFER - handBox.max.x;
          if (arm.side === -1 && handBox.min.x < CENTER_BUFFER) dx = CENTER_BUFFER - handBox.min.x;

          // Vertical lock: the top of the hand never rises above the ceiling.
          const dy = handBox.max.y > ceiling ? ceiling - handBox.max.y : 0;

          if (dx !== 0 || dy !== 0) {
            group.position.x += dx;
            group.position.y += dy;
          }
        }
      }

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
      mapTexture.dispose();
      mapMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      activeRef.current = -1;
    };
  }, [resolvedEdition, colorMode]);

  /* ---------- chrome state ---------- */
  const items = sequence.items;
  const activeItem = activeIndex >= 0 ? items[activeIndex] : undefined;
  const completedCount = finished ? items.length : Math.max(0, activeIndex);
  const chrome = CHROME;
  const accent = ACCENT;
  const stageTitle = title ?? (items.length > 0 ? items.map((it) => it.word).join(' ') : 'Waiting for a phrase');
  const sliderPct = ((speedChoice - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
  const readLips = viewMode === 'lips';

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
      style={{ ...STAGE_TOKENS[colorMode], background: 'var(--stage-bg)' } as CSSProperties}
      className={`isolate z-10 grid grid-cols-[4rem_minmax(0,1fr)] overflow-hidden font-sans text-[var(--stage-ink)] ${
        className || 'relative h-full min-h-[18rem] w-full'
      }`}
    >
      {/* Left checklist rail: label pinned top, checklist, progress pinned bottom */}
      <aside aria-label="Sign progress" className={`flex min-h-0 w-16 flex-col ${chrome.rail}`}>
        <p className="shrink-0 pb-2 pt-3 text-center text-[10px] font-semibold uppercase tracking-widest text-[var(--stage-muted)]">Signs</p>
        <ol ref={railRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pb-2 [scrollbar-width:none]">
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
                  className={`grid h-5 w-5 place-items-center rounded-[5px] transition-all duration-300 ${
                    done
                      ? 'border border-[#10B981] bg-[#10B981] text-white'
                      : current
                        ? chrome.activeBox
                        : 'border border-[var(--stage-box)] bg-[var(--stage-chip)]'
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
        <p className="shrink-0 border-t border-[var(--stage-border)] py-2 text-center font-mono text-[11px] font-semibold tabular-nums text-[var(--stage-muted)]">
          {completedCount}/{items.length}
        </p>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-col">
        {/* Header: title (truncates) on the left · view switcher + edition pill on the right */}
        <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-3 pb-2 pt-2.5">
          <h2
            title={stageTitle}
            className={`min-w-0 flex-1 basis-24 truncate text-sm font-semibold leading-tight tracking-tight text-[var(--stage-ink)] ${title ? '' : 'capitalize'}`}
          >
            {stageTitle}
          </h2>
          <div className="flex shrink-0 items-center gap-3">
            <div
              role="radiogroup"
              aria-label="Translation view"
              className="flex rounded-lg border border-[var(--stage-border)] bg-[var(--stage-chip)] p-0.5 backdrop-blur-md"
            >
              {VIEW_MODES.map((m) => {
                const selected = m.value === viewMode;
                return (
                  <button
                    key={m.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setViewMode(m.value)}
                    className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0EA5E9] ${
                      selected ? chrome.segmentActive : 'text-[var(--stage-muted)] hover:bg-[var(--stage-hover)] hover:text-[var(--stage-ink)]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-extrabold tracking-[0.14em] ${BADGE[resolvedEdition]}`}>
              {EDITION_STYLES[resolvedEdition].badge}
            </span>
          </div>
        </header>

        {/* 3D stage */}
        <div className="relative mx-2 min-h-0 flex-1 overflow-hidden rounded-xl">
          <div
            ref={stageRef}
            role="img"
            aria-label={
              viewMode === 'both' ? '3D signing hands and lips' : viewMode === 'hands' ? '3D signing hands' : '3D lips close-up for lip reading'
            }
            className="absolute inset-0"
          />
          {webglError && (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-xs font-medium text-[var(--stage-muted)]">
              The 3D stage needs WebGL. Subtitles and fingerspelling still work.
            </p>
          )}
        </div>

        {/* Live subtitle bar (all view modes) */}
        {showLabel && (
          <div className={`mx-2 mt-2 flex min-w-0 shrink-0 items-center justify-center px-3 ${readLips ? 'py-2.5' : 'py-1.5'} ${SURFACE}`}>
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={`flex min-w-0 items-center gap-2.5 font-semibold ${readLips ? 'text-lg' : 'text-sm'}`}
            >
              {activeItem && !finished ? (
                <>
                  {prevItem && <span className="hidden truncate text-[var(--stage-faint)] sm:inline">{prevItem.word}</span>}
                  <mark className={`truncate rounded-full px-3 py-0.5 font-bold transition-shadow ${chrome.mark}`}>
                    {activeItem.fingerspelled ? activeItem.spelling?.split('').join('-') || activeItem.token : activeItem.word}
                  </mark>
                  {activeItem.fingerspelled && (
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-[var(--stage-spell)]">fingerspell</span>
                  )}
                  {nextItem && <span className="hidden truncate text-[var(--stage-faint)] sm:inline">{nextItem.word}</span>}
                </>
              ) : finished ? (
                <span className="flex items-center gap-1.5 text-[var(--stage-muted)]">
                  <Check className="h-4 w-4 text-[#10B981]" strokeWidth={3} /> Phrase complete
                </span>
              ) : (
                <span className="font-medium text-[var(--stage-muted)]">{items.length > 0 ? 'Get ready…' : 'Waiting for signs'}</span>
              )}
            </p>
          </div>
        )}

        {/* Bottom control dock */}
        {showControls && (
          <div className={`m-2 flex shrink-0 items-center gap-3 px-3 py-2 ${SURFACE}`}>
            <label htmlFor={speedId} className="text-xs font-semibold text-[var(--stage-muted)]">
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
              style={{ background: `linear-gradient(to right, ${accent} ${sliderPct}%, var(--stage-track) ${sliderPct}%)` }}
              className={`h-1 min-w-0 flex-1 cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#0EA5E9]/60 [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:shadow-[0_0_0_3px_rgba(255,255,255,0.12)] [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-[0_0_0_3px_rgba(255,255,255,0.12)] ${chrome.thumb}`}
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
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--stage-chip)] text-[var(--stage-muted)] transition-colors hover:bg-[var(--stage-hover)] hover:text-[var(--stage-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0EA5E9] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
