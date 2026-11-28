/**
 * PERSON 5 — App shell. Owns the single shared VoiceOsState and wires every
 * module together for the two editions:
 *   - Corporate Edition (Work): any meeting platform + live action items
 *   - Education & Kids Edition (Learn): young kids + classroom lessons
 *
 * Both editions share one shell: the same top bar, container width, translation
 * bar and global light / dark theme (tokens live on .app-shell in index.css).
 * Feature work should happen inside the components/services; keep this file
 * to wiring so merges stay painless.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle, Send, Zap } from 'lucide-react';
import {
  initialVoiceOsState,
  type AppMode,
  type AudioSource,
  type GlossResult,
  type LearnerLevel,
  type MeetingPlatform,
  type VoiceOsState,
} from './types/voiceOs';
import { useSpeechStream } from './services/speechStream';
import { convertToGloss, GLOSS_MODEL, hasLlmKey } from './services/aslGlossEngine';
import { findCachedResult, getDemoSentences, type DemoSentence } from './services/demoCache';
import { extractActionItems, mergeActionItems } from './services/actionItemExtractor';
import { needsFingerspelling } from './data/aslSignLibrary';
import { getPlatform } from './data/meetingPlatforms';
import EditionSwitcher from './components/ui/EditionSwitcher';
import AudioSourcePicker from './components/ui/AudioSourcePicker';
import ThemeToggle from './components/ui/ThemeToggle';
import AslAvatarCanvas from './components/avatar/AslAvatarCanvas';
import FingerspellCard from './components/avatar/FingerspellCard';
import CorporateWorkspace from './components/corporate/CorporateWorkspace';
import EducationKidsStage from './components/education/EducationKidsStage';
import PracticeMirror from './components/education/PracticeMirror';

interface ActiveToken {
  index: number;
  token: string | null;
  fingerspelled: boolean;
}

const LLM_LABEL = `LLM · ${GLOSS_MODEL}`;
const MOCK_LABEL = 'Local mock engine';
const THEME_KEY = 'voice-os.theme';
/** Earlier builds stored the Education-only theme here. */
const LEGACY_THEME_KEY = 'voice-os.education-theme';

const DEMO_CHIP_COLORS = [
  'bg-[#FFB4A2] text-[#5C1A0E] hover:bg-[#FCA590]',
  'bg-[#A2E5DB] text-[#11423B] hover:bg-[#8EDBD0]',
  'bg-[#FFE589] text-[#4A3800] hover:bg-[#FDDD68]',
  'bg-[#C9D6FF] text-[#1E2A5E] hover:bg-[#B5C6FF]',
];

function defaultSpeaker(mode: AppMode, level: LearnerLevel): string {
  if (mode === 'corporate') return 'You';
  return level === 'classroom' ? 'Teacher' : 'Kid';
}

/** Saved choice wins; otherwise dark, matching the cerulean 3D stage. */
function readInitialDarkMode(): boolean {
  try {
    const saved = window.localStorage.getItem(THEME_KEY) ?? window.localStorage.getItem(LEGACY_THEME_KEY);
    if (saved === 'light') return false;
    if (saved === 'dark') return true;
  } catch {
    // Storage unavailable: fall through to the default.
  }
  return true;
}

export default function App() {
  const [state, setState] = useState<VoiceOsState>(initialVoiceOsState);
  const patch = useCallback((p: Partial<VoiceOsState>) => setState((s) => ({ ...s, ...p })), []);

  const [speakerName, setSpeakerName] = useState(defaultSpeaker(initialVoiceOsState.mode, initialVoiceOsState.learnerLevel));
  const [playKey, setPlayKey] = useState(0);
  const [active, setActive] = useState<ActiveToken>({ index: -1, token: null, fingerspelled: false });
  const [engineLabel, setEngineLabel] = useState(hasLlmKey ? LLM_LABEL : MOCK_LABEL);
  const [typed, setTyped] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [showDemos, setShowDemos] = useState(false);
  const [practicePick, setPracticePick] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(readInitialDarkMode);
  const requestIdRef = useRef(0);

  const corporate = state.mode === 'corporate';

  /* ---------------- translation pipeline ---------------- */

  const applyResult = useCallback(
    (transcript: string, result: GlossResult, speaker: string) => {
      setState((s) => ({
        ...s,
        rawTranscript: transcript,
        aslGlossTokens: result.glossTokens,
        facialCue: result.facialCue,
        emotionTag: result.emotionTag,
        kidVisualPrompt: result.kidVisualPrompt,
        actionItems:
          s.mode === 'corporate'
            ? mergeActionItems(s.actionItems, extractActionItems(transcript, speaker, result.emotionTag))
            : s.actionItems,
      }));
      setPlayKey((k) => k + 1);
    },
    [],
  );

  const translate = useCallback(
    async (transcript: string) => {
      const text = transcript.trim();
      if (!text) return;
      const requestId = ++requestIdRef.current;

      const cached = findCachedResult(text, state.mode);
      if (cached) {
        applyResult(text, cached, speakerName);
        setEngineLabel('Demo cache');
        return;
      }

      patch({ rawTranscript: text });
      setIsTranslating(true);
      try {
        const result = await convertToGloss(text, state.mode);
        if (requestId !== requestIdRef.current) return; // a newer phrase already won
        applyResult(text, result, speakerName);
        setEngineLabel(result.engine === 'llm' ? LLM_LABEL : MOCK_LABEL);
      } finally {
        if (requestId === requestIdRef.current) setIsTranslating(false);
      }
    },
    [state.mode, speakerName, applyResult, patch],
  );

  const speech = useSpeechStream({
    source: state.audioSource,
    onFinalTranscript: (text) => {
      void translate(text);
    },
  });

  useEffect(() => {
    patch({ isListening: speech.isListening });
  }, [speech.isListening, patch]);

  /* ---------------- handlers ---------------- */

  const handleEditionChange = (mode: AppMode) => {
    if (mode === state.mode) return;
    speech.stop();
    requestIdRef.current++;
    setSpeakerName(defaultSpeaker(mode, state.learnerLevel));
    setActive({ index: -1, token: null, fingerspelled: false });
    setPracticePick(null);
    setShowDemos(false);
    patch({
      ...initialVoiceOsState,
      mode,
      meetingPlatform: state.meetingPlatform,
      learnerLevel: state.learnerLevel,
      actionItems: state.actionItems, // keep the meeting's action items across a quick switch
      audioSource: mode === 'education' ? 'mic' : getPlatform(state.meetingPlatform).defaultSource,
    });
  };

  const handlePlatformChange = (meetingPlatform: MeetingPlatform) => {
    patch({ meetingPlatform, audioSource: getPlatform(meetingPlatform).defaultSource });
  };

  const handleLearnerLevelChange = (learnerLevel: LearnerLevel) => {
    patch({ learnerLevel });
    setSpeakerName(defaultSpeaker('education', learnerLevel));
  };

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    try {
      window.localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    } catch {
      // Keep the selected mode for this session if storage is unavailable.
    }
  };

  const handleSourceChange = (audioSource: AudioSource) => patch({ audioSource });

  const toggleListening = () => {
    if (speech.isListening) speech.stop();
    else void speech.start();
  };

  const runDemo = (demo: DemoSentence) => {
    if (speech.isListening) speech.stop();
    requestIdRef.current++;
    setSpeakerName(demo.speaker);
    setEngineLabel('Demo cache');
    if (demo.platform) patch({ meetingPlatform: demo.platform, audioSource: getPlatform(demo.platform).defaultSource });
    if (demo.level) patch({ learnerLevel: demo.level });
    applyResult(demo.transcript, demo.result, demo.speaker);
  };

  const submitTyped = (e: FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return;
    if (corporate) setSpeakerName('You');
    void translate(typed);
    setTyped('');
  };

  const handleTokenChange = useCallback((index: number, token: string | null, fingerspelled: boolean) => {
    setActive({ index, token, fingerspelled });
  }, []);

  const toggleActionItem = (id: string) =>
    setState((s) => ({ ...s, actionItems: s.actionItems.map((a) => (a.id === id ? { ...a, done: !a.done } : a)) }));
  const removeActionItem = (id: string) =>
    setState((s) => ({ ...s, actionItems: s.actionItems.filter((a) => a.id !== id) }));
  const clearActionItems = () => patch({ actionItems: [] });

  /* ---------------- derived ---------------- */

  const fingerspelledTokens = useMemo(
    () => new Set(state.aslGlossTokens.filter(needsFingerspelling)),
    [state.aslGlossTokens],
  );

  const signableTokens = state.aslGlossTokens.filter((t) => !fingerspelledTokens.has(t));
  const practiceTarget =
    practicePick && state.aslGlossTokens.includes(practicePick)
      ? practicePick
      : (signableTokens[0] ?? state.aslGlossTokens[0] ?? null);

  const avatar = (
    <AslAvatarCanvas
      key={state.mode}
      edition={state.mode}
      colorMode={darkMode ? 'dark' : 'light'}
      glossTokens={state.aslGlossTokens}
      facialCue={state.facialCue}
      emotionTag={state.emotionTag}
      playKey={playKey}
      className="absolute inset-0"
      onTokenChange={handleTokenChange}
    />
  );

  const demos = getDemoSentences(state.mode);

  const translationControls = (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5 shadow-[var(--app-shadow)]">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={submitTyped} className="flex min-w-0 flex-1 items-center gap-2">
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-label={corporate ? 'Type what was said in the meeting' : 'Type a sentence or lesson line'}
            placeholder={corporate ? 'Type anything spoken in the meeting to sign…' : 'Type a sentence or lesson line to sign…'}
            className="min-w-0 flex-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2 text-sm text-[var(--app-ink)] outline-none transition-colors placeholder:text-[var(--app-muted)] focus:border-[var(--app-accent-hover)]"
          />
          <button
            type="submit"
            disabled={isTranslating}
            aria-label="Translate to ASL"
            title="Translate to ASL"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--app-accent)] px-3.5 py-2 text-xs font-bold text-[var(--app-on-accent)] transition-colors hover:bg-[var(--app-accent-hover)] disabled:opacity-60"
          >
            {isTranslating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span className="hidden sm:inline">Sign</span>
          </button>
        </form>

        <button
          type="button"
          onClick={() => setShowDemos((v) => !v)}
          aria-expanded={showDemos}
          title="Try a 1-click demo phrase"
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
            showDemos
              ? 'border-[var(--app-accent-hover)] bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)]'
              : 'border-[var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-ink)] hover:border-[var(--app-border-strong)]'
          }`}
        >
          <Zap className="h-3.5 w-3.5 text-amber-500" />
          <span>Demos</span>
        </button>
      </div>

      {showDemos && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--app-border)] pt-2">
          <span className="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--app-accent-hover)]">
            <Zap className="h-3 w-3" /> Try:
          </span>
          {demos.map((demo, idx) => (
            <button
              key={demo.id}
              type="button"
              onClick={() => {
                runDemo(demo);
                setShowDemos(false);
              }}
              title={demo.transcript}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${DEMO_CHIP_COLORS[idx % DEMO_CHIP_COLORS.length]}`}
            >
              {demo.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  /* ---------------- render ---------------- */

  return (
    <div data-theme={darkMode ? 'dark' : 'light'} className="app-shell transition-colors duration-300">
      <div className="mx-auto flex max-w-[82rem] flex-col gap-4 px-4 py-4 sm:px-6">
        {/* Shared top bar (identical in Work and Learn) */}
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex items-center gap-2.5">
            <span className="app-logo">
              <img src={`${import.meta.env.BASE_URL}education/sona-logo.png`} alt="" width={677} height={369} />
            </span>
            <h1 className="sr-only">Sona — Empowering Deaf Communities</h1>
            <span className="rounded-full border border-[var(--app-border-strong)] bg-[var(--app-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--app-accent-ink)]">
              Live ASL
            </span>
          </div>

          <EditionSwitcher edition={state.mode} onChange={handleEditionChange} />

          <div className="flex flex-wrap items-start justify-end gap-2">
            <AudioSourcePicker
              source={state.audioSource}
              onSourceChange={handleSourceChange}
              isListening={state.isListening}
              onToggleListening={toggleListening}
              audioLevel={speech.audioLevel}
              error={speech.error}
              allowTabCapture={corporate}
            />
            <ThemeToggle darkMode={darkMode} onToggle={toggleTheme} />
          </div>
        </header>

        {translationControls}

        {/* Edition content */}
        {corporate ? (
          <main>
            <CorporateWorkspace
              speakerName={speakerName}
              platform={state.meetingPlatform}
              onPlatformChange={handlePlatformChange}
              glossTokens={state.aslGlossTokens}
              activeTokenIndex={active.index}
              fingerspelledTokens={fingerspelledTokens}
              rawTranscript={state.rawTranscript}
              interimTranscript={speech.interimTranscript}
              emotionTag={state.emotionTag}
              facialCue={state.facialCue}
              isListening={state.isListening}
              audioSource={state.audioSource}
              audioLevel={speech.audioLevel}
              onToggleListening={toggleListening}
              listeningError={speech.error}
              signerViewport={avatar}
              engineLabel={engineLabel}
              fingerspellSlot={
                active.fingerspelled && active.token ? (
                  <FingerspellCard key={`${active.token}-${active.index}`} word={active.token} intervalMs={380} />
                ) : null
              }
              actionItems={state.actionItems}
              onToggleActionItem={toggleActionItem}
              onRemoveActionItem={removeActionItem}
              onClearActionItems={clearActionItems}
            />
          </main>
        ) : (
          <main className="education-scope flex flex-col gap-4">
            <EducationKidsStage
              glossTokens={state.aslGlossTokens}
              rawTranscript={state.rawTranscript}
              interimTranscript={speech.interimTranscript}
              kidVisualPrompt={state.kidVisualPrompt}
              activeTokenIndex={active.index}
              signerViewport={avatar}
              learnerLevel={state.learnerLevel}
              onLearnerLevelChange={handleLearnerLevelChange}
              speakerName={speakerName}
              onReplay={() => setPlayKey((k) => k + 1)}
              onToggleListening={toggleListening}
              isListening={speech.isListening}
              listeningError={speech.error}
              onPlayExample={(transcript, glossTokens) =>
                runDemo({
                  id: 'education-example',
                  mode: 'education',
                  speaker: 'Kid',
                  label: transcript,
                  transcript,
                  result: { glossTokens, facialCue: 'neutral', emotionTag: 'CALM', kidVisualPrompt: '' },
                })
              }
            />

            <details className="education-options rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 shadow-[var(--app-shadow)]">
              <summary className="education-disclosure-button">Sign practice</summary>
              <div className="mt-3 grid gap-3">
                {state.aslGlossTokens.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="text-sm font-extrabold text-[var(--app-muted)]">Practise a word:</span>
                    {state.aslGlossTokens.map((t, i) => (
                      <button
                        key={`${t}-${i}`}
                        type="button"
                        onClick={() => setPracticePick(t)}
                        className={`rounded-full border px-3 py-1 text-sm font-extrabold transition-colors ${
                          t === practiceTarget
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                            : 'border-[var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-accent-ink)] hover:border-[var(--app-border-strong)]'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mx-auto w-full max-w-3xl">
                  <PracticeMirror targetGloss={practiceTarget} level={state.learnerLevel} />
                </div>
              </div>
            </details>
          </main>
        )}

        <footer className="pb-4 text-center text-[11px] text-[var(--app-muted)]">
          Sign animations are simplified approximations. Validate with Deaf ASL users before relying on them.
        </footer>
      </div>
    </div>
  );
}
