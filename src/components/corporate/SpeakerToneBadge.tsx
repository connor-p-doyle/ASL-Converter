/**
 * PERSON 3 — Speaker badge + colour-coded tone pill + meeting platform tag.
 */
import { CircleHelp, Leaf, TriangleAlert } from 'lucide-react';
import type { EmotionTag } from '../../types/voiceOs';

interface SpeakerToneBadgeProps {
  speakerName: string;
  emotionTag: EmotionTag;
  isLive?: boolean;
  /** e.g. "Microsoft Teams" or "Boardroom Mic". */
  platformLabel?: string;
}

const TONE_STYLES: Record<EmotionTag, { label: string; className: string; Icon: typeof Leaf }> = {
  CALM: { label: 'Calm', className: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30', Icon: Leaf },
  QUESTION: { label: 'Question', className: 'bg-sky-500/15 text-sky-300 ring-sky-400/30', Icon: CircleHelp },
  URGENT: { label: 'Urgent', className: 'bg-rose-500/20 text-rose-300 ring-rose-400/40 animate-pulse', Icon: TriangleAlert },
};

const AVATAR_COLORS = ['bg-indigo-500', 'bg-fuchsia-500', 'bg-amber-500', 'bg-teal-500', 'bg-sky-500', 'bg-rose-500'];

function colorFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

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

export default function SpeakerToneBadge({ speakerName, emotionTag, isLive = false, platformLabel }: SpeakerToneBadgeProps) {
  const tone = TONE_STYLES[emotionTag];
  const ToneIcon = tone.Icon;

  return (
    <div className="flex items-center gap-2.5">
      <div className="relative">
        <div className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white ${colorFor(speakerName)}`}>
          {initials(speakerName)}
        </div>
        {isLive && (
          <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-slate-900" />
        )}
      </div>
      <div className="flex flex-col leading-tight">
        <span className="text-sm font-semibold text-slate-100">{speakerName}</span>
        <span className="text-[11px] text-slate-400">
          {isLive ? 'Speaking now' : 'Last speaker'}
          {platformLabel && <> · via {platformLabel}</>}
        </span>
      </div>
      <span
        className={`ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ring-1 ${tone.className}`}
      >
        <ToneIcon className="h-3 w-3" />[{emotionTag}] {tone.label}
      </span>
    </div>
  );
}
