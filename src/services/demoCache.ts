/**
 * PERSON 5 — Pre-cached demo sentences for an instant, network-free live demo.
 *
 * Each entry is already in true ASL gloss order (Time → Topic → Comment, WH at
 * the end), with the non-manual facial cue that grammar requires. Proper names
 * (MARCUS, DANA…) aren't in the sign library, so the avatar fingerspells them,
 * just like a real interpreter would.
 */
import type { AppMode, GlossResult, LearnerLevel, MeetingPlatform } from '../types/voiceOs';

export interface DemoSentence {
  id: string;
  mode: AppMode;
  speaker: string;
  /** Short button label. */
  label: string;
  transcript: string;
  result: GlossResult;
  /** Corporate demos switch the workspace to this platform. */
  platform?: MeetingPlatform;
  /** Education demos switch the stage to this learner level. */
  level?: LearnerLevel;
}

export const DEMO_SENTENCES: DemoSentence[] = [
  /* ---------------- Corporate Edition ---------------- */
  {
    id: 'corp-zoom-urgent',
    mode: 'corporate',
    platform: 'zoom',
    speaker: 'Priya Natarajan (Host)',
    label: '🚨 Zoom · Server down',
    transcript: 'Um, everyone, this is urgent — the server is down right now. Marcus, please restart the server ASAP!',
    result: {
      glossTokens: ['NOW', 'SERVER', 'DOWN', 'URGENT', 'MARCUS', 'SERVER', 'RESTART', 'NOW'],
      facialCue: 'eyebrows_furrowed',
      emotionTag: 'URGENT',
      kidVisualPrompt: 'server outage alert',
    },
  },
  {
    id: 'corp-teams-question',
    mode: 'corporate',
    platform: 'teams',
    speaker: 'Marcus Lee',
    label: '❓ Teams · Budget plan',
    transcript: 'So, do you understand the new budget plan for next week? Dana, can you send the budget summary by Friday?',
    result: {
      glossTokens: ['NEXT-WEEK', 'BUDGET', 'PLAN', 'NEW', 'YOU', 'UNDERSTAND', 'DANA', 'FRIDAY', 'SUMMARY', 'SEND', 'CAN'],
      facialCue: 'eyebrows_up',
      emotionTag: 'QUESTION',
      kidVisualPrompt: 'budget plan review',
    },
  },
  {
    id: 'corp-meet-wrapup',
    mode: 'corporate',
    platform: 'meet',
    speaker: 'Dana Ortiz',
    label: '🙏 Meet · Wrap-up',
    transcript: "Thanks everyone, today's meeting was really good. I'll share the notes tomorrow and we need to finish the design review next week.",
    result: {
      glossTokens: ['TODAY', 'MEETING', 'GOOD', 'THANK-YOU', 'TOMORROW', 'NOTES', 'ME', 'SHARE', 'NEXT-WEEK', 'DESIGN', 'REVIEW', 'FINISH', 'NEED'],
      facialCue: 'neutral',
      emotionTag: 'CALM',
      kidVisualPrompt: 'team meeting wrap-up',
    },
  },
  {
    id: 'corp-slack-deck',
    mode: 'corporate',
    platform: 'slack',
    speaker: 'Jordan Kim',
    label: '🎧 Slack · Client deck',
    transcript: "Quick huddle: Priya will update the client deck before Thursday's demo.",
    result: {
      glossTokens: ['THURSDAY', 'DEMO', 'BEFORE', 'CLIENT', 'DECK', 'PRIYA', 'UPDATE', 'WILL'],
      facialCue: 'neutral',
      emotionTag: 'CALM',
      kidVisualPrompt: 'client deck update',
    },
  },
  {
    id: 'corp-boardroom-decision',
    mode: 'corporate',
    platform: 'boardroom',
    speaker: 'Elena Brooks (CFO)',
    label: '🏛️ Boardroom · Cost cuts',
    transcript: 'Okay, final decision: we must cut travel costs by ten percent this quarter. Sam, please draft the plan by end of day.',
    result: {
      glossTokens: ['THIS-QUARTER', 'TRAVEL', 'COST', 'CUT', 'TEN-PERCENT', 'MUST', 'SAM', 'PLAN', 'DRAFT', 'TODAY', 'FINISH'],
      facialCue: 'neutral',
      emotionTag: 'CALM',
      kidVisualPrompt: 'board decision on travel costs',
    },
  },

  /* ---------------- Education & Kids Edition ---------------- */
  {
    id: 'edu-kids-dog',
    mode: 'education',
    level: 'kids',
    speaker: 'Kid',
    label: '🐶 My dog plays',
    transcript: 'My dog loves to play outside!',
    result: {
      glossTokens: ['MY', 'DOG', 'LOVE', 'PLAY', 'OUTSIDE'],
      facialCue: 'neutral',
      emotionTag: 'CALM',
      kidVisualPrompt: 'A happy puppy playing ball in a sunny green park',
    },
  },
  {
    id: 'edu-kids-cat',
    mode: 'education',
    level: 'kids',
    speaker: 'Kid',
    label: '🐱 Where is the cat?',
    transcript: 'Where is the cat?',
    result: {
      glossTokens: ['CAT', 'WHERE'],
      facialCue: 'eyebrows_furrowed',
      emotionTag: 'QUESTION',
      kidVisualPrompt: 'A curious kitten peeking out from behind a cozy couch',
    },
  },
  {
    id: 'edu-class-plants',
    mode: 'education',
    level: 'classroom',
    speaker: 'Ms. Rivera (Teacher)',
    label: '🌱 Lesson · How plants grow',
    transcript: 'Today we will learn that plants need water and sun to grow.',
    result: {
      glossTokens: ['TODAY', 'LEARN', 'PLANT', 'GROW', 'NEED', 'WATER', 'SUN'],
      facialCue: 'neutral',
      emotionTag: 'CALM',
      kidVisualPrompt: 'A sprouting seedling in a pot, with a watering can and a smiling sun',
    },
  },
  {
    id: 'edu-class-sky',
    mode: 'education',
    level: 'classroom',
    speaker: 'Ms. Rivera (Teacher)',
    label: '🌤️ Lesson · Why is the sky blue?',
    transcript: 'Who can tell me why the sky is blue?',
    result: {
      glossTokens: ['SKY', 'BLUE', 'WHY', 'WHO', 'KNOW'],
      facialCue: 'eyebrows_furrowed',
      emotionTag: 'QUESTION',
      kidVisualPrompt: 'A bright blue sky with sunbeams scattering into rainbow colors',
    },
  },
];

export function getDemoSentences(mode: AppMode): DemoSentence[] {
  return DEMO_SENTENCES.filter((d) => d.mode === mode);
}

/** Exact-match lookup so a spoken demo line skips the LLM entirely. */
export function findCachedResult(transcript: string, mode: AppMode): GlossResult | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
  const target = norm(transcript);
  return DEMO_SENTENCES.find((d) => d.mode === mode && norm(d.transcript) === target)?.result;
}
