/**
 * PERSON 3 — Corporate Edition workspace.
 *
 * Focused on the core goal: turn live meeting speech (Zoom, Teams, Meet, Slack,
 * or an in-person mic) into clear 3D ASL signing and readable captions.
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
    <section className="overflow-hidden rounded-2xl border border-slate-700 bg-[#0F172A] text-slate-100">
      {/* Top status bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
        <SpeakerToneBadge
          speakerName={speakerName}
          emotionTag={emotionTag}
          isLive={isListening}
          platformLabel={platformInfo.label}
        />

        <button
          type="button"
          onClick={() => setShowCaptions((v) => !v)}
          aria-pressed={showCaptions}
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
            showCaptions
              ? 'border-[#38BDF8] bg-[#0C4A6E] text-sky-100'
              : 'border-slate-700 bg-[#1E293B] text-slate-300 hover:bg-slate-700'
          }`}
        >
          <Captions className="h-4 w-4" />
          {showCaptions ? 'Captions On' : 'Captions Off'}
        </button>
      </header>

      {/* Simple meeting audio selector */}
      <div className="flex flex-col gap-2.5 border-b border-slate-800 bg-[#111827] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold text-slate-400">Where is your meeting?</span>
          <div role="radiogroup" aria-label="Meeting platform" className="flex flex-wrap gap-1.5">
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
                  title={isListening ? 'Stop listening before switching platforms' : p.label}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'border-[#38BDF8] bg-[#38BDF8] text-[#082F49]'
                      : 'border-slate-700 bg-[#1E293B] text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-slate-300">{platformInfo.captureHint}</p>
      </div>

      {/* Main 2-column stage: 3D ASL Signer + Readable Translation */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(360px,1.1fr)_1fr]">
        {/* Left: 3D Signer Viewport */}
        <div className="relative h-[24rem] border-b border-slate-800 sm:h-[28rem] lg:h-[32rem] lg:border-b-0 lg:border-r">
          {signerViewport}
        </div>

        {/* Right: Captions & Word-by-Word ASL Signs */}
        <div className="flex flex-col gap-5 p-5 sm:p-6">
          {!hasContent ? (
            <div className="my-auto rounded-xl border border-slate-700 bg-[#1E293B] p-5">
              <h2 className="text-base font-semibold text-white">How to start translating</h2>
              <ol className="mt-3 space-y-2 text-sm text-slate-300">
                <li>
                  <span className="font-semibold text-[#38BDF8]">1.</span> Choose where your meeting is above (Zoom, Teams, Meet, Slack, or In-Person Mic).
                </li>
                <li>
                  <span className="font-semibold text-[#38BDF8]">2.</span> Click the listening button in the top-right bar to capture meeting audio or your mic.
                </li>
                <li>
                  <span className="font-semibold text-[#38BDF8]">3.</span> Watch the 3D ASL hands sign each word while live captions appear here.
                </li>
              </ol>
              <p className="mt-4 border-t border-slate-700 pt-3 text-xs text-slate-400">
                Want a quick preview? Click any <span className="font-semibold text-slate-200">1-click demo</span> or type a sentence above.
              </p>
            </div>
          ) : (
            <>
              {showCaptions && (
                <div className="rounded-xl border border-slate-700 bg-[#1E293B] p-4">
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    What was said
                  </h3>
                  <p className="text-lg font-medium leading-relaxed text-white sm:text-xl">
                    {rawTranscript || <span className="text-slate-400">Listening…</span>}
                    {interimTranscript && <span className="text-slate-400"> {interimTranscript}</span>}
                  </p>
                </div>
              )}

              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    ASL Sign Order
                  </h3>
                  <span className="text-xs text-slate-400">
                    {hasFingerspelled
                      ? 'Dotted underline = spelled by letter'
                      : 'Highlighted word is signing now'}
                  </span>
                </div>

                {glossTokens.length === 0 ? (
                  <p className="rounded-xl border border-slate-800 bg-[#111827] px-4 py-3 text-sm text-slate-400">
                    Converting speech into ASL signs…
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
                          title={spelled ? 'Fingerspelled letter by letter' : 'Signed word'}
                          className={`rounded-lg border px-3 py-1.5 font-mono text-sm font-semibold sm:text-base ${
                            active
                              ? 'border-[#38BDF8] bg-[#38BDF8] text-[#082F49]'
                              : done
                                ? 'border-slate-800 bg-[#111827] text-slate-400'
                                : 'border-slate-700 bg-[#1E293B] text-slate-100'
                          } ${spelled ? 'underline decoration-dotted decoration-2 underline-offset-4' : ''}`}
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
