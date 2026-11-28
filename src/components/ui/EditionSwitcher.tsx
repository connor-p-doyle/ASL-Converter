/**
 * PERSON 5 — Header toggle between Corporate and Education modes.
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
      className="inline-grid grid-cols-2 rounded-xl border border-[#DED7F1] bg-white p-1"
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
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              active
                ? 'bg-[#5356AD] text-white'
                : 'text-[#55536A] hover:bg-[#F3F0FF] hover:text-[#27253C]'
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
