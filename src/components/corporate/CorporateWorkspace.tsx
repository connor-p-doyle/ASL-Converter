/**
 * PERSON 3 — Corporate workspace for sona.
 *
 * The Listen button is the hero action — large, centered, and always visible.
 * Platform picker is replaced by a simple two-mode audio source toggle (Online/Mic)
 * passed in from the parent. Colours come from the global app theme tokens
 * (see .app-shell in index.css) so the page matches the cerulean 3D stage.
 */
import { useState, type ReactNode } from 'react';
import { Captions, Radio, Square } from 'lucide-react';
import type { ActionItem, AudioSource, EmotionTag, FacialCue, MeetingPlatform } from '../../types/voiceOs';
import { getPlatform } from '../../data/meetingPlatforms';
import SpeakerToneBadge from './SpeakerToneBadge';

interface CorporateWorkspaceProps {
  speakerName: string;
  platform: MeetingPlatform;
  onPlatformChange: (platform: MeetingPlatform) => void;
  glossTokens: string[];
  activeTokenIndex: number;
  fingerspelledTokens?: ReadonlySet<string>;
  rawTranscript: string;
  interimTranscript?: string;
  emotionTag: EmotionTag;
  facialCue: FacialCue;
  isListening: boolean;
  audioSource: AudioSource;
  audioLevel: number;
  onToggleListening: () => void;
  listeningError?: string | null;
  signerViewport: ReactNode;
  fingerspellSlot?: ReactNode;
  engineLabel?: string;
  actionItems: ActionItem[];
  onToggleActionItem: (id: string) => void;
  onRemoveActionItem: (id: string) => void;
  onClearActionItems: () => void;
}

const SECTION_LABEL = 'text-[11px] font-extrabold uppercase tracking-wider text-[var(--app-accent-hover)]';

export default function CorporateWorkspace({
  speakerName,
  platform,
  glossTokens,
  activeTokenIndex,
  fingerspelledTokens,
  rawTranscript,
  interimTranscript = '',
  emotionTag,
  isListening,
  audioSource,
  audioLevel,
  onToggleListening,
  listeningError,
  signerViewport,
  fingerspellSlot,
}: CorporateWorkspaceProps) {
  const [showCaptions, setShowCaptions] = useState(true);
  const platformInfo = getPlatform(platform);
  const sourceHint =
    audioSource === 'mic'
      ? 'Using your microphone — speak near your laptop or room mic'
      : `Share your ${platformInfo.label} browser tab with "Share tab audio" ticked`;
  const hasContent = glossTokens.length > 0 || Boolean(rawTranscript) || Boolean(interimTranscript);
  const hasFingerspelled = Boolean(fingerspelledTokens && fingerspelledTokens.size > 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-[var(--app-shadow)]">
      {/* ── Thin top bar: speaker badge + CC toggle ── */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--app-border)] px-4 py-2.5 sm:px-5">
        <SpeakerToneBadge
          speakerName={speakerName}
          emotionTag={emotionTag}
          isLive={isListening}
          platformLabel={audioSource === 'mic' ? 'Mic' : platformInfo.shortLabel}
        />
        <button
          type="button"
          onClick={() => setShowCaptions((v) => !v)}
          aria-pressed={showCaptions}
          title={showCaptions ? 'Hide English captions' : 'Show English captions'}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
            showCaptions
              ? 'border-[var(--app-border-strong)] bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)]'
              : 'border-[var(--app-border)] bg-transparent text-[var(--app-muted)] hover:bg-[var(--app-surface-2)]'
          }`}
        >
          <Captions className="h-3.5 w-3.5" />
          CC
        </button>
      </header>

      {/* ── Main 2-column layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(360px,1.15fr)_1fr]">
        {/* Left: 3D Signer */}
        <div className="border-b border-[var(--app-border)] bg-[var(--app-surface-2)] p-3 sm:p-4 lg:border-b-0 lg:border-r">
          <div className="relative h-[23rem] overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] sm:h-[27rem] lg:h-[30rem]">
            {signerViewport}
          </div>
        </div>

        {/* Right: Listen hero + captions + signs */}
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          {/* ── LISTEN HERO ── */}
          <div
            className={`flex flex-col items-center gap-3 rounded-2xl border-2 py-6 text-center transition-colors ${
              isListening
                ? 'border-[var(--app-live)] bg-[var(--app-live-soft)]'
                : 'border-[var(--app-border)] bg-[var(--app-surface-2)]'
            }`}
          >
            <button
              type="button"
              onClick={onToggleListening}
              aria-label={isListening ? 'Stop listening' : 'Start listening'}
              className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition-all active:scale-95 ${
                isListening
                  ? 'bg-[var(--app-live)] shadow-rose-500/30 hover:brightness-110'
                  : 'bg-[var(--app-accent)] shadow-sky-500/30 hover:bg-[var(--app-accent-hover)]'
              }`}
            >
              {isListening ? <Square className="h-8 w-8" /> : <Radio className="h-8 w-8" />}
              {/* Audio level ring */}
              {isListening && (
                <span
                  aria-hidden
                  className="absolute inset-0 rounded-full border-4 border-[var(--app-live)] opacity-50 transition-transform"
                  style={{ transform: `scale(${1 + audioLevel * 0.4})` }}
                />
              )}
            </button>

            <div>
              <p className="text-base font-extrabold text-[var(--app-ink)]">
                {isListening ? 'Listening…' : 'Tap to start signing'}
              </p>
              <p className="mt-0.5 max-w-[22rem] text-xs font-medium text-[var(--app-muted)]">
                {isListening ? 'Signing everything it hears in real time' : sourceHint}
              </p>
            </div>

            {listeningError && (
              <p role="alert" className="text-xs font-semibold text-[var(--app-live)]">
                {listeningError}
              </p>
            )}
          </div>

          {/* ── Captions ── */}
          {hasContent && showCaptions && (
            <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] p-4">
              <h3 className={`mb-1.5 ${SECTION_LABEL}`}>Captions</h3>
              <p className="text-lg font-semibold leading-snug text-[var(--app-ink)] sm:text-xl">
                {rawTranscript || <span className="text-[var(--app-muted)]">Listening…</span>}
                {interimTranscript && <span className="text-[var(--app-muted)]"> {interimTranscript}</span>}
              </p>
            </div>
          )}

          {/* ── ASL Sign tokens ── */}
          {hasContent && (
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className={SECTION_LABEL}>ASL Signs</h3>
                {hasFingerspelled && (
                  <span className="text-[11px] font-medium text-[var(--app-muted)]">Dotted = spelled letter by letter</span>
                )}
              </div>

              {glossTokens.length === 0 ? (
                <p className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] px-4 py-3 text-sm text-[var(--app-muted)]">
                  Preparing signs…
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {glossTokens.map((token, i) => {
                    const active = i === activeTokenIndex;
                    const done = activeTokenIndex >= 0 && i < activeTokenIndex;
                    const spelled = fingerspelledTokens?.has(token) ?? false;
                    return (
                      <span
                        key={`${token}-${i}`}
                        title={spelled ? 'Fingerspelled letter by letter' : 'ASL sign'}
                        className={`rounded-xl border px-3 py-1.5 font-mono text-sm font-bold transition-colors sm:text-base ${
                          active
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                            : done
                              ? 'border-[var(--app-border)] bg-transparent text-[var(--app-muted)]'
                              : 'border-[var(--app-border-strong)] bg-[var(--app-accent-soft)] text-[var(--app-ink)]'
                        } ${spelled ? 'underline decoration-[var(--app-accent-hover)] decoration-dotted decoration-2 underline-offset-4' : ''}`}
                      >
                        {token}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {hasContent && fingerspellSlot}

          {/* ── Empty state guide ── */}
          {!hasContent && (
            <p className="text-center text-sm font-medium text-[var(--app-muted)]">
              Hit the button above, then speak — or type a phrase and click Sign.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
