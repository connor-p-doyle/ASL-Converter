/**
 * PERSON 5 — App shell. Owns the single shared VoiceOsState and wires every
 * module together for the two editions:
 *   - Corporate Edition: any meeting platform + live action items
 *   - Education & Kids Edition: young kids + classroom lessons
 * Feature work should happen inside the components/services; keep this file
 * to wiring so merges stay painless.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Hand, LoaderCircle, Send, Zap } from 'lucide-react';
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
const EDUCATION_THEME_KEY = 'voice-os.education-theme';

function defaultSpeaker(mode: AppMode, level: LearnerLevel): string {
  if (mode === 'corporate') return 'You';
  return level === 'classroom' ? 'Teacher' : 'Kid';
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
  const [educationDarkMode, setEducationDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem(EDUCATION_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });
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

  const toggleEducationTheme = () => {
    const darkMode = !educationDarkMode;
    setEducationDarkMode(darkMode);
    try {
      window.localStorage.setItem(EDUCATION_THEME_KEY, darkMode ? 'dark' : 'light');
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
      glossTokens={state.aslGlossTokens}
      facialCue={state.facialCue}
      emotionTag={state.emotionTag}
      playKey={playKey}
      theme={corporate || educationDarkMode ? 'dark' : 'kids'}
      className="absolute inset-0"
      onTokenChange={handleTokenChange}
    />
  );

  const demos = getDemoSentences(state.mode);
  const demoChipColors = [
    'bg-[#FFB4A2] text-[#5C1A0E] hover:bg-[#FCA590]',
    'bg-[#A2E5DB] text-[#11423B] hover:bg-[#8EDBD0]',
    'bg-[#FFE589] text-[#4A3800] hover:bg-[#FDDD68]',
    'bg-[#C3B5FF] text-[#281E5D] hover:bg-[#B2A1FA]',
  ];

  const translationControls = (
    <div
      className={`flex flex-col gap-2.5 rounded-2xl border p-2.5 ${
        corporate ? 'border-[#DED7F1] bg-white' : 'border-[#C3B5FF] bg-[#F8F6FF]'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={submitTyped} className="flex min-w-0 flex-1 items-center gap-2">
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={corporate ? 'Type anything spoken in the meeting to sign…' : '…or type a sentence or lesson line'}
            className={`min-w-0 flex-1 rounded-xl border px-3.5 py-2 text-sm outline-none transition-colors focus:border-[#5356AD] ${
              corporate
                ? 'border-[#DED7F1] bg-[#F8F6FF] text-[#27253C] placeholder:text-[#64607D]'
                : 'border-black/10 bg-white text-slate-800 placeholder:text-slate-400 focus:border-violet-400'
            }`}
          />
          <button
            type="submit"
            disabled={isTranslating}
            aria-label="Translate to ASL"
            title="Translate to ASL"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-colors disabled:opacity-60 ${
              corporate ? 'bg-[#5356AD] hover:bg-[#434696]' : 'bg-violet-500 hover:bg-violet-600'
            }`}
          >
            {isTranslating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span className="hidden sm:inline">Sign</span>
          </button>
        </form>

        {corporate && (
          <button
            type="button"
            onClick={() => setShowDemos((v) => !v)}
            aria-expanded={showDemos}
            title="Try a 1-click demo phrase"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
              showDemos
                ? 'border-[#5356AD] bg-[#F3F0FF] text-[#5356AD]'
                : 'border-[#DED7F1] bg-[#FFE589] text-[#4A3800] hover:bg-[#FDDD68]'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Demos</span>
          </button>
        )}
      </div>

      {(!corporate || showDemos) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[#ECE7FA] pt-2">
          <span className="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#5356AD]">
            <Zap className="h-3 w-3" /> Try:
          </span>
          {demos.map((demo, idx) => (
            <button
              key={demo.id}
              type="button"
              onClick={() => {
                runDemo(demo);
                if (corporate) setShowDemos(false);
              }}
              title={demo.transcript}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                corporate
                  ? demoChipColors[idx % demoChipColors.length]
                  : 'bg-violet-100 text-violet-700 hover:bg-violet-200'
              }`}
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
    <div
      data-theme={corporate ? undefined : educationDarkMode ? 'dark' : 'light'}
      className={`min-h-full transition-colors duration-300 ${
        corporate
          ? 'bg-[#F8F6FF] text-[#27253C]'
          : 'education-theme text-slate-800'
      }`}
    >
      <div className={corporate ? 'mx-auto flex max-w-[82rem] flex-col gap-4 px-4 py-4 sm:px-6' : 'mx-auto max-w-[865px]'}>
        {corporate && (
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5356AD] text-white">
                <Hand className="h-4.5 w-4.5" />
              </div>
              <div className="flex items-baseline gap-2">
                <h1 className="font-['Fredoka',ui-rounded,system-ui,sans-serif] text-2xl font-semibold tracking-tight text-[#5356AD]">
                  sona.
                </h1>
                <span className="hidden rounded-full bg-[#A2E5DB] px-2 py-0.5 text-[11px] font-bold text-[#11423B] sm:inline">
                  Live ASL
                </span>
              </div>
            </div>

            <EditionSwitcher edition={state.mode} onChange={handleEditionChange} />

            <AudioSourcePicker
              source={state.audioSource}
              onSourceChange={handleSourceChange}
              isListening={state.isListening}
              onToggleListening={toggleListening}
              audioLevel={speech.audioLevel}
              error={speech.error}
              allowTabCapture={corporate}
              variant="light"
            />
          </header>
        )}
        {corporate && translationControls}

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
          <main>
            <EducationKidsStage
              glossTokens={state.aslGlossTokens}
              rawTranscript={state.rawTranscript}
              interimTranscript={speech.interimTranscript}
              kidVisualPrompt={state.kidVisualPrompt}
              activeTokenIndex={active.index}
              signerViewport={avatar}
              learnerLevel={state.learnerLevel}
              onLearnerLevelChange={handleLearnerLevelChange}
              darkMode={educationDarkMode}
              onToggleTheme={toggleEducationTheme}
              speakerName={speakerName}
              onReplay={() => setPlayKey((k) => k + 1)}
              onToggleListening={toggleListening}
              isListening={speech.isListening}
              listeningError={speech.error}
              onExitEducation={() => handleEditionChange('corporate')}
              onPlayExample={(transcript, glossTokens) => runDemo({
                id: 'education-example',
                mode: 'education',
                speaker: 'Kid',
                label: transcript,
                transcript,
                result: { glossTokens, facialCue: 'neutral', emotionTag: 'CALM', kidVisualPrompt: '' },
              })}
              lessonOptions={translationControls}
            />

            <details className="px-4 py-2 text-sm text-[#5356AD]">
              <summary className="education-disclosure-button">Sign practice</summary>
              <div className="mt-3 grid gap-3">
                {state.aslGlossTokens.length > 0 && (
                  <div className={`flex flex-wrap items-center justify-center gap-2 ${state.learnerLevel === 'classroom' ? 'font-sans' : 'font-kids'}`}>
                    <span className="text-sm font-extrabold text-slate-500">Practise a word:</span>
                    {state.aslGlossTokens.map((t, i) => (
                      <button
                        key={`${t}-${i}`}
                        type="button"
                        onClick={() => setPracticePick(t)}
                        className={`rounded-full px-3 py-1 text-sm font-extrabold transition ${
                          t === practiceTarget ? 'bg-violet-500 text-white' : 'bg-white text-violet-600 shadow-sm hover:bg-violet-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}

                <PracticeMirror targetGloss={practiceTarget} level={state.learnerLevel} />
              </div>
            </details>
          </main>
        )}

        <footer className={`pb-4 text-center text-[11px] ${corporate ? 'text-[#64607D]' : 'text-slate-600'}`}>
          Sign animations are simplified approximations. Validate with Deaf ASL users before relying on them.
        </footer>
      </div>
    </div>
  );
}
