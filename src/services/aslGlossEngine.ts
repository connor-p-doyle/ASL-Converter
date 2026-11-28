/**
 * PERSON 1 — English → ASL Gloss engine.
 *
 * `convertToGloss()` is the only function App.tsx calls. With VITE_LLM_API_KEY
 * set it asks Claude for structured JSON; otherwise (or on any API error) it uses
 * the local rule-based `mockGloss()` so the demo never breaks.
 *
 * ⚠️ Hackathon shortcut: VITE_* env vars are bundled into the browser build, so
 * the key is visible to anyone who opens DevTools. Use a throwaway key, or move
 * this call behind a tiny server route before shipping for real.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { AppMode, EmotionTag, FacialCue, GlossResult } from '../types/voiceOs';

/** Swap to 'claude-haiku-5-5' if you need lower latency for live captions. */
export const GLOSS_MODEL = 'claude-opus-5-5';

const apiKey = import.meta.env.VITE_LLM_API_KEY;
export const hasLlmKey = Boolean(apiKey);

let client: Anthropic | null = null;
function getClient(): Anthropic | null {
  if (!apiKey) return null;
  client ??= new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  return client;
}

export interface GlossEngineResult extends GlossResult {
  engine: 'llm' | 'mock';
}

/* ------------------------------------------------------------------ */
/* LLM path                                                            */
/* ------------------------------------------------------------------ */

const SYSTEM_PROMPT = `You convert spoken English into ASL gloss for a live signing avatar used by Deaf and hard-of-hearing people.

Rules:
- Output ASL grammar, not English word order: Time first, then Topic, then Comment (e.g. "Tomorrow we need to finish the project" → TOMORROW PROJECT FINISH NEED).
- Drop filler words, articles (a, an, the), and "be" verbs (is, are, am, was, were).
- WH-question words (WHAT, WHERE, WHO, WHY, HOW, WHEN) go at the end.
- Gloss tokens are UPPERCASE. Join multi-word concepts with hyphens (THANK-YOU, NEXT-WEEK). Use base forms (LOVE, not LOVES).
- Pronouns: I/me → ME, my → MY, you → YOU.
- facialCue: "eyebrows_up" for yes/no questions, "eyebrows_furrowed" for WH-questions or urgency, otherwise "neutral".
- emotionTag: "QUESTION" for any question, "URGENT" for emergencies, deadlines or strong alarm, otherwise "CALM".
- kidVisualPrompt: one short, cheerful picture-book scene description of the sentence (used to illustrate it for children and classroom lessons). In corporate mode keep it to a few neutral words.`;

const GLOSS_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    glossTokens: { type: 'array', items: { type: 'string' } },
    facialCue: { type: 'string', enum: ['neutral', 'eyebrows_up', 'eyebrows_furrowed'] },
    emotionTag: { type: 'string', enum: ['CALM', 'QUESTION', 'URGENT'] },
    kidVisualPrompt: { type: 'string' },
  },
  required: ['glossTokens', 'facialCue', 'emotionTag', 'kidVisualPrompt'],
  additionalProperties: false,
};

const FACIAL_CUES: readonly FacialCue[] = ['neutral', 'eyebrows_up', 'eyebrows_furrowed'];
const EMOTION_TAGS: readonly EmotionTag[] = ['CALM', 'QUESTION', 'URGENT'];

function coerceGlossResult(value: unknown): GlossResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.glossTokens)) return null;
  const glossTokens = v.glossTokens
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
  const facialCue = FACIAL_CUES.includes(v.facialCue as FacialCue) ? (v.facialCue as FacialCue) : 'neutral';
  const emotionTag = EMOTION_TAGS.includes(v.emotionTag as EmotionTag) ? (v.emotionTag as EmotionTag) : 'CALM';
  const kidVisualPrompt = typeof v.kidVisualPrompt === 'string' ? v.kidVisualPrompt : '';
  return { glossTokens, facialCue, emotionTag, kidVisualPrompt };
}

async function llmGloss(llm: Anthropic, transcript: string, mode: AppMode): Promise<GlossResult> {
  const response = await llm.beta.messages.create({
    model: GLOSS_MODEL,
    max_tokens: 4000,
    // Server-side fallback: if a safety classifier declines, the API retries on
    // a fallback model inside the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    // Low effort keeps latency down; this is a short, well-specified task.
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: GLOSS_SCHEMA },
    },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: `Mode: ${mode}\nTranscript: ${transcript}` }],
  });

  if (response.stop_reason === 'refusal') throw new Error('Model declined this transcript');

  let text = '';
  for (const block of response.content) {
    if (block.type === 'text') text += block.text;
  }
  const parsed = coerceGlossResult(JSON.parse(text));
  if (!parsed) throw new Error('LLM returned an unexpected JSON shape');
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

  const llm = getClient();
  let result: GlossEngineResult;

  if (llm) {
    try {
      result = { ...(await llmGloss(llm, transcript, mode)), engine: 'llm' };
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) {
        console.warn('[aslGlossEngine] Invalid VITE_LLM_API_KEY, using mock engine.');
      } else if (err instanceof Anthropic.RateLimitError) {
        console.warn('[aslGlossEngine] Rate limited, using mock engine for this phrase.');
      } else if (err instanceof Anthropic.APIError) {
        console.warn(`[aslGlossEngine] API error ${err.status}, using mock engine.`, err.message);
      } else {
        console.warn('[aslGlossEngine] LLM failed, using mock engine.', err);
      }
      result = { ...mockGloss(transcript, mode), engine: 'mock' };
    }
  } else {
    result = { ...mockGloss(transcript, mode), engine: 'mock' };
  }

  cache.set(key, result);
  return result;
}
