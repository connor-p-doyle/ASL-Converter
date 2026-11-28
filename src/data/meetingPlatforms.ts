/**
 * PERSON 3 — Meeting platforms supported by the Corporate Edition.
 *
 * Browser meetings are captured with tab sharing (getDisplayMedia + "Share tab
 * audio"); an in-person boardroom uses the room / laptop microphone.
 */
import type { AudioSource, MeetingPlatform } from '../types/voiceOs';

export interface MeetingPlatformInfo {
  id: MeetingPlatform;
  label: string;
  shortLabel: string;
  defaultSource: AudioSource;
  /** One-line setup hint shown in the workspace. */
  captureHint: string;
}

export const MEETING_PLATFORMS: MeetingPlatformInfo[] = [
  {
    id: 'zoom',
    label: 'Zoom',
    shortLabel: 'Zoom',
    defaultSource: 'meeting_tab',
    captureHint: 'Join from app.zoom.us in Chrome, then share that tab with "Share tab audio" on.',
  },
  {
    id: 'teams',
    label: 'Microsoft Teams',
    shortLabel: 'Teams',
    defaultSource: 'meeting_tab',
    captureHint: 'Open the call at teams.microsoft.com in Chrome or Edge, then share that tab with audio.',
  },
  {
    id: 'meet',
    label: 'Google Meet',
    shortLabel: 'Meet',
    defaultSource: 'meeting_tab',
    captureHint: 'Share the meet.google.com tab and tick "Share tab audio".',
  },
  {
    id: 'slack',
    label: 'Slack Huddles',
    shortLabel: 'Slack',
    defaultSource: 'meeting_tab',
    captureHint: 'Run the huddle in app.slack.com, then share that tab with audio.',
  },
  {
    id: 'boardroom',
    label: 'Boardroom Mic',
    shortLabel: 'Boardroom',
    defaultSource: 'mic',
    captureHint: 'In-person meeting: uses the room or laptop microphone, no screen share needed.',
  },
];

export function getPlatform(id: MeetingPlatform): MeetingPlatformInfo {
  return MEETING_PLATFORMS.find((p) => p.id === id) ?? MEETING_PLATFORMS[0];
}
