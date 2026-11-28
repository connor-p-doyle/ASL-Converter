import { useId, useState, type ReactNode } from 'react';
import { Hand, Mic, MicOff, Moon, RotateCcw } from 'lucide-react';
import type { LearnerLevel } from '../../types/voiceOs';
import { getSign } from '../../data/aslSignLibrary';
import { getVocab } from '../../data/vocabularyGlossary';
import VocabularySpotlight from './VocabularySpotlight';
import './education.css';

interface EducationKidsStageProps {
  glossTokens: string[];
  rawTranscript: string;
  interimTranscript?: string;
  kidVisualPrompt: string;
  activeTokenIndex: number;
  signerViewport: ReactNode;
  learnerLevel: LearnerLevel;
  onLearnerLevelChange: (level: LearnerLevel) => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  speakerName: string;
  onReplay?: () => void;
  onPlayExample?: (transcript: string, glossTokens: string[]) => void;
  onToggleListening?: () => void;
  isListening?: boolean;
  listeningError?: string | null;
  onExitEducation?: () => void;
  lessonOptions?: ReactNode;
  renderWordSign?: (word: { token: string; index: number; active: boolean }) => ReactNode;
  lipViewport?: ReactNode;
  /** Index in glossTokens reported by lip playback. Use -1 when idle. */
  lipActiveTokenIndex?: number;
}

const DISPLAY_OPTIONS = [
  { key: 'signs', label: 'Signs' },
  { key: 'lips', label: 'Lips' },
  { key: 'pictures', label: 'Pictures' },
  { key: 'words', label: 'Words' },
  { key: 'captions', label: 'Captions' },
] as const;

const EXAMPLE_WORDS = [
  { token: 'ME', word: 'I' },
  { token: 'LOVE', word: 'love' },
  { token: 'DOG', word: 'dogs' },
];
const EXAMPLE_TRANSCRIPT = 'I love dogs.';

const CARD_COLORS = ['bg-[#FFB4A2]', 'bg-[#A2E5DB]', 'bg-[#FFE589]', 'bg-[#C3B5FF]'];

export default function EducationKidsStage({
  glossTokens,
  rawTranscript,
  interimTranscript = '',
  kidVisualPrompt,
  activeTokenIndex,
  signerViewport,
  learnerLevel,
  onLearnerLevelChange,
  darkMode,
  onToggleTheme,
  speakerName,
  onReplay,
  onPlayExample,
  onToggleListening,
  isListening = false,
  listeningError,
  onExitEducation,
  lessonOptions,
  renderWordSign,
  lipViewport,
  lipActiveTokenIndex,
}: EducationKidsStageProps) {
  const settingsId = useId();
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [display, setDisplay] = useState({
    signs: true, lips: true, pictures: true, words: true, captions: true,
  });
  const classroom = learnerLevel === 'classroom';
  const showExample = !classroom && !rawTranscript && !interimTranscript && glossTokens.length === 0;
  const isSample = rawTranscript === EXAMPLE_TRANSCRIPT && glossTokens.length === EXAMPLE_WORDS.length
    && EXAMPLE_WORDS.every(({ token }, index) => glossTokens[index] === token);
  const words = showExample || isSample ? EXAMPLE_WORDS : glossTokens.map((token) => {
    const sign = getSign(token);
    const vocab = getVocab(token);
    return {
      token,
      word: vocab?.word ?? sign?.english ?? token.toLowerCase(),
    };
  });
  const playbackIndex = display.lips ? lipActiveTokenIndex ?? activeTokenIndex : activeTokenIndex;
  const highlightedIndex = showExample ? 1 : playbackIndex;
  const transcript = showExample ? EXAMPLE_TRANSCRIPT : rawTranscript;
  const playLabel = showExample ? 'Play sample signs' : 'Replay signs';
  const showCards = display.signs || display.words;
  const saidLabel = speakerName === 'Kid' || speakerName === 'You'
    ? 'You said'
    : speakerName.replace(/\s*\(.*\)\s*$/, '') + ' said';

  const activeGloss = words[highlightedIndex]?.token;
  const spokenWords = transcript.split(/(\s+)/);
  // Highlight only an unambiguous transcript match. ASL gloss can reorder words.
  const signWords = activeGloss
    ? [activeGloss, getSign(activeGloss)?.english, getVocab(activeGloss)?.word]
        .filter(Boolean).join(' / ').toLowerCase().split(' / ')
    : [];
  const captionMatches = spokenWords.map((word) => {
    const text = word.toLowerCase().replace(/[^\p{L}']/gu, '');
    return signWords.includes(text) || signWords.includes(text.replace(/s$/, ''));
  });
  const captionIndex = captionMatches.filter(Boolean).length === 1 ? captionMatches.indexOf(true) : -1;

  return (
    <div className="education-stage">
      <aside aria-label="Education sidebar" className="education-sidebar">
        <nav aria-label="Sona editions" className="education-editions">
          <button
            type="button"
            aria-current="page"
            onClick={() => onLearnerLevelChange('kids')}
          >
            Education
          </button>
          {onExitEducation && <button type="button" onClick={onExitEducation}>Corporate</button>}
        </nav>
        <section aria-label="Display settings" className="education-settings">
          <button
            type="button"
            aria-expanded={settingsOpen}
            aria-controls={settingsId}
            onClick={() => setSettingsOpen(!settingsOpen)}
            className="education-tools-button"
          >
            Learning tools
          </button>
          <div id={settingsId} hidden={!settingsOpen}>
            <fieldset>
              <legend className="sr-only">Show on stage</legend>
              {DISPLAY_OPTIONS.filter(({ key }) => classroom || key !== 'pictures').map(({ key, label }) => (
                <label key={key} className="education-toggle">
                  <input
                    type="checkbox"
                    checked={display[key]}
                    onChange={(event) => setDisplay({ ...display, [key]: event.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          </div>
        </section>
      </aside>

      <div className="education-lesson">
        <header className="education-brand">
          <h1>
            <img
              src={`${import.meta.env.BASE_URL}education/sona-logo.png`}
              alt="Sona — Empowering Deaf Communities"
              width={677}
              height={369}
            />
          </h1>
          <button
            type="button"
            role="switch"
            aria-checked={darkMode}
            onClick={onToggleTheme}
            className="education-theme-toggle"
          >
            <Moon aria-hidden="true" size={15} />
            Dark mode
          </button>
        </header>

        {showCards && (
          <section aria-label="Word cards">
            {words.length === 0 && <p className="py-4">Speak or open Lesson options to add words.</p>}
            <ul className="education-cards" aria-label="Words in signing order">
              {words.map(({ token, word }, index) => (
                <li
                  key={`${token}-${index}`}
                  aria-current={index === highlightedIndex ? 'true' : undefined}
                  className={`education-card ${CARD_COLORS[index % CARD_COLORS.length]}`}
                >
                  {display.signs && (
                    <div className="education-sign" aria-label={`ASL sign for ${word}`}>
                      {(!showExample && renderWordSign?.({ token, index, active: index === activeTokenIndex }))
                        || <Hand aria-hidden="true" size={24} />}
                    </div>
                  )}
                  {display.words && <h3>{word}</h3>}
                </li>
              ))}
            </ul>
            {classroom && display.pictures && kidVisualPrompt && <p className="mt-3 text-sm">{kidVisualPrompt}</p>}
          </section>
        )}

        <section hidden={!display.lips && !display.captions} aria-label="Lip animation and captions" className="education-mouth-panel">
          <div hidden={!display.lips} className="education-mouth-area">
            {lipViewport ?? (
              <div className="education-lips" role="img" aria-label="Lips illustration">
                <span />
              </div>
            )}
          </div>
          {display.captions && (
            <p aria-label={saidLabel} className="education-caption">
              {spokenWords.map((part, index) => index === captionIndex
                ? <mark key={index}>{part}</mark>
                : part)}
              {interimTranscript && <span className="text-slate-600">{transcript && ' '}{interimTranscript}</span>}
              {!transcript && !interimTranscript && <span className="text-sm text-slate-600">Captions appear when you speak.</span>}
            </p>
          )}
        </section>

        <div className="education-actions">
          {onToggleListening && (
            <button type="button" onClick={onToggleListening} aria-pressed={isListening} aria-label={isListening ? 'Stop listening' : 'Start listening'} title={isListening ? 'Stop listening' : 'Start listening'}>
              {isListening ? <MicOff aria-hidden="true" size={20} /> : <Mic aria-hidden="true" size={20} />}
            </button>
          )}
          {onReplay && (
            <button
              type="button"
              onClick={() => {
                if (showExample && onPlayExample) onPlayExample(EXAMPLE_TRANSCRIPT, EXAMPLE_WORDS.map(({ token }) => token));
                else onReplay();
              }}
              disabled={words.length === 0 || (showExample && !onPlayExample)}
              aria-label={playLabel}
              title={playLabel}
            >
              <RotateCcw aria-hidden="true" size={20} />
            </button>
          )}
        </div>
        {listeningError && <p role="alert" className="text-center text-sm text-rose-800">{listeningError}</p>}

        <details className="education-options">
          <summary className="education-disclosure-button">Lesson options</summary>
          <div className="mt-3 grid gap-3">
            <button
              type="button"
              onClick={() => onLearnerLevelChange(classroom ? 'kids' : 'classroom')}
              className="justify-self-start rounded-lg border border-[#C3B5FF] px-3 py-2 text-sm"
            >
              {classroom ? 'Switch to Young Kids' : 'Switch to Classroom'}
            </button>
            {lessonOptions}
            <details hidden={!display.signs || Boolean(renderWordSign)}>
              <summary>Show ASL signer</summary>
              <div className="relative mt-2 h-64 overflow-hidden rounded-xl bg-[#C3B5FF]">
                {signerViewport}
              </div>
            </details>
          </div>
        </details>

        <div hidden={!classroom}>
          <VocabularySpotlight
            className="max-h-96"
            glossTokens={glossTokens}
            activeTokenIndex={activeTokenIndex}
            rawTranscript={rawTranscript}
            learnerLevel={learnerLevel}
            showPictures={classroom && display.pictures}
            showCaption={display.captions}
            showSignDetails={display.signs}
          />
        </div>
      </div>
    </div>
  );
}
