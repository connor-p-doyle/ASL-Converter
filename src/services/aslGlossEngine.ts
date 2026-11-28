/**
 * PERSON 1 — English → ASL Gloss engine.
 *
 * `convertToGloss()` asks the Python service for structured gloss when enabled.
 * The local rule-based `mockGloss()` also works offline.
 */
import type { AppMode, EmotionTag, FacialCue, GlossResult } from '../types/voiceOs';

/** Model label used by App.tsx. Keep it in sync with the Python service. */
export const GLOSS_MODEL = 'claude-opus-5-5';

const track1ApiUrl = import.meta.env.VITE_TRACK1_API_URL?.trim().replace(/\/+$/, '') || '';
export const hasLlmKey = Boolean(track1ApiUrl) && import.meta.env.VITE_TRACK1_LLM_ENABLED === 'true';

export interface GlossEngineResult extends GlossResult {
  engine: 'llm' | 'mock';
}

/* ------------------------------------------------------------------ */
/* LLM path                                                            */
/* ------------------------------------------------------------------ */

const FACIAL_CUES: readonly FacialCue[] = ['neutral', 'eyebrows_up', 'eyebrows_furrowed'];
const EMOTION_TAGS: readonly EmotionTag[] = ['CALM', 'QUESTION', 'URGENT'];

function coerceGlossResult(value: unknown): GlossEngineResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  const { engine } = v;
  if (!Array.isArray(v.glossTokens) || (engine !== 'llm' && engine !== 'mock')) return null;
  const glossTokens = v.glossTokens
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
  const facialCue = FACIAL_CUES.includes(v.facialCue as FacialCue) ? (v.facialCue as FacialCue) : 'neutral';
  const emotionTag = EMOTION_TAGS.includes(v.emotionTag as EmotionTag) ? (v.emotionTag as EmotionTag) : 'CALM';
  const kidVisualPrompt = typeof v.kidVisualPrompt === 'string' ? v.kidVisualPrompt : '';
  return { glossTokens, facialCue, emotionTag, kidVisualPrompt, engine };
}

async function requestGloss(transcript: string, mode: AppMode): Promise<GlossEngineResult> {
  const response = await fetch(`${track1ApiUrl}/api/gloss`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, mode }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Gloss service returned HTTP ${response.status}`);
  const parsed = coerceGlossResult(await response.json());
  if (!parsed) throw new Error('Gloss service returned an unexpected response');
  return parsed;
}

/* ------------------------------------------------------------------ */
/* Local mock path — rule-based, instant, offline                      */
/* ------------------------------------------------------------------ */

const FILLERS = new Set([
  'um', 'umm', 'uh', 'uhh', 'er', 'ah', 'hmm', 'like', 'so', 'well', 'just', 'really', 'actually',
  'basically', 'literally', 'okay', 'ok', 'the', 'a', 'an', 'is', 'are', 'am', 'was', 'were', 'be',
  'been', 'being', 'to', 'of', 'that', 'very', 'gonna', 'kinda', 'sorta', 'oh', 'do', 'does', 'did',
  'and', 'everyone', 'everybody', 'guys', 'folks', 'in', 'on', 'at', 'for', 'with',
]);

const PHRASES: Array<[RegExp, string]> = [
  [/\bthank you\b/g, 'THANK-YOU'],
  [/\bnext week\b/g, 'NEXT-WEEK'],
  [/\blast week\b/g, 'LAST-WEEK'],
  [/\bthis morning\b/g, 'THIS-MORNING'],
  [/\bright now\b/g, 'NOW'],
  [/\byou know\b/g, ' '],
  [/\bi mean\b/g, ' '],
  [/\bkind of\b/g, ' '],
];

const TIME_TOKENS = new Set([
  'TODAY', 'TOMORROW', 'YESTERDAY', 'NOW', 'TONIGHT', 'LATER', 'SOON', 'MORNING', 'AFTERNOON',
  'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY',
  'NEXT-WEEK', 'LAST-WEEK', 'THIS-MORNING',
]);

const WH_TOKENS = new Set(['WHAT', 'WHERE', 'WHEN', 'WHO', 'WHY', 'HOW', 'WHICH']);

const WORD_MAP: Record<string, string> = {
  i: 'ME', me: 'ME', my: 'MY', mine: 'MY', you: 'YOU', your: 'YOUR', we: 'WE', us: 'WE', our: 'OUR',
  thanks: 'THANK-YOU', hi: 'HELLO', hey: 'HELLO', hello: 'HELLO',
  loves: 'LOVE', loved: 'LOVE', playing: 'PLAY', plays: 'PLAY', played: 'PLAY',
  eating: 'EAT', eats: 'EAT', ate: 'EAT', dogs: 'DOG', puppy: 'DOG', cats: 'CAT', kitty: 'CAT',
  birds: 'BIRD', mommy: 'MOM', mother: 'MOM', needs: 'NEED', helps: 'HELP', helping: 'HELP',
  finished: 'FINISH', done: 'FINISH', understood: 'UNDERSTAND', working: 'WORK', works: 'WORK',
  meetings: 'MEETING', not: 'NOT', "don't": 'NOT', "can't": 'CAN-NOT', "won't": 'WILL-NOT',
  wants: 'WANT', wanted: 'WANT', great: 'GOOD', nice: 'GOOD',
};

const URGENT_RE = /\b(urgent|asap|emergency|immediately|right now|hurry|critical|deadline|outage|broken|down)\b|!!/;
const QUESTION_START_RE = /^(what|where|when|who|why|how|which|do|does|did|can|could|will|would|is|are|should)\b/;

export function mockGloss(transcript: string, mode: AppMode): GlossResult {
  const trimmed = transcript.trim();
  const lower = trimmed.toLowerCase();
  const isQuestion = /\?\s*$/.test(trimmed) || QUESTION_START_RE.test(lower);
  const isUrgent = mode === 'corporate' && URGENT_RE.test(lower);

  let text = ` ${lower} `;
  for (const [re, token] of PHRASES) text = text.replace(re, ` ${token} `);

  const times: string[] = [];
  const wh: string[] = [];
  const rest: string[] = [];

  for (const raw of text.split(/\s+/)) {
    const word = raw.replace(/[^a-zA-Z0-9'-]/g, '').replace(/'s$/, '');
    if (!word) continue;
    const isPhraseToken = /[A-Z]/.test(word);
    if (!isPhraseToken && FILLERS.has(word)) continue;
    const token = isPhraseToken ? word : (WORD_MAP[word] ?? word.toUpperCase());
    if (TIME_TOKENS.has(token)) times.push(token);
    else if (WH_TOKENS.has(token)) wh.push(token);
    else rest.push(token);
  }

  const ordered = [...times, ...rest, ...wh].filter((t, i, arr) => t !== arr[i - 1]);

  const facialCue: FacialCue =
    wh.length > 0 || isUrgent ? 'eyebrows_furrowed' : isQuestion ? 'eyebrows_up' : 'neutral';
  const emotionTag: EmotionTag = isUrgent ? 'URGENT' : isQuestion ? 'QUESTION' : 'CALM';
  const kidVisualPrompt =
    mode === 'education'
      ? `A bright picture-book scene of ${rest.map((t) => t.toLowerCase()).join(', ') || 'a smiling friend'}`
      : rest.slice(0, 3).join(' ').toLowerCase();

  return { glossTokens: ordered, facialCue, emotionTag, kidVisualPrompt };
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

const cache = new Map<string, GlossEngineResult>();

export async function convertToGloss(transcript: string, mode: AppMode): Promise<GlossEngineResult> {
  const key = `${mode}::${transcript.trim().toLowerCase()}`;
  const hit = cache.get(key);
  if (hit) return hit;

  if (hasLlmKey) {
    try {
      const result = await requestGloss(transcript, mode);
      if (result.engine === 'llm') cache.set(key, result);
      return result;
    } catch (err) {
      console.warn('[aslGlossEngine] Gloss service failed, using mock engine.', err);
    }
  }

  const result: GlossEngineResult = { ...mockGloss(transcript, mode), engine: 'mock' };
  if (!hasLlmKey) cache.set(key, result);
  return result;
}
