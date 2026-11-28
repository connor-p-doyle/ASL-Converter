/**
 * PERSON 4 — Education & Kids Edition stage.
 *
 * Works for young children (big emoji, simple words) and classroom lessons
 * (definitions, parts of speech, a lesson word wall). Spoken words become an
 * illustrated story scene, word cards, and a Vocabulary Spotlight.
 * The signing avatar is passed in as `signerViewport`.
 */
import type { ReactNode } from 'react';
import { Baby, GraduationCap, RotateCcw, Sparkles } from 'lucide-react';
import type { LearnerLevel } from '../../types/voiceOs';
import { getKidVisual, getSign } from '../../data/aslSignLibrary';
import { getVocab } from '../../data/vocabularyGlossary';
import FingerspellCard from '../avatar/FingerspellCard';
import VocabularySpotlight from './VocabularySpotlight';

interface EducationKidsStageProps {
  glossTokens: string[];
  rawTranscript: string;
  interimTranscript?: string;
  kidVisualPrompt: string;
  activeTokenIndex: number;
  signerViewport: ReactNode;
  learnerLevel: LearnerLevel;
  onLearnerLevelChange: (level: LearnerLevel) => void;
  speakerName: string;
  onReplay?: () => void;
}

/** Hand-placed scatter positions so emojis look playful but never overlap much. */
const SCATTER = [
  { left: '10%', top: '14%', size: 'text-6xl', delay: '0s' },
  { left: '58%', top: '10%', size: 'text-7xl', delay: '0.4s' },
  { left: '32%', top: '40%', size: 'text-8xl', delay: '0.8s' },
  { left: '70%', top: '46%', size: 'text-6xl', delay: '1.2s' },
  { left: '6%', top: '52%', size: 'text-5xl', delay: '1.6s' },
  { left: '50%', top: '66%', size: 'text-5xl', delay: '2s' },
];

const LEVELS: Array<{ value: LearnerLevel; label: string; Icon: typeof Baby }> = [
  { value: 'kids', label: 'Young Kids', Icon: Baby },
  { value: 'classroom', label: 'Classroom', Icon: GraduationCap },
];

export default function EducationKidsStage({
  glossTokens,
  rawTranscript,
  interimTranscript = '',
  kidVisualPrompt,
  activeTokenIndex,
  signerViewport,
  learnerLevel,
  onLearnerLevelChange,
  speakerName,
  onReplay,
}: EducationKidsStageProps) {
  const classroom = learnerLevel === 'classroom';
  const visuals = glossTokens.map((t) => {
    const sign = getSign(t);
    const vocab = getVocab(t);
    const base = getKidVisual(t);
    return {
      token: t,
      sign,
      vocab,
      emoji: sign?.kid?.emoji ?? vocab?.emoji ?? null,
      color: sign?.kid ? base.color : vocab ? 'from-sky-100 to-indigo-200' : base.color,
      label: vocab?.word ?? sign?.english ?? t.toLowerCase(),
    };
  });
  const sceneItems = visuals.filter((v) => v.emoji);
  const sceneGradient = sceneItems[0]?.color ?? 'from-sky-200 to-violet-200';
  const saidLabel = speakerName === 'Kid' || speakerName === 'You' ? 'You said' : `${speakerName.replace(/\s*\(.*\)\s*$/, '')} said`;

  return (
    <div className={`flex flex-col gap-5 ${classroom ? 'font-sans' : 'font-kids'}`}>
      {/* Level toggle + speech bubble */}
      <div className="flex flex-col gap-3 md:flex-row md:items-stretch">
        <div role="radiogroup" aria-label="Learner level" className="flex shrink-0 gap-1 self-start rounded-2xl bg-white p-1 shadow-sm ring-1 ring-black/5 md:flex-col md:self-stretch">
          {LEVELS.map(({ value, label, Icon }) => {
            const active = learnerLevel === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onLearnerLevelChange(value)}
                className={`flex flex-1 items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition ${
                  active ? 'bg-violet-500 text-white shadow' : 'text-slate-500 hover:bg-violet-50'
                }`}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 rounded-3xl bg-white px-6 py-4 shadow-md ring-1 ring-black/5">
          <span className="text-xs font-extrabold uppercase tracking-widest text-violet-400">{saidLabel}</span>
          <p className={`mt-1 font-bold text-slate-800 ${classroom ? 'text-xl' : 'text-2xl'}`}>
            {rawTranscript || (
              <span className="text-slate-300">
                {classroom ? 'Start the lesson: press Listen and speak to the class.' : 'Tap “Listen” and say something!'}
              </span>
            )}
            {interimTranscript && <span className="text-slate-400"> {interimTranscript}</span>}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* Avatar */}
        <div className="relative h-80 overflow-hidden rounded-3xl shadow-lg ring-4 ring-white md:col-span-2 xl:col-span-1">
          {signerViewport}
          {onReplay && glossTokens.length > 0 && (
            <button
              type="button"
              onClick={onReplay}
              className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-sm font-bold text-violet-600 shadow hover:bg-white"
            >
              <RotateCcw className="h-4 w-4" /> {classroom ? 'Replay' : 'Again!'}
            </button>
          )}
        </div>

        {/* Illustrated story scene */}
        <div className={`relative h-80 overflow-hidden rounded-3xl bg-gradient-to-br ${sceneGradient} shadow-lg ring-4 ring-white`}>
          <span className="absolute left-3 top-3 z-10 rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
            {classroom ? 'Lesson scene' : 'Story scene'}
          </span>
          {sceneItems.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-500">
              <Sparkles className="h-10 w-10 text-violet-400" />
              <p className="max-w-xs text-lg font-bold">Your words will turn into a picture here!</p>
            </div>
          ) : (
            sceneItems.slice(0, SCATTER.length).map((item, i) => {
              const pos = SCATTER[i];
              const isActive = glossTokens.indexOf(item.token) === activeTokenIndex;
              return (
                <span
                  key={`${item.token}-${i}`}
                  className={`absolute animate-float select-none drop-shadow-lg transition-transform ${pos.size} ${isActive ? 'scale-125' : ''}`}
                  style={{ left: pos.left, top: pos.top, animationDelay: pos.delay }}
                  aria-label={item.label}
                >
                  {item.emoji}
                </span>
              );
            })
          )}
          {kidVisualPrompt && (
            <p className="absolute inset-x-4 bottom-4 rounded-2xl bg-white/80 px-4 py-2 text-center text-sm font-bold text-slate-700 backdrop-blur">
              {kidVisualPrompt}
            </p>
          )}
        </div>

        {/* Vocabulary spotlight */}
        <VocabularySpotlight
          className="h-80"
          glossTokens={glossTokens}
          activeTokenIndex={activeTokenIndex}
          rawTranscript={rawTranscript}
          learnerLevel={learnerLevel}
        />
      </div>

      {/* Word cards */}
      {visuals.length > 0 && (
        <div className="flex flex-wrap justify-center gap-3">
          {visuals.map(({ token, sign, emoji, color, label }, i) => {
            const active = i === activeTokenIndex;
            return (
              <div
                key={`${token}-${i}`}
                className={`flex min-w-28 animate-pop-in flex-col items-center gap-1 rounded-2xl bg-gradient-to-br ${color} px-4 py-3 shadow-md ring-4 transition-transform ${
                  active ? 'scale-110 ring-violet-400' : 'ring-white'
                }`}
                style={{ animationDelay: `${i * 0.08}s` }}
              >
                {sign || emoji ? (
                  <span className={`text-4xl ${active ? 'animate-wiggle' : ''}`}>{emoji ?? '🤟'}</span>
                ) : (
                  <FingerspellCard word={token} compact variant="light" autoPlay={active} />
                )}
                <span className="text-lg font-extrabold capitalize text-slate-800">{label}</span>
                <span className="font-mono text-[10px] font-bold tracking-widest text-slate-500">
                  {sign ? token : 'FINGERSPELL'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
