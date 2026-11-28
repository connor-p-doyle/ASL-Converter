/**
 * PERSON 3 — Corporate Edition workspace.
 *
 * Works with any meeting platform: Zoom, Microsoft Teams, Google Meet,
 * Slack Huddles (shared browser tab), or a live boardroom microphone.
 *
 * Layout: signer viewport (slot) | speaker + ASL gloss track + captions | action items.
 * The avatar and fingerspell card are passed in as slots so this file never
 * needs to import Person 2's components.
 */
import { useState, type ReactNode } from 'react';
import { Captions, Headphones, Maximize2, Minimize2, Monitor, Presentation, Users, Video } from 'lucide-react';
import type { ActionItem, EmotionTag, FacialCue, MeetingPlatform } from '../../types/voiceOs';
import { MEETING_PLATFORMS, getPlatform } from '../../data/meetingPlatforms';
import SpeakerToneBadge from './SpeakerToneBadge';
import ActionItemsCard from './ActionItemsCard';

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
  boardroom: Presentation,
};

const FACIAL_CUE_LABEL: Record<FacialCue, string> = {
  neutral: 'Neutral face',
  eyebrows_up: 'Brows raised · yes/no question',
  eyebrows_furrowed: 'Brows furrowed · WH-question / intensity',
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
  facialCue,
  isListening,
  signerViewport,
  fingerspellSlot,
  engineLabel,
  actionItems,
  onToggleActionItem,
  onRemoveActionItem,
  onClearActionItems,
}: CorporateWorkspaceProps) {
  const [showCaptions, setShowCaptions] = useState(true);
  const [compact, setCompact] = useState(false);
  const platformInfo = getPlatform(platform);

  return (
    <section className="overflow-hidden rounded-3xl bg-slate-950/90 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl">
      {/* Title bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-5 py-3">
        <SpeakerToneBadge
          speakerName={speakerName}
          emotionTag={emotionTag}
          isLive={isListening}
          platformLabel={platformInfo.label}
        />
        <div className="flex items-center gap-1.5">
          {engineLabel && (
            <span className="mr-2 hidden rounded-md bg-white/5 px-2 py-1 font-mono text-[10px] text-slate-400 md:inline">
              {engineLabel}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            aria-pressed={showCaptions}
            title="Toggle English captions"
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              showCaptions ? 'bg-indigo-500/20 text-indigo-200' : 'text-slate-400 hover:bg-white/5'
            }`}
          >
            <Captions className="h-4 w-4" />
            <span className="hidden sm:inline">English CC</span>
          </button>
          <button
            type="button"
            onClick={() => setCompact((v) => !v)}
            title={compact ? 'Show action items' : 'Hide action items'}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
          >
            {compact ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Platform picker */}
      <div className="flex flex-col gap-2 border-b border-white/5 px-5 py-3 md:flex-row md:items-center md:justify-between">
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
                title={p.label}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  active ? 'bg-white text-slate-900' : 'bg-white/5 text-slate-300 ring-1 ring-white/10 hover:bg-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {p.label}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-500 md:max-w-sm md:text-right">{platformInfo.captureHint}</p>
      </div>

      <div
        className={`grid grid-cols-1 ${
          compact
            ? 'lg:grid-cols-[minmax(300px,400px)_1fr]'
            : 'lg:grid-cols-[minmax(300px,400px)_1fr] xl:grid-cols-[minmax(300px,380px)_1fr_330px]'
        }`}
      >
        {/* Signer viewport */}
        <div className="relative h-72 lg:h-auto lg:min-h-[24rem]">
          {signerViewport}
          <span className="absolute left-3 top-3 rounded-md bg-black/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-300">
            ASL Signer
          </span>
        </div>

        {/* Gloss + captions */}
        <div className="flex flex-col gap-4 p-5">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-widest text-indigo-300">ASL Gloss Track</h3>
              <span className="text-[11px] text-slate-500">{FACIAL_CUE_LABEL[facialCue]}</span>
            </div>
            {glossTokens.length === 0 ? (
              <p className="text-sm text-slate-500">
                Waiting for speech from {platformInfo.label}… press Listen or pick a demo sentence.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {glossTokens.map((token, i) => {
                  const active = i === activeTokenIndex;
                  const spelled = fingerspelledTokens?.has(token) ?? false;
                  return (
                    <span
                      key={`${token}-${i}`}
                      className={`rounded-lg px-3 py-1.5 font-mono text-base font-bold tracking-wide transition-all ${
                        active
                          ? 'scale-105 bg-indigo-500 text-white shadow-lg shadow-indigo-500/30'
                          : i < activeTokenIndex
                            ? 'bg-white/5 text-slate-400'
                            : 'bg-white/10 text-slate-200'
                      } ${spelled ? 'underline decoration-dotted decoration-2 underline-offset-4' : ''}`}
                      title={spelled ? 'Fingerspelled' : 'Signed'}
                    >
                      {token}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {fingerspellSlot}

          {showCaptions && (
            <div className="mt-auto rounded-xl bg-black/40 px-4 py-3 ring-1 ring-white/5">
              <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-slate-500">English captions</h3>
              <p className="text-lg leading-snug text-slate-100">
                {rawTranscript || <span className="text-slate-600">—</span>}
                {interimTranscript && <span className="text-slate-500"> {interimTranscript}</span>}
              </p>
            </div>
          )}
        </div>

        {/* Action items sidebar */}
        {!compact && (
          <ActionItemsCard
            items={actionItems}
            onToggle={onToggleActionItem}
            onRemove={onRemoveActionItem}
            onClear={onClearActionItems}
            className="border-t border-white/5 lg:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0"
          />
        )}
      </div>
    </section>
  );
}
