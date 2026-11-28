/**
 * PERSON 1 — Two-mode audio picker: Online Meeting (tab capture) or Mic.
 * The Listen/Stop button is rendered separately in the workspace hero area;
 * this component only handles the source toggle + error display.
 */
import { Mic, MonitorUp } from 'lucide-react';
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
  tabLabel?: string;
  micLabel?: string;
  variant?: 'dark' | 'light';
}

export default function AudioSourcePicker({
  source,
  onSourceChange,
  isListening,
  error,
  allowTabCapture = true,
  variant = 'light',
}: AudioSourcePickerProps) {
  if (!allowTabCapture) return null;

  const dark = variant === 'dark';
  const options: Array<{ value: AudioSource; label: string; hint: string; Icon: typeof Mic }> = [
    {
      value: 'meeting_tab',
      label: 'Online Meeting',
      hint: 'Zoom, Teams, Meet, Slack — share the browser tab with audio on',
      Icon: MonitorUp,
    },
    {
      value: 'mic',
      label: 'Microphone',
      hint: 'In-person or boardroom — uses your laptop or room mic directly',
      Icon: Mic,
    },
  ];

  return (
    <div className="flex flex-col gap-1">
      <div
        role="radiogroup"
        aria-label="Audio source"
        className={`inline-flex rounded-xl border p-1 ${
          dark ? 'border-slate-700 bg-slate-900' : 'border-[#DED7F1] bg-white'
        }`}
      >
        {options.map(({ value, label, hint, Icon }) => {
          const active = source === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={isListening}
              onClick={() => onSourceChange(value)}
              title={hint}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                active
                  ? 'bg-[#5356AD] text-white'
                  : dark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-[#55536A] hover:bg-[#F3F0FF] hover:text-[#27253C]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>
      {error && (
        <p className={`text-xs font-medium ${dark ? 'text-amber-300' : 'text-rose-700'}`}>{error}</p>
      )}
    </div>
  );
}
