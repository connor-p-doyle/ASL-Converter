/**
 * PERSON 5 — Header toggle between Corporate Edition and Education & Kids Edition.
 */
import { Briefcase, GraduationCap } from 'lucide-react';
import type { AppMode } from '../../types/voiceOs';

interface EditionSwitcherProps {
  edition: AppMode;
  onChange: (edition: AppMode) => void;
}

const EDITIONS: Array<{ value: AppMode; label: string; shortLabel: string; Icon: typeof Briefcase }> = [
  { value: 'corporate', label: 'Corporate Edition', shortLabel: 'Corporate', Icon: Briefcase },
  { value: 'education', label: 'Education & Kids Edition', shortLabel: 'Education & Kids', Icon: GraduationCap },
];

export default function EditionSwitcher({ edition, onChange }: EditionSwitcherProps) {
  const education = edition === 'education';
  return (
    <div
      role="tablist"
      aria-label="Edition"
      className={`relative grid grid-cols-2 rounded-2xl p-1 transition-colors ${
        education ? 'bg-white shadow-sm ring-1 ring-black/5' : 'bg-white/5 ring-1 ring-white/10'
      }`}
    >
      {/* Sliding pill */}
      <span
        aria-hidden
        className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-xl shadow transition-all duration-300 ease-out ${
          education ? 'translate-x-full bg-gradient-to-r from-violet-500 to-fuchsia-500' : 'translate-x-0 bg-indigo-500'
        }`}
      />
      {EDITIONS.map(({ value, label, shortLabel, Icon }) => {
        const active = edition === value;
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(value)}
            title={label}
            className={`relative z-10 flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              active ? 'text-white' : education ? 'text-slate-500 hover:text-slate-800' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap sm:hidden">{shortLabel}</span>
            <span className="hidden whitespace-nowrap sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
