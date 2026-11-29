/**
 * PERSON 3 — Meeting platforms supported by Corporate mode.
 *
 * Browser meetings are captured with tab sharing (getDisplayMedia + "Share tab
 * audio"); an in-person meeting uses the room / laptop microphone.
 */

export const MEETING_PLATFORMS = [
  {
    id: 'zoom',
    label: 'Zoom',
    shortLabel: 'Zoom',
    defaultSource: 'meeting_tab',
    captureHint: 'Open Zoom in Chrome, click Listen above, and pick your Zoom tab with "Share tab audio" on.',
  },
  {
    id: 'teams',
    label: 'Teams',
    shortLabel: 'Teams',
    defaultSource: 'meeting_tab',
    captureHint: 'Open Teams in Chrome or Edge, click Listen above, and pick your Teams tab with audio shared.',
  },
  {
    id: 'meet',
    label: 'Meet',
    shortLabel: 'Meet',
    defaultSource: 'meeting_tab',
    captureHint: 'Open Google Meet in Chrome, click Listen above, and pick your Meet tab with "Share tab audio" on.',
  },
  {
    id: 'slack',
    label: 'Slack',
    shortLabel: 'Slack',
    defaultSource: 'meeting_tab',
    captureHint: 'Open your Slack huddle in Chrome, click Listen above, and pick that tab with audio shared.',
  },
  {
    id: 'boardroom',
    label: 'Mic',
    shortLabel: 'Mic',
    defaultSource: 'mic',
    captureHint: 'In-person meeting: listens straight from your room or laptop microphone.',
  },
];

export function getPlatform(id) {
  return MEETING_PLATFORMS.find((p) => p.id === id) ?? MEETING_PLATFORMS[0];
}
