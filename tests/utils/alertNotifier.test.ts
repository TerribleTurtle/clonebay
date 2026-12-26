import { describe, expect, it } from 'vitest';
import type { PilotSeverity, PilotSummary } from '../../src/utils/fleetSummary';
import { detectNewlyRedPilots } from '../../src/utils/alertNotifier';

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
