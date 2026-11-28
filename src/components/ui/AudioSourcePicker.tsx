/**
 * PERSON 1 — Mic vs. "Share Meeting Tab" toggle + start/stop + level meter.
 * Works for any browser meeting (Zoom, Teams, Meet, Slack Huddles) or a room mic.
 */
import { Mic, MonitorUp, Square, Radio } from 'lucide-react';
import type { AudioSource } from '../../types/voiceOs';

interface AudioSourcePickerProps {
  source: AudioSource;
  onSourceChange: (source: AudioSource) => void;
  isListening: boolean;
  onToggleListening: () => void;
  audioLevel?: number;
  error?: string | null;
  /** Education Edition hides the tab-capture option. */
  allowTabCapture?: boolean;
  /** e.g. "Share Teams Tab". */
  tabLabel?: string;
  /** e.g. "Boardroom Mic". */
  micLabel?: string;
  variant?: 'dark' | 'light';
}

export default function AudioSourcePicker({
  source,
  onSourceChange,
  isListening,
  onToggleListening,
  audioLevel = 0,
  error,
  allowTabCapture = true,
  tabLabel = 'Share Meeting Tab',
  micLabel = 'Microphone',
  variant = 'dark',
}: AudioSourcePickerProps) {
  const dark = variant === 'dark';
  const options: Array<{ value: AudioSource; label: string; Icon: typeof Mic }> = [
    { value: 'mic', label: micLabel, Icon: Mic },
    ...(allowTabCapture ? [{ value: 'meeting_tab' as const, label: tabLabel, Icon: MonitorUp }] : []),
  ];

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <div
          role="radiogroup"
          aria-label="Audio source"
          className={`flex rounded-xl p-1 ${dark ? 'bg-white/5 ring-1 ring-white/10' : 'bg-white ring-1 ring-black/5 shadow-sm'}`}
        >
          {options.map(({ value, label, Icon }) => {
            const active = source === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isListening}
                onClick={() => onSourceChange(value)}
                title={label}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed ${
                  active
                    ? dark
                      ? 'bg-indigo-500 text-white shadow'
                      : 'bg-violet-500 text-white shadow'
                    : dark
                      ? 'text-slate-300 hover:bg-white/10 disabled:opacity-50'
                      : 'text-slate-600 hover:bg-slate-100 disabled:opacity-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleListening}
          className={`relative flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            isListening
              ? 'bg-rose-500 text-white hover:bg-rose-600'
              : dark
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
          }`}
        >
          {isListening ? <Square className="h-4 w-4" /> : <Radio className="h-4 w-4" />}
          {isListening ? 'Stop' : 'Listen'}
          {isListening && (
            <span
              aria-hidden
              className="absolute inset-x-2 bottom-1 h-0.5 origin-left rounded bg-white/80 transition-transform"
              style={{ transform: `scaleX(${Math.max(0.05, audioLevel)})` }}
            />
          )}
        </button>
      </div>
      {error && (
        <p className={`max-w-sm text-right text-xs ${dark ? 'text-amber-300' : 'text-amber-700'}`}>{error}</p>
      )}
    </div>
  );
}
