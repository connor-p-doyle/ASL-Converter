/**
 * PERSON 3 — Meeting platforms supported by the Corporate Edition.
 *
 * Browser meetings are captured with tab sharing (getDisplayMedia + "Share tab
 * audio"); an in-person meeting uses the room / laptop microphone.
 */
import type { AudioSource, MeetingPlatform } from '../types/voiceOs';

export interface MeetingPlatformInfo {
  id: MeetingPlatform;
  label: string;
  shortLabel: string;
  defaultSource: AudioSource;
  /** Plain-language setup step shown in the workspace. */
  captureHint: string;
}

export const MEETING_PLATFORMS: MeetingPlatformInfo[] = [
  {
    id: 'zoom',
    label: 'Zoom',
    shortLabel: 'Zoom',
    defaultSource: 'meeting_tab',
    captureHint: 'Open your Zoom call in Chrome, click "Share Zoom Tab" above, and turn on "Share tab audio".',
  },
  {
    id: 'teams',
    label: 'Microsoft Teams',
    shortLabel: 'Teams',
    defaultSource: 'meeting_tab',
    captureHint: 'Open your Teams call in Chrome or Edge, click "Share Teams Tab" above, and turn on "Share tab audio".',
  },
  {
    id: 'meet',
    label: 'Google Meet',
    shortLabel: 'Meet',
    defaultSource: 'meeting_tab',
    captureHint: 'Open your Meet call in Chrome, click "Share Meet Tab" above, and turn on "Share tab audio".',
  },
  {
    id: 'slack',
    label: 'Slack',
    shortLabel: 'Slack',
    defaultSource: 'meeting_tab',
    captureHint: 'Open your Slack huddle in Chrome, click "Share Slack Tab" above, and turn on "Share tab audio".',
  },
  {
    id: 'boardroom',
    label: 'In-Person Mic',
    shortLabel: 'Mic',
    defaultSource: 'mic',
    captureHint: 'Uses your computer or room microphone directly — no tab sharing needed.',
  },
];

export function getPlatform(id: MeetingPlatform): MeetingPlatformInfo {
  return MEETING_PLATFORMS.find((p) => p.id === id) ?? MEETING_PLATFORMS[0];
}
