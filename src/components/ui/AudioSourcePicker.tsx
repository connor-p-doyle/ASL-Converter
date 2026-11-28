/**
 * PERSON 1 — Compact icon-first Mic vs. Meeting Tab toggle + Listen/Stop button.
 */
import { Mic, MonitorUp, Radio, Square } from 'lucide-react';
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
  variant = 'light',
}: AudioSourcePickerProps) {
  const dark = variant === 'dark';
  const options: Array<{ value: AudioSource; shortLabel: string; title: string; Icon: typeof Mic }> = [
    { value: 'mic', shortLabel: 'Mic', title: micLabel, Icon: Mic },
    ...(allowTabCapture ? [{ value: 'meeting_tab' as const, shortLabel: 'Tab', title: tabLabel, Icon: MonitorUp }] : []),
  ];

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {options.length > 1 && (
          <div
            role="radiogroup"
            aria-label="Audio source"
            className={`inline-flex rounded-xl border p-1 ${
              dark ? 'border-slate-700 bg-slate-900' : 'border-[#DED7F1] bg-white'
            }`}
          >
            {options.map(({ value, shortLabel, title, Icon }) => {
              const active = source === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isListening}
                  onClick={() => onSourceChange(value)}
                  title={title}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'bg-[#5356AD] text-white'
                      : dark
                        ? 'text-slate-300 hover:bg-slate-800'
                        : 'text-[#55536A] hover:bg-[#F3F0FF] hover:text-[#27253C]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleListening}
          title={isListening ? 'Stop listening' : source === 'meeting_tab' ? tabLabel : micLabel}
          className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
            isListening
              ? 'bg-[#E11D48] text-white hover:bg-[#BE123C]'
              : 'bg-[#0D9488] text-white hover:bg-[#0F766E]'
          }`}
        >
          {isListening ? <Square className="h-3.5 w-3.5" /> : <Radio className="h-3.5 w-3.5" />}
          <span>{isListening ? 'Stop' : 'Listen'}</span>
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
        <p className={`max-w-sm text-right text-xs font-medium ${dark ? 'text-amber-300' : 'text-rose-700'}`}>{error}</p>
      )}
    </div>
  );
}
