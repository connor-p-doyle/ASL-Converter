/**
 * PERSON 3 — "Extracted Action Items" sidebar card for the Corporate Edition.
 * Items arrive live from services/actionItemExtractor.ts via App state.
 */
import { useState } from 'react';
import { Check, ClipboardCheck, ClipboardList, Copy, Flame, Trash2, X } from 'lucide-react';
import type { ActionItem } from '../../types/voiceOs';

interface ActionItemsCardProps {
  items: ActionItem[];
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  className?: string;
}

function toPlainText(items: ActionItem[]): string {
  return items
    .map((a) => `- [${a.done ? 'x' : ' '}] ${a.text} (${a.owner}${a.due ? `, ${a.due}` : ''})${a.priority === 'urgent' ? ' [URGENT]' : ''}`)
    .join('\n');
}

export default function ActionItemsCard({ items, onToggle, onRemove, onClear, className = '' }: ActionItemsCardProps) {
  const [copied, setCopied] = useState(false);
  const openCount = items.filter((a) => !a.done).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toPlainText(items));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — ignore */
    }
  };

  return (
    <aside className={`flex flex-col gap-3 p-5 ${className}`}>
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-amber-300">
          <ClipboardList className="h-4 w-4" /> Extracted Action Items
          <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] text-amber-200">{openCount} open</span>
        </h3>
        {items.length > 0 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={copy}
              title="Copy as a checklist"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
            >
              {copied ? <ClipboardCheck className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClear}
              title="Clear all"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl bg-white/[0.03] px-4 py-6 text-center text-sm text-slate-500 ring-1 ring-white/5">
          Commitments like “Dana, can you send the summary by Friday?” show up here automatically.
        </p>
      ) : (
        <ul className="flex max-h-[26rem] flex-col gap-2 overflow-y-auto pr-1">
          {items.map((item) => (
            <li
              key={item.id}
              className={`group flex animate-pop-in items-start gap-3 rounded-xl px-3 py-2.5 ring-1 transition ${
                item.done
                  ? 'bg-white/[0.02] ring-white/5'
                  : item.priority === 'urgent'
                    ? 'bg-rose-500/10 ring-rose-400/30'
                    : 'bg-white/[0.05] ring-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => onToggle(item.id)}
                aria-pressed={item.done}
                aria-label={item.done ? 'Mark as not done' : 'Mark as done'}
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md ring-1 transition ${
                  item.done ? 'bg-emerald-500 text-white ring-emerald-400' : 'ring-slate-500 hover:ring-slate-300'
                }`}
              >
                {item.done && <Check className="h-3.5 w-3.5" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm leading-snug ${item.done ? 'text-slate-500 line-through' : 'text-slate-100'}`}>{item.text}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                  <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-indigo-200">@{item.owner}</span>
                  {item.due && <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-sky-200">{item.due}</span>}
                  {item.priority === 'urgent' && (
                    <span className="flex items-center gap-0.5 rounded-md bg-rose-500/20 px-1.5 py-0.5 text-rose-200">
                      <Flame className="h-3 w-3" /> Urgent
                    </span>
                  )}
                  <span className="text-slate-500">from {item.sourceSpeaker.replace(/\s*\(.*\)\s*$/, '')}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                aria-label="Remove action item"
                className="rounded p-0.5 text-slate-600 opacity-0 transition group-hover:opacity-100 hover:text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
