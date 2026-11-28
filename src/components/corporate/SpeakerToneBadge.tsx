/**
 * PERSON 3 — Clean speaker label and plain-language tone indicator.
 */
import { CircleHelp, MessageSquare, TriangleAlert } from 'lucide-react';
import type { EmotionTag } from '../../types/voiceOs';

interface SpeakerToneBadgeProps {
  speakerName: string;
  emotionTag: EmotionTag;
  isLive?: boolean;
  /** e.g. "Zoom" or "In-Person Mic". */
  platformLabel?: string;
}

const TONE_STYLES: Record<EmotionTag, { label: string; className: string; Icon: typeof MessageSquare }> = {
  CALM: {
    label: 'Calm',
    className: 'bg-[#1E293B] text-slate-200 border-slate-700',
    Icon: MessageSquare,
  },
  QUESTION: {
    label: 'Question',
    className: 'bg-[#0C4A6E] text-sky-100 border-sky-700',
    Icon: CircleHelp,
  },
  URGENT: {
    label: 'Urgent',
    className: 'bg-[#7F1D1D] text-red-100 border-red-700',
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
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-[#1E293B] text-xs font-bold text-slate-100">
        {initials(speakerName)}
        {isLive && (
          <span
            aria-label="Live"
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0F172A]"
          />
        )}
      </div>

      <div className="flex flex-col leading-tight">
        <span className="text-sm font-semibold text-white">{speakerName}</span>
        <span className="text-xs text-slate-400">
          {isLive ? 'Listening live' : 'Ready'}
          {platformLabel ? ` · ${platformLabel}` : ''}
        </span>
      </div>

      <span
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${tone.className}`}
      >
        <ToneIcon className="h-3.5 w-3.5" />
        {tone.label}
      </span>
    </div>
  );
}
