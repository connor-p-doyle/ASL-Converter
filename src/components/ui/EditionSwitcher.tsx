/**
 * PERSON 5 — Header toggle between Corporate (Work) and Education (Learn) modes.
 */
import { Briefcase, GraduationCap } from 'lucide-react';
import type { AppMode } from '../../types/voiceOs';

interface EditionSwitcherProps {
  edition: AppMode;
  onChange: (edition: AppMode) => void;
}

const EDITIONS: Array<{ value: AppMode; label: string; title: string; Icon: typeof Briefcase }> = [
  { value: 'corporate', label: 'Work', title: 'Corporate Edition', Icon: Briefcase },
  { value: 'education', label: 'Learn', title: 'Education & Kids Edition', Icon: GraduationCap },
];

export default function EditionSwitcher({ edition, onChange }: EditionSwitcherProps) {
  return (
    <div
      role="tablist"
      aria-label="Edition"
      className="inline-grid h-9 grid-cols-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-1"
    >
      {EDITIONS.map(({ value, label, title, Icon }) => {
        const active = edition === value;
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(value)}
            title={title}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors ${
              active
                ? 'bg-[var(--app-accent)] text-[var(--app-on-accent)]'
                : 'text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-ink)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
