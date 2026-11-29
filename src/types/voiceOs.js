/**
 * Initial state shared by the Voice OS editions.
 *
 * OWNERSHIP: everyone reads this file; changes need a heads-up in team chat
 * because every person's code depends on it.
 */

export const initialVoiceOsState = {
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
