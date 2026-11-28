/**
 * PERSON 4 — "Classroom Vocabulary Spotlight" card.
 *
 * Follows the avatar as it signs, and shows the current word's meaning (kid or
 * classroom wording), how to sign it, and where it appeared in the sentence.
 * Every word seen this session is collected on a word wall.
 */
import { useEffect, useState } from 'react';
import { BookOpenText, Pin } from 'lucide-react';
import type { LearnerLevel } from '../../types/voiceOs';
import { getSign, normalizeGloss } from '../../data/aslSignLibrary';
import { getVocab, isSpotlightWord } from '../../data/vocabularyGlossary';

interface VocabularySpotlightProps {
  glossTokens: string[];
  activeTokenIndex: number;
  rawTranscript: string;
  learnerLevel: LearnerLevel;
  className?: string;
  showPictures?: boolean;
  showCaption?: boolean;
  showSignDetails?: boolean;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function describe(token: string) {
  const vocab = getVocab(token);
  const sign = getSign(token);
  return {
    token: normalizeGloss(token),
    word: vocab?.word ?? sign?.english ?? token.toLowerCase(),
    emoji: vocab?.emoji ?? sign?.kid?.emoji ?? '🔤',
    vocab,
    sign,
  };
}

export default function VocabularySpotlight({
  glossTokens,
  activeTokenIndex,
  rawTranscript,
  learnerLevel,
  className = '',
  showPictures = true,
  showCaption = true,
  showSignDetails = true,
}: VocabularySpotlightProps) {
  const [pinned, setPinned] = useState<string | null>(null);
  const [wordWall, setWordWall] = useState<string[]>([]);
  const classroom = learnerLevel === 'classroom';

  const candidates = glossTokens.filter(isSpotlightWord);

  // Collect every spotlight word into the session's word wall.
  useEffect(() => {
    const incoming = glossTokens.filter(isSpotlightWord).map(normalizeGloss);
    if (incoming.length === 0) return;
    setWordWall((prev) => {
      const next = [...prev];
      for (const t of incoming) if (!next.includes(t)) next.push(t);
      return next.length === prev.length ? prev : next;
    });
  }, [glossTokens]);

  const activeToken = activeTokenIndex >= 0 ? glossTokens[activeTokenIndex] : undefined;
  const focusToken =
    (pinned && wordWall.includes(pinned) ? pinned : undefined) ??
    (activeToken && isSpotlightWord(activeToken) ? activeToken : undefined) ??
    candidates[0];

  const focus = focusToken ? describe(focusToken) : null;
  const definition = focus?.vocab
    ? classroom
      ? focus.vocab.classroomDefinition
      : focus.vocab.kidDefinition
    : focus?.sign
      ? `The sign for “${focus.sign.english}”.`
      : focus
        ? 'A word we spell with our fingers, one letter at a time.'
        : '';
  const howTo = focus?.sign?.howTo ?? (focus ? `Fingerspell it: ${focus.token.split('').join('-')}` : '');

  // Highlight the focus word inside the spoken sentence.
  const sentenceParts =
    focus && rawTranscript
      ? rawTranscript.split(new RegExp(`(\\b${escapeRegExp(focus.word)}\\w*)`, 'i'))
      : [];

  return (
    <div className={`flex flex-col overflow-hidden rounded-3xl border border-[#C3B5FF] bg-white ${className}`}>
      <div className="flex items-center gap-2 bg-[#5356AD] px-4 py-2.5 text-white">
        <BookOpenText className="h-4 w-4" />
        <h3 className="text-sm font-extrabold tracking-wide">
          {classroom ? 'Classroom Vocabulary Spotlight' : 'Word Spotlight'}
        </h3>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
        {!focus ? (
          <p className="m-auto max-w-[16rem] text-center text-sm font-semibold text-slate-400">
            {classroom
              ? 'Key lesson words will appear here with definitions and how to sign them.'
              : 'Say something and we’ll learn a new word together!'}
          </p>
        ) : (
          <>
            <div className="flex items-start gap-3">
              {showPictures && <span className="text-5xl leading-none" aria-hidden="true">{focus.emoji}</span>}
              <div className="min-w-0">
                <p className="text-2xl font-black capitalize text-slate-800">{focus.word}</p>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                  {showSignDetails && <span className="rounded bg-[#C3B5FF] px-1.5 py-0.5 text-slate-800">ASL: {focus.token}</span>}
                  {focus.vocab && classroom && (
                    <span className="rounded bg-[#A2E5DB] px-1.5 py-0.5 text-sky-700">{focus.vocab.partOfSpeech}</span>
                  )}
                  {focus.vocab && classroom && (
                    <span className="rounded bg-[#FFB4A2] px-1.5 py-0.5 text-amber-700">{focus.vocab.category}</span>
                  )}
                  {showSignDetails && !focus.sign && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">fingerspelled</span>}
                </div>
              </div>
            </div>

            <p className={`${classroom ? 'text-sm' : 'text-base font-bold'} leading-snug text-slate-700`}>{definition}</p>

            {showSignDetails && (
              <div className="rounded-xl bg-[#F8F6FF] px-3 py-2 text-xs text-slate-700">
                <span className="font-extrabold text-[#5356AD]">How to sign: </span>
                {howTo}
              </div>
            )}

            {showCaption && classroom && sentenceParts.length > 1 && (
              <p className="text-xs italic text-slate-500">
                “
                {sentenceParts.map((part, i) =>
                  i % 2 === 1 ? (
                    <mark key={i} className="rounded bg-[#FFE589] px-0.5 font-bold not-italic text-slate-800">
                      {part}
                    </mark>
                  ) : (
                    <span key={i}>{part}</span>
                  ),
                )}
                ”
              </p>
            )}
          </>
        )}

        {wordWall.length > 0 && (
          <div className="mt-auto border-t border-slate-100 pt-3">
            <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
              {classroom ? `Lesson word wall · ${wordWall.length}` : `Words I learned · ${wordWall.length}`}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {wordWall.map((t) => {
                const d = describe(t);
                const isFocus = focus?.token === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPinned(isFocus && pinned === t ? null : t)}
                    className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold transition ${
                      isFocus ? 'bg-[#5356AD] text-white' : 'bg-slate-100 text-slate-600 hover:bg-[#C3B5FF]'
                    }`}
                  >
                    {showPictures && <span aria-hidden="true">{d.emoji}</span>}
                    <span className="capitalize">{d.word}</span>
                    {pinned === t && <Pin className="h-3 w-3" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
