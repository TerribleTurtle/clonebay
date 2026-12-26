import type { PilotSeverity, PilotSummary } from './fleetSummary';
import { logger } from './logger';

const CHIME_FIRST_FREQ_HZ = 660;
const CHIME_SECOND_FREQ_HZ = 880;
const CHIME_STEP_SECONDS = 0.11;
const CHIME_END_SECONDS = 0.32;
const CHIME_PEAK_GAIN = 0.08;
const CHIME_FLOOR_GAIN = 0.0001;
const CHIME_CLOSE_DELAY_MS = 450;

export type DesktopNotificationPermission = NotificationPermission | 'unsupported';

export function detectNewlyRedPilots(
  prevSeverities: ReadonlyMap<string, PilotSeverity>,
  pilots: readonly PilotSummary[]
): PilotSummary[] {
  const newlyRed: PilotSummary[] = [];
  for (const pilot of pilots) {
    const previous = prevSeverities.get(pilot.characterId);
    if (previous !== undefined && previous !== 'red' && pilot.severity === 'red') {
      newlyRed.push(pilot);
    }
  }
  return newlyRed;
}

export function getDesktopNotificationPermission(): DesktopNotificationPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestDesktopNotificationPermission(): Promise<DesktopNotificationPermission> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch (error) {
    logger.devWarn('[Alerts] Browser denied or failed Notification permission request', error);
    return Notification.permission;
  }
}

export function playAlertChime(): boolean {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') {
    return false;
  }
  try {
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch((resumeErr: unknown) => {
        logger.devWarn('[Alerts] Failed to resume AudioContext', resumeErr);
      });
    }
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(CHIME_FIRST_FREQ_HZ, now);
    oscillator.frequency.setValueAtTime(CHIME_SECOND_FREQ_HZ, now + CHIME_STEP_SECONDS);

    gain.gain.setValueAtTime(CHIME_FLOOR_GAIN, now);
    gain.gain.exponentialRampToValueAtTime(CHIME_PEAK_GAIN, now + CHIME_STEP_SECONDS);
    gain.gain.exponentialRampToValueAtTime(CHIME_FLOOR_GAIN, now + CHIME_END_SECONDS);

    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + CHIME_END_SECONDS);
    setTimeout(() => {
      void ctx.close().catch((closeErr: unknown) => {
        logger.devWarn('[Alerts] Failed to close AudioContext', closeErr);
      });
    }, CHIME_CLOSE_DELAY_MS);
    return true;
  } catch (error) {
    logger.devWarn('[Alerts] Unable to play audio alert chime', error);
    return false;
  }
}

export function sendTestDesktopNotification(onError?: () => void): boolean {
  if (
    typeof window === 'undefined' ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }
  try {
    const notification = new Notification('Clone Bay: Test Notification', {
      body: 'Desktop Red alerts are working in this browser.',
    });
    notification.onerror = () => {
      logger.devWarn('[Alerts] Browser or OS rejected test desktop notification display');
      onError?.();
    };
    return true;
  } catch (error) {
    logger.devWarn('[Alerts] Unable to display test desktop notification', error);
    return false;
  }
}

export function sendDesktopRedAlert(newlyRedPilots: readonly PilotSummary[]): boolean {
  if (
    newlyRedPilots.length === 0 ||
    typeof window === 'undefined' ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }
  try {
    const [first] = newlyRedPilots;
    if (!first) return false;
    const title =
      newlyRedPilots.length === 1
        ? `Clone Bay: ${first.displayName} needs attention`
        : `Clone Bay: ${newlyRedPilots.length} pilots need attention`;
    const body =
      newlyRedPilots.length === 1
        ? first.urgentAlerts[0]?.message || 'A timer or status hit Red.'
        : newlyRedPilots.map((p) => p.displayName).join(', ');
    new Notification(title, { body, tag: 'clonebay-red-alert' });
    return true;
  } catch (error) {
    logger.devWarn('[Alerts] Unable to display desktop notification', error);
    return false;
  }
}
