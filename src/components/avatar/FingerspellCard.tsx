/**
 * Fingerspelling fallback card.
 *
 * Renders any word as a sequence of stylised ASL manual-alphabet handshapes
 * (SVG, no assets). Used whenever a gloss token has no sign in the library.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

type Finger = 'ext' | 'half' | 'fold';
type FingerIndex = 0 | 1 | 2 | 3;
type Thumb = 'out' | 'side' | 'across' | 'tucked' | 'curve' | FingerIndex;

interface LetterShape {
  /** index, middle, ring, pinky */
  f: [Finger, Finger, Finger, Finger];
  thumb: Thumb;
  orient?: 'up' | 'side' | 'down';
  variant?: 'spread' | 'crossed';
  motion?: 'j' | 'z';
  tuckAfter?: 0 | 1 | 2;
  hint: string;
}

const E: Finger = 'ext';
const H: Finger = 'half';
const F: Finger = 'fold';

export const MANUAL_ALPHABET: Record<string, LetterShape> = {
  A: { f: [F, F, F, F], thumb: 'side', hint: 'Fist, thumb resting beside the index' },
  B: { f: [E, E, E, E], thumb: 'across', hint: 'Flat hand, thumb folded across the palm' },
  C: { f: [H, H, H, H], thumb: 'curve', hint: 'Curve the whole hand into a C' },
  D: { f: [E, H, H, H], thumb: 1, hint: 'Point your index finger up and touch the other fingertips to your thumb.' },
  E: { f: [H, H, H, H], thumb: 'tucked', hint: 'Fingertips curl down onto the thumb' },
  F: { f: [H, E, E, E], thumb: 0, hint: 'Touch your index finger to your thumb and extend the other three fingers.' },
  G: { f: [E, F, F, F], thumb: 'out', orient: 'side', hint: 'Index and thumb point sideways' },
  H: { f: [E, E, F, F], thumb: 'tucked', orient: 'side', hint: 'Index and middle point sideways' },
  I: { f: [F, F, F, E], thumb: 'across', hint: 'Pinky up, others in a fist' },
  J: { f: [F, F, F, E], thumb: 'across', motion: 'j', hint: 'Pinky up, then trace a J' },
  K: { f: [E, E, F, F], thumb: 'out', variant: 'spread', hint: 'Index and middle up, thumb between them' },
  L: { f: [E, F, F, F], thumb: 'out', hint: 'Index up and thumb out, like an L' },
  M: { f: [F, F, F, F], thumb: 'tucked', tuckAfter: 2, hint: 'Tuck your thumb under three fingers.' },
  N: { f: [F, F, F, F], thumb: 'tucked', tuckAfter: 1, hint: 'Tuck your thumb under two fingers.' },
  O: { f: [H, H, H, H], thumb: 0, hint: 'Curve your fingers and touch their tips to your thumb to form an O.' },
  P: { f: [E, E, F, F], thumb: 'out', orient: 'down', variant: 'spread', hint: 'A K-hand pointing down' },
  Q: { f: [E, F, F, F], thumb: 'out', orient: 'down', hint: 'A G-hand pointing down' },
  R: { f: [E, E, F, F], thumb: 'across', variant: 'crossed', hint: 'Cross the index and middle fingers' },
  S: { f: [F, F, F, F], thumb: 'across', hint: 'Fist with the thumb across the fingers' },
  T: { f: [F, F, F, F], thumb: 'tucked', tuckAfter: 0, hint: 'Tuck your thumb between your index and middle fingers.' },
  U: { f: [E, E, F, F], thumb: 'across', hint: 'Index and middle up, held together' },
  V: { f: [E, E, F, F], thumb: 'across', variant: 'spread', hint: 'Index and middle up in a V' },
  W: { f: [E, E, E, F], thumb: 'across', variant: 'spread', hint: 'Three fingers up and spread' },
  X: { f: [H, F, F, F], thumb: 'across', hint: 'Hook the index finger' },
  Y: { f: [F, F, F, E], thumb: 'out', hint: 'Thumb and pinky out' },
  Z: { f: [E, F, F, F], thumb: 'across', motion: 'z', hint: 'Index traces a Z in the air' },
};

// Use the outward-facing forms for digits within a fingerspelled sequence.
const NUMBER_HANDSHAPES: Record<string, LetterShape> = {
  '0': { f: [H, H, H, H], thumb: 0, hint: 'Touch all four fingertips to your thumb to form an oval.' },
  '1': { f: [E, F, F, F], thumb: 'across', hint: 'Raise your index finger and fold the others in.' },
  '2': { f: [E, E, F, F], thumb: 'across', variant: 'spread', hint: 'Raise and spread your index and middle fingers.' },
  '3': { f: [E, E, F, F], thumb: 'out', variant: 'spread', hint: 'Extend your thumb, index finger, and middle finger.' },
  '4': { f: [E, E, E, E], thumb: 'across', variant: 'spread', hint: 'Spread all four fingers and fold your thumb across your palm.' },
  '5': { f: [E, E, E, E], thumb: 'out', variant: 'spread', hint: 'Spread all four fingers and your thumb.' },
  '6': { f: [E, E, E, H], thumb: 3, hint: 'Touch your pinky to your thumb and extend the other three fingers.' },
  '7': { f: [E, E, H, E], thumb: 2, hint: 'Touch your ring finger to your thumb and extend the other three fingers.' },
  '8': { f: [E, H, E, E], thumb: 1, hint: 'Touch your middle finger to your thumb and extend the other three fingers.' },
  '9': { f: [H, E, E, E], thumb: 0, hint: 'Touch your index finger to your thumb and extend the other three fingers.' },
};

const FINGERS = [
  { x: 13, length: 32 },
  { x: 22, length: 36 },
  { x: 31, length: 32 },
  { x: 40, length: 26 },
] as const;
const THEMES = {
  light: {
    surface: 'bg-linear-to-br from-[#2A2139]/95 to-[#1E293B]/95',
    inset: 'bg-[#2A2139]/65',
    active: 'border-amber-200/60 bg-linear-to-br from-[#FBBF24] to-[#F59E0B] text-[#241504]',
    completed: 'bg-[#F59E0B]/15 text-[#FDE68A]',
    upcoming: 'bg-[#1E293B]/65 text-slate-200',
    subtitle: 'text-[#FDE68A]',
    hand: { fill: '#E6BFB1', shade: '#BD8E83', outline: '#563742', motion: '#FBBF24' },
  },
  dark: {
    surface: 'bg-linear-to-br from-[#172554]/95 to-[#0F172A]/95',
    inset: 'bg-[#172554]/65',
    active: 'border-sky-200/60 bg-linear-to-br from-[#7DD3FC] to-[#38BDF8] text-[#08233B]',
    completed: 'bg-[#38BDF8]/15 text-[#BAE6FD]',
    upcoming: 'bg-[#0F172A]/65 text-slate-200',
    subtitle: 'text-[#BAE6FD]',
    hand: { fill: '#BAD8F5', shade: '#81A9CB', outline: '#2B4567', motion: '#7DD3FC' },
  },
} as const;

type CardVariant = keyof typeof THEMES;

// English syllable boundaries for common captions and spellings with ambiguous vowel groups.
const SYLLABLE_BREAKS: Readonly<Record<string, readonly number[]>> = {
  accessibility: [2, 5, 7, 10, 11],
  agree: [1],
  classroom: [5],
  education: [2, 3, 5],
  finish: [3],
  hello: [3],
  idea: [1, 3],
  meeting: [4],
  morning: [4],
  question: [4],
  ready: [4],
  rhythm: [5],
  sorry: [3],
  today: [2],
  tomorrow: [2, 5],
  translation: [5, 7],
  understand: [2, 5],
  welcome: [3],
};

function approximateSyllableBreaks(word: string): number[] {
  const vowels = Array.from(word.matchAll(/[aeiouy]+/g));
  const final = vowels.at(-1);
  const silentEnding = (word.endsWith('e') && !/[^aeiouy]le$/.test(word)) || /[^td]ed$/.test(word);
  if (final?.[0] === 'e' && silentEnding) vowels.pop();

  return vowels.slice(1).map(({ index }) => {
    const onset = word.slice(Math.max(0, index - 2), index)
      .match(/(?:ch|ph|sh|th|wh|[bcfgkps]l|[bcdfgpt]r|[bcdfghjklmnpqrstvwxyz])$/);
    return index - (onset?.[0].length ?? 0);
  });
}

function syllableGuide(word: string): string {
  const normalized = word.toLowerCase();
  const breaks = Object.hasOwn(SYLLABLE_BREAKS, normalized)
    ? SYLLABLE_BREAKS[normalized] ?? []
    : approximateSyllableBreaks(normalized);
  let start = 0;
  return [...breaks, word.length].map((end) => {
    const syllable = word.slice(start, end);
    start = end;
    return syllable;
  }).join('·');
}

function LipSubtitle({ word, variant }: { word: string; variant: CardVariant }) {
  const caption = word.trim().replace(/\s+/g, ' ');
  if (!/[\p{L}\p{N}]/u.test(caption)) return null;

  const theme = THEMES[variant];
  const subtitle = caption.replace(/[\p{L}\p{M}]+/gu, (part) => /^[a-z]+$/i.test(part) ? syllableGuide(part) : part);

  return (
    <div className={`flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-white/15 px-3 py-1.5 font-sans ${theme.surface}`}>
      <span className="shrink-0 text-xs font-medium text-slate-200">Read lips</span>
      <p className={`min-w-0 flex-1 text-sm font-semibold leading-snug tracking-wide [overflow-wrap:anywhere] ${theme.subtitle}`}>
        <span className="sr-only">{caption}</span>
        <span aria-hidden="true">{subtitle}</span>
      </p>
    </div>
  );
}

function getHandshape(character: string): LetterShape | undefined {
  const key = character.toUpperCase();
  if (!/^[A-Z0-9]$/.test(key)) return undefined;
  return MANUAL_ALPHABET[key] ?? NUMBER_HANDSHAPES[key];
}

export function LetterHandSvg({
  letter,
  size = 72,
  variant = 'dark',
}: {
  letter: string;
  size?: number;
  variant?: CardVariant;
}) {
  const shape = getHandshape(letter);
  const theme = THEMES[variant];
  if (!shape) {
    return (
      <div
        style={{ width: size, height: size * 1.25 }}
        className={`flex items-center justify-center rounded-md border border-white/15 text-2xl font-semibold text-slate-100 ${theme.surface}`}
      >
        {letter}
      </div>
    );
  }

  const { fill, shade, outline, motion } = theme.hand;
  const rotation = shape.orient === 'side' ? -90 : shape.orient === 'down' ? 180 : 0;
  const extCount = shape.f.filter((s) => s === 'ext').length;
  const contact = typeof shape.thumb === 'number' ? FINGERS[shape.thumb] : undefined;

  return (
    <svg
      viewBox="-8 -6 76 96"
      width={size}
      height={size * 1.26}
      role="img"
      aria-label={`ASL handshape for ${letter}. ${shape.hint}`}
      className="shrink-0 overflow-visible"
    >
      <g transform={`rotate(${rotation} 30 48)`} stroke={outline} strokeWidth={1.4}>
        {/* fingers (drawn behind the palm) */}
        {FINGERS.map(({ x, length }, i) => {
          const state = shape.f[i];
          const len = state === 'ext' ? length : state === 'half' ? length * 0.45 : 6;
          let transform = '';
          if (state === 'ext' && shape.variant === 'spread' && extCount > 1) {
            const extendedBefore = shape.f.slice(0, i).filter((finger) => finger === 'ext').length;
            const angle = (extendedBefore - (extCount - 1) / 2) * 12;
            transform = `rotate(${angle} ${x + 4} 46)`;
          }
          if (state === 'ext' && shape.variant === 'crossed' && i === 1) {
            transform = `rotate(-24 ${x + 4} 46)`;
          }
          return (
            <rect
              key={i}
              x={x}
              y={46 - len}
              width={8}
              height={len + 4}
              rx={4}
              fill={state === 'half' ? shade : fill}
              transform={transform}
            />
          );
        })}
        {/* palm */}
        <rect x={11} y={42} width={38} height={34} rx={10} fill={fill} />
        {/* thumb */}
        {shape.thumb === 'out' && <rect x={3} y={40} width={9} height={26} rx={4.5} fill={fill} transform="rotate(-55 12 64)" />}
        {shape.thumb === 'side' && <rect x={5} y={46} width={9} height={22} rx={4.5} fill={fill} />}
        {shape.thumb === 'curve' && <rect x={4} y={44} width={9} height={22} rx={4.5} fill={shade} transform="rotate(-18 12 66)" />}
        {shape.thumb === 'across' && <rect x={14} y={54} width={24} height={9} rx={4.5} fill={shade} />}
        {shape.thumb === 'tucked' && <rect x={16 + (shape.tuckAfter ?? 0) * 9} y={42} width={8} height={8} rx={4} fill={shade} />}
        {contact && (
          <path
            d={`M13 64 Q${contact.x + 4} 57 ${contact.x + 4} ${48 - contact.length * 0.45}`}
            fill="none"
            stroke={shade}
            strokeWidth={7}
            strokeLinecap="round"
          />
        )}
      </g>
      {shape.motion === 'j' && (
        <path d="M46 6 q2 26 -12 30" fill="none" stroke={motion} strokeWidth={2.5} strokeDasharray="4 3" strokeLinecap="round" />
      )}
      {shape.motion === 'z' && (
        <path d="M12 2 h22 l-22 16 h22" fill="none" stroke={motion} strokeWidth={2.5} strokeDasharray="4 3" strokeLinecap="round" />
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
  /** `light` is Education's warm palette and `dark` is Corporate's cool palette. */
  variant?: CardVariant;
  /** Replace handshapes with a syllable guide in Read Lips mode. */
  viewMode?: 'both' | 'sign' | 'lips';
  compact?: boolean;
  /** Show only the sequence, for use beside the 3D hands. */
  inline?: boolean;
}

export default function FingerspellCard({
  word,
  autoPlay = true,
  intervalMs = 650,
  variant = 'dark',
  viewMode = 'both',
  ...props
}: FingerspellCardProps) {
  const spelling = useMemo(() => word.toUpperCase().replace(/[^A-Z0-9]/g, ''), [word]);
  if (viewMode === 'lips') return <LipSubtitle word={word} variant={variant} />;
  if (spelling.length === 0) return null;

  const playing = autoPlay && props.activeIndex === undefined;
  const delay = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : 650;

  return (
    <FingerspellSequence
      key={`${playing ? delay : 'static'}:${word}`}
      spelling={spelling}
      delay={delay}
      playing={playing}
      variant={variant}
      {...props}
    />
  );
}

interface FingerspellSequenceProps extends Pick<FingerspellCardProps, 'activeIndex' | 'variant' | 'compact' | 'inline'> {
  spelling: string;
  delay: number;
  playing: boolean;
}

function FingerspellSequence({
  spelling,
  delay,
  playing,
  activeIndex,
  variant = 'dark',
  compact = false,
  inline = false,
}: FingerspellSequenceProps) {
  const [tick, setTick] = useState(0);
  const stripRef = useRef<HTMLDivElement>(null);
  const length = spelling.length;

  useEffect(() => {
    if (!playing || length < 2) return;
    // Hold the final character for two extra beats before looping.
    const id = window.setInterval(() => setTick((step) => (step + 1) % (length + 2)), delay);
    return () => window.clearInterval(id);
  }, [delay, length, playing]);

  const index = activeIndex ?? tick;
  const current = Number.isNaN(index) ? 0 : Math.max(0, Math.min(Math.trunc(index), length - 1));
  const currentLetter = spelling.charAt(current);
  const hint = getHandshape(currentLetter)?.hint;
  const theme = THEMES[variant];
  const illustrated = compact && !inline;
  const tileSize = illustrated ? 'w-11 gap-0.5 px-1 pb-1 pt-0.5' : inline ? 'h-6 min-w-7 px-1.5' : 'h-8 min-w-9 px-2';

  useEffect(() => {
    const strip = stripRef.current;
    const tile = strip?.querySelector('[aria-current="step"]');
    if (!strip || !tile) return;
    const { left, right } = tile.getBoundingClientRect();
    const bounds = strip.getBoundingClientRect();
    strip.scrollLeft += left < bounds.left ? left - bounds.left : Math.max(0, right - bounds.right);
  }, [current, inline, spelling]);

  const progress = (
    <ol
      role="list"
      aria-label={`Spelling ${spelling}`}
      className={`flex ${inline ? 'mx-auto w-max gap-0.5' : 'flex-wrap gap-1.5'} ${illustrated ? 'justify-center' : ''}`}
    >
      {Array.from(spelling, (letter, step) => {
        const active = step === current;
        const completed = step < current;
        const tile = active ? theme.active : `border-white/15 ${completed ? theme.completed : theme.upcoming}`;

        return (
          <li
            key={step}
            aria-current={active ? 'step' : undefined}
            title={inline && active ? hint : undefined}
            className={`relative flex shrink-0 flex-col items-center justify-center border font-mono leading-none ${tileSize} ${
              active ? 'rounded-md text-base font-extrabold' : `${illustrated ? 'rounded-lg' : 'rounded-full'} text-[11px] font-semibold`
            } ${tile}`}
          >
            {illustrated && (
              <div aria-hidden="true" className={`rounded border border-white/15 ${theme.inset}`}>
                <LetterHandSvg letter={letter} size={26} variant={variant} />
              </div>
            )}
            <span>{letter}</span>
            {inline && active && <span className="sr-only">, {hint}</span>}
            {completed && (
              <>
                <span className="sr-only">, completed</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 12 12"
                  className="absolute right-0.5 top-0.5 size-2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m2 6 2.5 2.5L10 3" />
                </svg>
              </>
            )}
            {step > current && <span className="sr-only">, upcoming</span>}
          </li>
        );
      })}
    </ol>
  );

  if (inline) {
    return (
      <div ref={stripRef} className={`min-w-0 overflow-x-auto rounded-lg border border-white/15 px-1 scheme-dark [scrollbar-width:thin] ${theme.surface}`}>
        {progress}
      </div>
    );
  }

  if (compact) {
    return (
      <div className={`space-y-2 rounded-xl border border-white/15 p-2.5 font-sans text-slate-50 ${theme.surface}`}>
        {progress}
        <p className="text-center text-xs leading-relaxed text-slate-200">
          {hint}
        </p>
      </div>
    );
  }

  return (
    <div className={`rounded-xl border border-white/15 font-sans text-slate-50 ${theme.surface}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-3">
        <span className="text-sm font-semibold">Fingerspelling</span>
        <span className="font-mono text-xs font-medium tabular-nums text-slate-200">
          {current + 1} of {length}
        </span>
      </div>

      <div className={`mx-3 my-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-white/15 px-3 py-1.5 ${theme.inset}`}>
        <div className="flex shrink-0 items-center gap-2">
          <p className={`grid size-14 shrink-0 place-items-center rounded-lg border font-mono text-4xl font-black leading-none ${theme.active}`}>
            <span className="sr-only">Current character </span>{currentLetter}
          </p>
          <span aria-hidden="true"><LetterHandSvg letter={currentLetter} size={56} variant={variant} /></span>
        </div>
        <p className="min-w-0 flex-1 basis-24 text-sm leading-relaxed text-slate-200">{hint}</p>
      </div>

      <div className="border-t border-white/15 px-4 py-3">{progress}</div>
    </div>
  );
}
