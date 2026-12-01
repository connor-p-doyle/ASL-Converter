/**
 * PERSON 1 — English → ASL Gloss engine.
 *
 * `convertToGloss()` asks the Python service for structured gloss when enabled.
 * The local rule-based `mockGloss()` also works offline.
 */

/** Model label used by App.jsx. Keep it in sync with the Python service. */
export const GLOSS_MODEL = 'claude-opus-5-5';

const configuredApiBase = import.meta.env.VITE_TRACK1_API_URL?.trim() || '';
const track1ApiUrl = configuredApiBase.replace(/\/+$/, '');
export const hasLlmKey = Boolean(configuredApiBase) && import.meta.env.VITE_TRACK1_LLM_ENABLED === 'true';

/* ------------------------------------------------------------------ */
/* LLM path                                                            */
/* ------------------------------------------------------------------ */

const FACIAL_CUES = ['neutral', 'eyebrows_up', 'eyebrows_furrowed'];
const EMOTION_TAGS = ['CALM', 'QUESTION', 'URGENT'];

function coerceGlossResult(value) {
  if (typeof value !== 'object' || value === null) return null;
  const v = value;
  const { engine } = v;
  if (!Array.isArray(v.glossTokens) || (engine !== 'llm' && engine !== 'mock')) return null;
  const glossTokens = v.glossTokens
    .filter((t) => typeof t === 'string')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
  const facialCue = FACIAL_CUES.includes(v.facialCue) ? (v.facialCue) : 'neutral';
  const emotionTag = EMOTION_TAGS.includes(v.emotionTag) ? (v.emotionTag) : 'CALM';
  const kidVisualPrompt = typeof v.kidVisualPrompt === 'string' ? v.kidVisualPrompt : '';
  return { glossTokens, facialCue, emotionTag, kidVisualPrompt, engine };
}

async function requestGloss(transcript, mode, signal) {
  const timeout = AbortSignal.timeout(20_000);
  const response = await fetch(`${track1ApiUrl}/api/gloss`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, mode }),
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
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

const PHRASES = [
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

const WORD_MAP = {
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

export function mockGloss(transcript, mode) {
  const trimmed = transcript.trim();
  const lower = trimmed.toLowerCase();
  const isQuestion = /\?\s*$/.test(trimmed) || QUESTION_START_RE.test(lower);
  const isUrgent = mode === 'corporate' && URGENT_RE.test(lower);

  let text = ` ${lower} `;
  for (const [re, token] of PHRASES) text = text.replace(re, ` ${token} `);

  const times = [];
  const wh = [];
  const rest = [];

  for (const raw of text.split(/\s+/)) {
    const word = raw.replace(/[^a-zA-Z0-9'-]/g, '').replace(/'s$/, '');
    if (!word) continue;
    const isPhraseToken = /[A-Z]/.test(word);
    if (!isPhraseToken && FILLERS.has(word)) continue;
    const mapped = Object.hasOwn(WORD_MAP, word) ? WORD_MAP[word] : undefined;
    const token = isPhraseToken ? word : (mapped ?? word.toUpperCase());
    if (TIME_TOKENS.has(token)) times.push(token);
    else if (WH_TOKENS.has(token)) wh.push(token);
    else rest.push(token);
  }

  const ordered = [...times, ...rest, ...wh].filter((t, i, arr) => t !== arr[i - 1]);

  const facialCue =
    wh.length > 0 || isUrgent ? 'eyebrows_furrowed' : isQuestion ? 'eyebrows_up' : 'neutral';
  const emotionTag = isUrgent ? 'URGENT' : isQuestion ? 'QUESTION' : 'CALM';
  const kidVisualPrompt =
    mode === 'education'
      ? `A bright picture-book scene of ${rest.map((t) => t.toLowerCase()).join(', ') || 'a smiling friend'}`
      : rest.slice(0, 3).join(' ').toLowerCase();

  return { glossTokens: ordered, facialCue, emotionTag, kidVisualPrompt };
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

const MAX_CACHED_GLOSSES = 32;
const MAX_CACHED_TRANSCRIPT_LENGTH = 4096;
let sessionCache = new Map();

export function clearGlossCache() {
  sessionCache.clear();
  sessionCache = new Map();
}

function rememberGloss(cache, key, result) {
  if (cache !== sessionCache || key === null) return;
  cache.delete(key);
  if (cache.size >= MAX_CACHED_GLOSSES) cache.delete(cache.keys().next().value);
  cache.set(key, result);
}

export async function convertToGloss(transcript, mode, signal) {
  signal?.throwIfAborted();
  const cache = sessionCache;
  const key = transcript.length <= MAX_CACHED_TRANSCRIPT_LENGTH
    ? mode + '::' + transcript.trim().toLowerCase()
    : null;
  const cached = cache.get(key);
  if (cached) {
    rememberGloss(cache, key, cached);
    return cached;
  }

  if (hasLlmKey) {
    try {
      const result = await requestGloss(transcript, mode, signal);
      signal?.throwIfAborted();
      if (result.engine === 'llm') rememberGloss(cache, key, result);
      return result;
    } catch {
      signal?.throwIfAborted();
      console.warn('[aslGlossEngine] Gloss service failed, using mock engine.');
    }
  }

  const result = { ...mockGloss(transcript, mode), engine: 'mock' };
  if (!hasLlmKey) rememberGloss(cache, key, result);
  return result;
}
