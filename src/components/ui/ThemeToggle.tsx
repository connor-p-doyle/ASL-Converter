/**
 * Global light / dark mode toggle (Work and Learn).
 * The label names the mode you switch TO: "Dark mode" while light, "Light mode" while dark.
 */
import { Moon, Sun } from 'lucide-react';

interface ThemeToggleProps {
  darkMode: boolean;
  onToggle: () => void;
}

export default function ThemeToggle({ darkMode, onToggle }: ThemeToggleProps) {
  const label = darkMode ? 'Light mode' : 'Dark mode';
  const Icon = darkMode ? Sun : Moon;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={darkMode}
      aria-label={`Switch to ${label.toLowerCase()}`}
      onClick={onToggle}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-bold text-[var(--app-ink)] transition-colors hover:border-[var(--app-border-strong)] hover:bg-[var(--app-surface-2)]"
    >
      <Icon aria-hidden="true" className="h-4 w-4 text-[var(--app-accent-hover)]" />
      <span>{label}</span>
    </button>
  );
}
