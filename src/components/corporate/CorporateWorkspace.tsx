/**
 * PERSON 3 — Corporate workspace for sona.
 *
 * Crisp, gradient-free, beginner-friendly workspace focused on live meeting
 * ASL signing and clear captions.
 */
import { useState, type ReactNode } from 'react';
import { Captions, Headphones, Mic, Monitor, Users, Video } from 'lucide-react';
import type { ActionItem, EmotionTag, FacialCue, MeetingPlatform } from '../../types/voiceOs';
import { MEETING_PLATFORMS, getPlatform } from '../../data/meetingPlatforms';
import SpeakerToneBadge from './SpeakerToneBadge';

interface CorporateWorkspaceProps {
  speakerName: string;
  platform: MeetingPlatform;
  onPlatformChange: (platform: MeetingPlatform) => void;
  glossTokens: string[];
  activeTokenIndex: number;
  /** Tokens the avatar fingerspells (no library sign), shown with a dotted underline. */
  fingerspelledTokens?: ReadonlySet<string>;
  rawTranscript: string;
  interimTranscript?: string;
  emotionTag: EmotionTag;
  facialCue: FacialCue;
  isListening: boolean;
  signerViewport: ReactNode;
  fingerspellSlot?: ReactNode;
  engineLabel?: string;
  actionItems: ActionItem[];
  onToggleActionItem: (id: string) => void;
  onRemoveActionItem: (id: string) => void;
  onClearActionItems: () => void;
}

const PLATFORM_ICONS: Record<MeetingPlatform, typeof Video> = {
  zoom: Video,
  teams: Users,
  meet: Monitor,
  slack: Headphones,
  boardroom: Mic,
};

const STEP_BADGES = [
  { num: '1', bg: 'bg-[#A2E5DB] text-[#11423B]', text: 'Pick your meeting app below or use Mic.' },
  { num: '2', bg: 'bg-[#FFE589] text-[#4A3800]', text: 'Tap Listen in the top bar (or try a demo).' },
  { num: '3', bg: 'bg-[#C3B5FF] text-[#281E5D]', text: 'Watch the 3D ASL hands and live captions.' },
] as const;

export default function CorporateWorkspace({
  speakerName,
  platform,
  onPlatformChange,
  glossTokens,
  activeTokenIndex,
  fingerspelledTokens,
  rawTranscript,
  interimTranscript = '',
  emotionTag,
  isListening,
  signerViewport,
  fingerspellSlot,
}: CorporateWorkspaceProps) {
  const [showCaptions, setShowCaptions] = useState(true);
  const platformInfo = getPlatform(platform);
  const hasContent = glossTokens.length > 0 || Boolean(rawTranscript) || Boolean(interimTranscript);
  const hasFingerspelled = Boolean(fingerspelledTokens && fingerspelledTokens.size > 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-[#DED7F1] bg-white text-[#27253C]">
      {/* Compact top bar: speaker + source icons + captions icon toggle */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE7FA] px-4 py-3 sm:px-5">
        <SpeakerToneBadge
          speakerName={speakerName}
          emotionTag={emotionTag}
          isLive={isListening}
          platformLabel={platformInfo.label}
        />

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Meeting app"
            className="inline-flex flex-wrap items-center rounded-xl border border-[#DED7F1] bg-[#F8F6FF] p-1"
          >
            {MEETING_PLATFORMS.map((p) => {
              const Icon = PLATFORM_ICONS[p.id];
              const active = p.id === platform;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isListening}
                  onClick={() => onPlatformChange(p.id)}
                  title={p.captureHint}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'bg-[#5356AD] text-white'
                      : 'text-[#55536A] hover:bg-white hover:text-[#27253C]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{p.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            aria-pressed={showCaptions}
            title={showCaptions ? 'Hide English captions' : 'Show English captions'}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
              showCaptions
                ? 'border-[#C3B5FF] bg-[#F3F0FF] text-[#5356AD]'
                : 'border-[#DED7F1] bg-white text-[#64607D] hover:bg-[#F8F6FF]'
            }`}
          >
            <Captions className="h-3.5 w-3.5" />
            <span>CC</span>
          </button>
        </div>
      </header>

      {/* Main 2-column stage: 3D ASL Signer + Captions & Signs */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(360px,1.15fr)_1fr]">
        {/* Left: 3D Signer Viewport inside crisp frame */}
        <div className="border-b border-[#ECE7FA] bg-[#F8F6FF] p-3 sm:p-4 lg:border-b-0 lg:border-r">
          <div className="relative h-[23rem] overflow-hidden rounded-xl border border-[#DED7F1] bg-[#0F172A] sm:h-[27rem] lg:h-[31rem]">
            {signerViewport}
          </div>
        </div>

        {/* Right: Captions & Word-by-Word ASL Signs */}
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          {!hasContent ? (
            <div className="my-auto flex flex-col gap-3 rounded-xl border border-[#DED7F1] bg-[#F8F6FF] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#27253C]">Ready to translate</h2>
                <span className="rounded-full bg-[#A2E5DB] px-2.5 py-0.5 text-[11px] font-bold text-[#11423B]">
                  {platformInfo.label}
                </span>
              </div>

              <ul className="space-y-2.5">
                {STEP_BADGES.map((step) => (
                  <li key={step.num} className="flex items-center gap-2.5 text-sm font-medium text-[#27253C]">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${step.bg}`}
                    >
                      {step.num}
                    </span>
                    <span>{step.text}</span>
                  </li>
                ))}
              </ul>

              <p className="border-t border-[#DED7F1] pt-3 text-xs font-medium text-[#55536A]">
                {platformInfo.captureHint}
              </p>
            </div>
          ) : (
            <>
              {showCaptions && (
                <div className="rounded-xl border border-[#DED7F1] bg-[#F8F6FF] p-4">
                  <div className="mb-1 flex items-center justify-between">
                    <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#5356AD]">
                      Captions
                    </h3>
                  </div>
                  <p className="text-lg font-semibold leading-snug text-[#27253C] sm:text-xl">
                    {rawTranscript || <span className="text-[#64607D]">Listening…</span>}
                    {interimTranscript && <span className="text-[#64607D]"> {interimTranscript}</span>}
                  </p>
                </div>
              )}

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#5356AD]">
                    ASL Signs
                  </h3>
                  {hasFingerspelled && (
                    <span className="text-[11px] font-medium text-[#64607D]">
                      Dotted = spelled letter by letter
                    </span>
                  )}
                </div>

                {glossTokens.length === 0 ? (
                  <p className="rounded-xl border border-[#ECE7FA] bg-[#F8F6FF] px-4 py-3 text-sm text-[#64607D]">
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
                              ? 'border-[#5356AD] bg-[#5356AD] text-white'
                              : done
                                ? 'border-[#E6E2F5] bg-[#F3F0FF] text-[#6E6B8A]'
                                : 'border-[#DED7F1] bg-[#FFF8DC] text-[#27253C]'
                          } ${spelled ? 'underline decoration-[#5356AD] decoration-dotted decoration-2 underline-offset-4' : ''}`}
                        >
                          {token}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {fingerspellSlot}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
