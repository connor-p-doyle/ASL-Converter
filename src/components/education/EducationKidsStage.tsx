/**
 * PERSON 4 — Education (Learn) stage.
 *
 * Lives inside the shared app shell (same top bar, container width and theme as
 * Work). Keeps Education's own character: colourful word cards with ASL sign
 * visuals, the lip-reading + caption panel, and the learning-tools sidebar.
 */
import { useId, useState, type ReactNode } from 'react';
import { Baby, GraduationCap, Mic, MicOff, RotateCcw } from 'lucide-react';
import type { LearnerLevel } from '../../types/voiceOs';
import { getSign } from '../../data/aslSignLibrary';
import { getVocab } from '../../data/vocabularyGlossary';
import VocabularySpotlight from './VocabularySpotlight';
import SignIllustration from './SignIllustration';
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
  speakerName: string;
  onReplay?: () => void;
  onPlayExample?: (transcript: string, glossTokens: string[]) => void;
  onToggleListening?: () => void;
  isListening?: boolean;
  listeningError?: string | null;
  /** Optional override for the visual inside each word card. */
  renderWordSign?: (word: { token: string; index: number; active: boolean }) => ReactNode;
}

const DISPLAY_OPTIONS = [
  { key: 'signs', label: 'Signs' },
  { key: 'pictures', label: 'Pictures' },
  { key: 'words', label: 'Words' },
  { key: 'captions', label: 'Captions' },
] as const;

const LEVELS: Array<{ value: LearnerLevel; label: string; Icon: typeof Baby }> = [
  { value: 'kids', label: 'Young kids', Icon: Baby },
  { value: 'classroom', label: 'Classroom', Icon: GraduationCap },
];

const EXAMPLE_WORDS = [
  { token: 'ME', word: 'I' },
  { token: 'LOVE', word: 'love' },
  { token: 'DOG', word: 'dogs' },
];
const EXAMPLE_TRANSCRIPT = 'I love dogs.';

const CARD_COLORS = ['edu-card-coral', 'edu-card-mint', 'edu-card-sun', 'edu-card-lilac'];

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
  onPlayExample,
  onToggleListening,
  isListening = false,
  listeningError,
  renderWordSign,
}: EducationKidsStageProps) {
  const settingsId = useId();
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [display, setDisplay] = useState({
    signs: true, pictures: true, words: true, captions: true,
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
      word: vocab?.word ?? sign?.english.split('/')[0].trim() ?? token.toLowerCase(),
    };
  });
  const highlightedIndex = showExample ? 1 : activeTokenIndex;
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
      <aside aria-label="Learning tools" className="education-sidebar">
        <div role="radiogroup" aria-label="Learner level" className="education-levels">
          {LEVELS.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={learnerLevel === value}
              onClick={() => onLearnerLevelChange(value)}
            >
              <Icon aria-hidden="true" size={15} />
              {label}
            </button>
          ))}
        </div>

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
        {showCards && (
          <section aria-label="Word cards">
            {words.length === 0 && <p className="education-empty">Speak, or type a lesson line above, to add words.</p>}
            <ul className="education-cards" aria-label="Words in signing order">
              {words.map(({ token, word }, index) => (
                <li
                  key={`${token}-${index}`}
                  aria-current={index === highlightedIndex ? 'true' : undefined}
                  className={`education-card ${CARD_COLORS[index % CARD_COLORS.length]}`}
                >
                  {display.signs && (
                    <div className="education-sign">
                      {renderWordSign?.({ token, index, active: index === activeTokenIndex }) ?? (
                        <SignIllustration token={token} word={word} />
                      )}
                    </div>
                  )}
                  {display.words && <h3>{word}</h3>}
                </li>
              ))}
            </ul>
            {classroom && display.pictures && kidVisualPrompt && <p className="education-prompt">{kidVisualPrompt}</p>}
          </section>
        )}

        {display.captions && (
          <section aria-label="Captions" className="education-caption-panel">
            <p aria-label={saidLabel} className="education-caption">
              {spokenWords.map((part, index) => index === captionIndex
                ? <mark key={index}>{part}</mark>
                : part)}
              {interimTranscript && <span className="education-interim">{transcript && ' '}{interimTranscript}</span>}
              {!transcript && !interimTranscript && <span className="education-hint">Captions appear when you speak.</span>}
            </p>
          </section>
        )}

        <div className="education-actions">
          {onToggleListening && (
            <button
              type="button"
              onClick={onToggleListening}
              aria-pressed={isListening}
              aria-label={isListening ? 'Stop listening' : 'Start listening'}
              title={isListening ? 'Stop listening' : 'Start listening'}
            >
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
        {listeningError && <p role="alert" className="education-error">{listeningError}</p>}

        <details className="education-options" hidden={!display.signs}>
          <summary className="education-disclosure-button">Show 3D signer</summary>
          <div className="education-signer">{signerViewport}</div>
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
