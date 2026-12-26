import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PilotSeverity, PilotSummary } from '../../src/utils/fleetSummary';
import {
  detectNewlyRedPilots,
  sendTestDesktopNotification,
} from '../../src/utils/alertNotifier';

function makeSummary(id: string, name: string, severity: PilotSeverity): PilotSummary {
  return {
    characterId: id,
    displayName: name,
    severity,
    redCount: severity === 'red' ? 1 : 0,
    yellowCount: severity === 'yellow' ? 1 : 0,
    walletStatus: 'Green',
    isk: 1_000_000_000,
    urgentAlerts:
      severity === 'red'
        ? [{ domain: 'PI', severity: 'red', message: 'PI extractor expired' }]
        : [],
    lockedPacks: [],
    nextTimerMs: null,
    nextTimer: null,
  };
}

describe('detectNewlyRedPilots', () => {
  it('returns only pilots that transitioned from non-red to red', () => {
    const prev = new Map<string, PilotSeverity>([
      ['1', 'green'],
      ['2', 'yellow'],
      ['3', 'red'],
    ]);
    const next = [
      makeSummary('1', 'Alpha', 'red'),
      makeSummary('2', 'Beta', 'red'),
      makeSummary('3', 'Gamma', 'red'),
      makeSummary('4', 'Delta', 'green'),
    ];

    const newlyRed = detectNewlyRedPilots(prev, next);
    expect(newlyRed.map((p) => p.characterId)).toEqual(['1', '2']);
  });

  it('ignores pilots that were not yet seen in prev snapshot to avoid initial-load spam', () => {
    const prev = new Map<string, PilotSeverity>();
    const next = [makeSummary('1', 'Alpha', 'red')];

    expect(detectNewlyRedPilots(prev, next)).toEqual([]);
  });
});

describe('sendTestDesktopNotification', () => {
  const originalNotification = globalThis.Notification;

  afterEach(() => {
    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      writable: true,
      value: originalNotification,
    });
  });

  it('spawns a fresh untagged Notification when permission is granted and wires onerror', () => {
    const instances: Array<{ title: string; options: NotificationOptions | undefined; onerror: (() => void) | null }> = [];
    class FakeNotification {
      static permission: NotificationPermission = 'granted';
      onerror: (() => void) | null = null;
      constructor(title: string, options?: NotificationOptions) {
        instances.push({ title, options, onerror: null });
        const idx = instances.length - 1;
        return new Proxy(this, {
          set(target, prop, value) {
            if (prop === 'onerror') instances[idx]!.onerror = value as () => void;
            return Reflect.set(target, prop, value);
          },
        });
      }
    }
    Object.defineProperty(globalThis, 'Notification', {
      configurable: true,
      writable: true,
      value: FakeNotification,
    });

    const onError = vi.fn();
    expect(sendTestDesktopNotification(onError)).toBe(true);
    expect(instances).toHaveLength(1);
    expect(instances[0]?.title).toBe('Clone Bay: Test Notification');
    expect(instances[0]?.options?.tag).toBeUndefined();

    instances[0]?.onerror?.();
    expect(onError).toHaveBeenCalledOnce();
  });
});
