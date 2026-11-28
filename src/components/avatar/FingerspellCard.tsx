/**
 * PERSON 2 — Fingerspelling fallback card.
 *
 * Renders any word as a sequence of stylised ASL manual-alphabet handshapes
 * (SVG, no assets). Used whenever a gloss token has no sign in the library.
 */
import { useEffect, useMemo, useState } from 'react';

type Finger = 'ext' | 'half' | 'fold';
type Thumb = 'out' | 'side' | 'across' | 'tucked' | 'curve';

interface LetterShape {
  /** index, middle, ring, pinky */
  f: [Finger, Finger, Finger, Finger];
  thumb: Thumb;
  orient?: 'up' | 'side' | 'down';
  variant?: 'spread' | 'crossed';
  motion?: 'j' | 'z';
  hint: string;
}

const E: Finger = 'ext';
const H: Finger = 'half';
const F: Finger = 'fold';

export const MANUAL_ALPHABET: Record<string, LetterShape> = {
  A: { f: [F, F, F, F], thumb: 'side', hint: 'Fist, thumb resting beside the index' },
  B: { f: [E, E, E, E], thumb: 'across', hint: 'Flat hand, thumb folded across the palm' },
  C: { f: [H, H, H, H], thumb: 'curve', hint: 'Curve the whole hand into a C' },
  D: { f: [E, H, H, H], thumb: 'across', hint: 'Index up, other fingertips touch the thumb' },
  E: { f: [H, H, H, H], thumb: 'tucked', hint: 'Fingertips curl down onto the thumb' },
  F: { f: [H, E, E, E], thumb: 'across', hint: 'Index and thumb touch, other fingers up' },
  G: { f: [E, F, F, F], thumb: 'out', orient: 'side', hint: 'Index and thumb point sideways' },
  H: { f: [E, E, F, F], thumb: 'tucked', orient: 'side', hint: 'Index and middle point sideways' },
  I: { f: [F, F, F, E], thumb: 'across', hint: 'Pinky up, others in a fist' },
  J: { f: [F, F, F, E], thumb: 'across', motion: 'j', hint: 'Pinky up, then trace a J' },
  K: { f: [E, E, F, F], thumb: 'out', variant: 'spread', hint: 'Index and middle up, thumb between them' },
  L: { f: [E, F, F, F], thumb: 'out', hint: 'Index up and thumb out, like an L' },
  M: { f: [F, F, F, F], thumb: 'tucked', hint: 'Thumb tucked under three fingers' },
  N: { f: [F, F, F, F], thumb: 'tucked', hint: 'Thumb tucked under two fingers' },
  O: { f: [H, H, H, H], thumb: 'curve', hint: 'All fingertips touch the thumb in an O' },
  P: { f: [E, E, F, F], thumb: 'out', orient: 'down', variant: 'spread', hint: 'A K-hand pointing down' },
  Q: { f: [E, F, F, F], thumb: 'out', orient: 'down', hint: 'A G-hand pointing down' },
  R: { f: [E, E, F, F], thumb: 'across', variant: 'crossed', hint: 'Cross the index and middle fingers' },
  S: { f: [F, F, F, F], thumb: 'across', hint: 'Fist with the thumb across the fingers' },
  T: { f: [F, F, F, F], thumb: 'tucked', hint: 'Thumb tucked between index and middle' },
  U: { f: [E, E, F, F], thumb: 'across', hint: 'Index and middle up, held together' },
  V: { f: [E, E, F, F], thumb: 'across', variant: 'spread', hint: 'Index and middle up in a V' },
  W: { f: [E, E, E, F], thumb: 'across', variant: 'spread', hint: 'Three fingers up and spread' },
  X: { f: [H, F, F, F], thumb: 'across', hint: 'Hook the index finger' },
  Y: { f: [F, F, F, E], thumb: 'out', hint: 'Thumb and pinky out' },
  Z: { f: [E, F, F, F], thumb: 'across', motion: 'z', hint: 'Index traces a Z in the air' },
};

const FINGER_X = [13, 22, 31, 40];
const FINGER_LEN = [32, 36, 32, 26];
const SKIN = '#f8d3b0';
const SKIN_SHADE = '#eab48b';
const OUTLINE = '#b97a52';

export function LetterHandSvg({ letter, size = 72 }: { letter: string; size?: number }) {
  const shape = MANUAL_ALPHABET[letter.toUpperCase()];
  if (!shape) {
    return (
      <div
        style={{ width: size, height: size * 1.25 }}
        className="flex items-center justify-center rounded-lg bg-slate-200/60 text-2xl font-bold text-slate-600"
      >
        {letter}
      </div>
    );
  }

  const rotation = shape.orient === 'side' ? -90 : shape.orient === 'down' ? 180 : 0;
  const extCount = shape.f.filter((s) => s === 'ext').length;
  let extSeen = 0;

  return (
    <svg
      viewBox="-8 -6 76 96"
      width={size}
      height={size * 1.26}
      role="img"
      aria-label={`ASL letter ${letter}: ${shape.hint}`}
      style={{ overflow: 'visible' }}
    >
      <g transform={`rotate(${rotation} 30 48)`} stroke={OUTLINE} strokeWidth={1.4}>
        {/* fingers (drawn behind the palm) */}
        {shape.f.map((state, i) => {
          const len = state === 'ext' ? FINGER_LEN[i] : state === 'half' ? FINGER_LEN[i] * 0.45 : 6;
          let transform = '';
          if (state === 'ext' && shape.variant === 'spread' && extCount > 1) {
            const angle = (extSeen - (extCount - 1) / 2) * 12;
            transform = `rotate(${angle} ${FINGER_X[i] + 4} 46)`;
          }
          if (state === 'ext' && shape.variant === 'crossed' && i === 1) {
            transform = `translate(-5 0) rotate(-10 ${FINGER_X[i] + 4} 46)`;
          }
          if (state === 'ext') extSeen++;
          return (
            <rect
              key={i}
              x={FINGER_X[i]}
              y={46 - len}
              width={8}
              height={len + 4}
              rx={4}
              fill={state === 'half' ? SKIN_SHADE : SKIN}
              transform={transform}
            />
          );
        })}
        {/* palm */}
        <rect x={11} y={42} width={38} height={34} rx={10} fill={SKIN} />
        {/* thumb */}
        {shape.thumb === 'out' && <rect x={3} y={40} width={9} height={26} rx={4.5} fill={SKIN} transform="rotate(-38 12 64)" />}
        {shape.thumb === 'side' && <rect x={5} y={46} width={9} height={22} rx={4.5} fill={SKIN} />}
        {shape.thumb === 'curve' && <rect x={4} y={44} width={9} height={22} rx={4.5} fill={SKIN_SHADE} transform="rotate(-18 12 66)" />}
        {shape.thumb === 'across' && <rect x={14} y={54} width={24} height={9} rx={4.5} fill={SKIN_SHADE} />}
        {shape.thumb === 'tucked' && <rect x={16} y={42} width={12} height={8} rx={4} fill={SKIN_SHADE} />}
      </g>
      {shape.motion === 'j' && (
        <path d="M46 6 q2 26 -12 30" fill="none" stroke="#6366f1" strokeWidth={2.5} strokeDasharray="4 3" strokeLinecap="round" />
      )}
      {shape.motion === 'z' && (
        <path d="M12 2 h22 l-22 16 h22" fill="none" stroke="#6366f1" strokeWidth={2.5} strokeDasharray="4 3" strokeLinecap="round" />
      )}
    </svg>
  );
}

interface FingerspellCardProps {
  word: string;
  /** Controlled letter index; omit to let `autoPlay` drive it. */
  activeIndex?: number;
  autoPlay?: boolean;
  intervalMs?: number;
  variant?: 'dark' | 'light';
  compact?: boolean;
}

export default function FingerspellCard({
  word,
  activeIndex,
  autoPlay = true,
  intervalMs = 650,
  variant = 'dark',
  compact = false,
}: FingerspellCardProps) {
  const letters = useMemo(() => word.toUpperCase().replace(/[^A-Z0-9]/g, '').split(''), [word]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setTick(0);
    if (!autoPlay || activeIndex !== undefined || letters.length === 0) return;
    const id = window.setInterval(() => setTick((t) => (t + 1) % (letters.length + 2)), intervalMs);
    return () => window.clearInterval(id);
  }, [autoPlay, activeIndex, intervalMs, letters.length, word]);

  if (letters.length === 0) return null;
  const current = Math.min(activeIndex ?? tick, letters.length - 1);
  const currentLetter = letters[current];
  const dark = variant === 'dark';

  if (compact) {
    return (
      <div className="flex flex-wrap items-end justify-center gap-1">
        {letters.map((ch, i) => (
          <div key={`${ch}-${i}`} className={`flex flex-col items-center transition ${i === current ? 'scale-110' : 'opacity-60'}`}>
            <LetterHandSvg letter={ch} size={28} />
            <span className="text-[10px] font-bold">{ch}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl p-4 ${
        dark ? 'bg-slate-900/80 text-slate-100 ring-1 ring-white/10' : 'bg-white text-slate-800 shadow-lg ring-1 ring-black/5'
      }`}
    >
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <span className={`text-[11px] font-semibold uppercase tracking-widest ${dark ? 'text-indigo-300' : 'text-violet-500'}`}>
          Fingerspelling
        </span>
        <span className="font-mono text-sm font-bold tracking-[0.3em]">{letters.join('')}</span>
      </div>

      <div className="flex items-center gap-4">
        <div className={`flex flex-col items-center rounded-xl px-3 py-2 ${dark ? 'bg-white/5' : 'bg-violet-50'}`}>
          <LetterHandSvg key={`${currentLetter}-${current}`} letter={currentLetter} size={72} />
          <span className="mt-1 text-3xl font-black">{currentLetter}</span>
        </div>
        <p className={`text-xs leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
          {MANUAL_ALPHABET[currentLetter]?.hint ?? 'Number handshape'}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {letters.map((ch, i) => (
          <span
            key={`${ch}-${i}`}
            className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold transition ${
              i === current
                ? dark
                  ? 'bg-indigo-500 text-white'
                  : 'bg-violet-500 text-white'
                : dark
                  ? 'bg-white/10 text-slate-300'
                  : 'bg-slate-100 text-slate-500'
            }`}
          >
            {ch}
          </span>
        ))}
      </div>
    </div>
  );
}
