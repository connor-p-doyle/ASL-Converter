/**
 * Shared contract for every Voice OS module.
 *
 * OWNERSHIP: everyone reads this file; changes need a heads-up in team chat
 * because every person's code depends on it.
 */

/** The two product editions. */
export type AppMode = 'corporate' | 'education';
export type FacialCue = 'neutral' | 'eyebrows_up' | 'eyebrows_furrowed';
export type EmotionTag = 'CALM' | 'QUESTION' | 'URGENT';
/** 'meeting_tab' = a shared browser tab running Zoom / Teams / Meet / Slack. */
export type AudioSource = 'mic' | 'meeting_tab';

/** Corporate Edition: where the meeting audio comes from. */
export type MeetingPlatform = 'zoom' | 'teams' | 'meet' | 'slack' | 'boardroom';

/** Education & Kids Edition: who the lesson is for. */
export type LearnerLevel = 'kids' | 'classroom';

export interface ActionItem {
  id: string;
  /** Imperative task text, e.g. "Send the budget summary". */
  text: string;
  /** Person responsible, "Team", "You", or "Unassigned". */
  owner: string;
  /** Human-readable due phrase, e.g. "By Friday". */
  due: string | null;
  priority: 'normal' | 'urgent';
  /** Who said it. */
  sourceSpeaker: string;
  createdAt: number;
  done: boolean;
}

/** The single source of truth held in App.tsx. */
export interface VoiceOsState {
  mode: AppMode;
  rawTranscript: string;
  aslGlossTokens: string[];
  facialCue: FacialCue;
  emotionTag: EmotionTag;
  kidVisualPrompt: string;
  isListening: boolean;
  audioSource: AudioSource;
  meetingPlatform: MeetingPlatform;
  learnerLevel: LearnerLevel;
  actionItems: ActionItem[];
}

/** Output of the gloss engine (Person 1) — merged straight into VoiceOsState. */
export interface GlossResult {
  glossTokens: string[];
  facialCue: FacialCue;
  emotionTag: EmotionTag;
  kidVisualPrompt: string;
}

export const initialVoiceOsState: VoiceOsState = {
  mode: 'corporate',
  rawTranscript: '',
  aslGlossTokens: [],
  facialCue: 'neutral',
  emotionTag: 'CALM',
  kidVisualPrompt: '',
  isListening: false,
  audioSource: 'meeting_tab',
  meetingPlatform: 'zoom',
  learnerLevel: 'kids',
  actionItems: [],
};
