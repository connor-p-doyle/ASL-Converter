/**
 * PERSON 3 — Live action-item extraction for the Corporate Edition.
 *
 * Rule-based and instant, so it runs on every finalized phrase with no network.
 * It looks for commitment / request phrases ("Dana, can you…", "I'll…",
 * "we need to…"), then pulls out the owner, the task, and a due phrase.
 * Swap in an LLM call later if you need fuzzier extraction.
 */
import type { ActionItem, EmotionTag } from '../types/voiceOs';

/** The phrase that introduces the task; the task text starts right after it. */
const TRIGGER_RE =
  /\b(?:please|can you|could you|will you|would you|need to|needs to|have to|has to|must|should|is going to|are going to|am going to|going to|will|let's)\s+|'ll\s+|\b(?=follow up\b|make sure\b)/i;

const DUE_RE =
  /\s*\b(?:(?:by|before|until|on|no later than)\s+)?(?:end of (?:the )?(?:day|week|month|quarter)|eod|eow|asap|today|tonight|tomorrow|noon|next week|this week|this quarter|next quarter|(?:mon|tues|wednes|thurs|fri|satur|sun)day(?:'s (?:demo|meeting|call|standup))?)\b/i;

const URGENT_RE = /\b(asap|urgent|urgently|immediately|right now|critical)\b/i;

/** Call logistics that sound like requests but aren't tasks. */
const CHATTER_RE = /\b(hear me|see me|see my screen|on mute|unmute|mute yourself|turn on (?:your|the) camera|share (?:my|your) screen)\b/i;

const LEADING_FILLER_RE = /^(?:(?:probably|definitely|really|just|also|quickly|all|actually|maybe)\s+)+/i;

const NOT_NAMES = new Set([
  'Okay', 'Ok', 'So', 'Thanks', 'Thank', 'Everyone', 'Everybody', 'Well', 'Um', 'Uh', 'Hey', 'Hi', 'Hello',
  'Team', 'Folks', 'Guys', 'Also', 'And', 'Then', 'Yes', 'No', 'Right', 'Alright', 'Great', 'Quick', 'Final',
  'Today', 'Tomorrow', 'This', 'That', 'It', 'We', 'You', 'They', 'He', 'She', 'Please', 'Just', 'Now', 'Next',
]);

function normalize(text: string): string {
  return text.replace(/[’‘]/g, "'").replace(/[—–]/g, ', ').replace(/\s+/g, ' ').trim();
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function findOwner(clause: string, speaker: string): string {
  const named = clause.match(/^([A-Z][a-z]+),/) ?? clause.match(/\b([A-Z][a-z]+)\s+(?:will|'ll|needs to|should|must|has to|is going to|can)\b/);
  if (named && !NOT_NAMES.has(named[1])) return named[1];
  if (/\bI(?:'ll|'m going to| will| need to| have to| am going to| can| should)\b/.test(clause)) {
    return speaker.replace(/\s*\(.*\)\s*$/, '') || 'Speaker';
  }
  if (/\b(?:we|let's|let us|our team)\b/i.test(clause)) return 'Team';
  if (/\byou\b/i.test(clause)) return 'You';
  return 'Unassigned';
}

function extractFromClause(rawClause: string, speaker: string, emotionTag: EmotionTag): Omit<ActionItem, 'id' | 'createdAt'> | null {
  // Drop short lead-ins like "Quick huddle:" or "Okay, final decision:".
  const clause = rawClause.replace(/^[^:]{0,40}:\s*/, '').trim();
  if (!clause) return null;

  const isQuestion = clause.endsWith('?');
  const isRequest = /\b(?:can|could|will|would) you\b/i.test(clause);
  if (isQuestion && !isRequest) return null;
  if (CHATTER_RE.test(clause)) return null;

  const trigger = TRIGGER_RE.exec(clause);
  if (!trigger) return null;

  let task = clause.slice(trigger.index + trigger[0].length);
  let due: string | null = null;
  const dueMatch = DUE_RE.exec(task);
  if (dueMatch) {
    due = capitalize(dueMatch[0].trim());
    task = (task.slice(0, dueMatch.index) + task.slice(dueMatch.index + dueMatch[0].length));
  }
  task = task
    .replace(/^(?:to|please)\s+/i, '')
    .replace(LEADING_FILLER_RE, '')
    .replace(/[\s,.!?;:]+$/, '')
    .replace(/\s+,/g, ',')
    .trim();
  if (task.split(/\s+/).length < 2) return null;

  return {
    text: capitalize(task),
    owner: findOwner(clause, speaker),
    due,
    priority: emotionTag === 'URGENT' || URGENT_RE.test(clause) ? 'urgent' : 'normal',
    sourceSpeaker: speaker,
    done: false,
  };
}

let counter = 0;

/** Returns zero or more action items found in one finalized transcript. */
export function extractActionItems(transcript: string, speaker: string, emotionTag: EmotionTag): ActionItem[] {
  const text = normalize(transcript);
  const sentences = text.split(/(?<=[.!?])\s+/);
  const items: ActionItem[] = [];
  for (const sentence of sentences) {
    // "I'll share the notes and we need to finish the review" → two clauses.
    const clauses = sentence.split(/,?\s+and\s+(?=(?:I|[Ww]e|[Yy]ou|[Tt]hey|[A-Z][a-z]+)\b)|;\s*/);
    for (const clause of clauses) {
      const found = extractFromClause(clause, speaker, emotionTag);
      if (found) items.push({ ...found, id: `ai-${Date.now()}-${counter++}`, createdAt: Date.now() });
    }
  }
  return items;
}

/** Appends new items, skipping ones already on the list (same owner + text). */
export function mergeActionItems(existing: ActionItem[], incoming: ActionItem[]): ActionItem[] {
  const key = (a: ActionItem) => `${a.owner.toLowerCase()}::${a.text.toLowerCase()}`;
  const seen = new Set(existing.map(key));
  const fresh = incoming.filter((a) => !seen.has(key(a)));
  return fresh.length ? [...existing, ...fresh] : existing;
}
