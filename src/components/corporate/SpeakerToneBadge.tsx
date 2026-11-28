/**
 * PERSON 3 — Clean speaker label and colorful flat tone pill.
 */
import { CircleHelp, MessageSquare, TriangleAlert } from 'lucide-react';
import type { EmotionTag } from '../../types/voiceOs';

interface SpeakerToneBadgeProps {
  speakerName: string;
  emotionTag: EmotionTag;
  isLive?: boolean;
  /** e.g. "Zoom" or "Mic". */
  platformLabel?: string;
}

const TONE_STYLES: Record<EmotionTag, { label: string; className: string; Icon: typeof MessageSquare }> = {
  CALM: {
    label: 'Calm',
    className: 'bg-[#A2E5DB] text-[#11423B] border-[#7FD4C7]',
    Icon: MessageSquare,
  },
  QUESTION: {
    label: 'Question',
    className: 'bg-[#C3B5FF] text-[#281E5D] border-[#AE9DF8]',
    Icon: CircleHelp,
  },
  URGENT: {
    label: 'Urgent',
    className: 'bg-[#FFB4A2] text-[#5C1A0E] border-[#F69881]',
    Icon: TriangleAlert,
  },
};

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter((part) => /^[A-Za-z]/.test(part))
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || '?'
  );
}

export default function SpeakerToneBadge({
  speakerName,
  emotionTag,
  isLive = false,
  platformLabel,
}: SpeakerToneBadgeProps) {
  const tone = TONE_STYLES[emotionTag];
  const ToneIcon = tone.Icon;

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFE589] text-xs font-extrabold text-[#4A3800]">
        {initials(speakerName)}
        {isLive && (
          <span
            aria-label="Live"
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#10B981] ring-2 ring-[var(--app-surface)]"
          />
        )}
      </div>

      <div className="flex flex-col leading-tight">
        <span className="text-sm font-bold text-[var(--app-ink)]">{speakerName}</span>
        <span className="text-[11px] font-medium text-[var(--app-muted)]">
          {isLive ? 'Live' : 'Ready'}
          {platformLabel ? ` · ${platformLabel}` : ''}
        </span>
      </div>

      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${tone.className}`}
      >
        <ToneIcon className="h-3 w-3" />
        {tone.label}
      </span>
    </div>
  );
}
