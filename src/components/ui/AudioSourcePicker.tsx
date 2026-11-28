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
}

export default function AudioSourcePicker({
  source,
  onSourceChange,
  isListening,
  error,
  allowTabCapture = true,
}: AudioSourcePickerProps) {
  if (!allowTabCapture) return null;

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
        className="inline-flex h-9 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-1"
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
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                active
                  ? 'bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                  : 'text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          );
        })}
      </div>
      {error && <p className="text-xs font-medium text-[var(--app-live)]">{error}</p>}
    </div>
  );
}
