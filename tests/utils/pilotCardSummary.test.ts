import { describe, expect, it } from 'vitest';
import { summarizePilot } from '../../src/utils/fleetSummary';
import { buildPreviewFleetSnapshot } from '../../src/utils/previewFleet';
import {
  DEFAULT_WALLET_MIN_THRESHOLD,
  DEFAULT_WALLET_YELLOW_THRESHOLD,
} from '../../src/utils/thresholds';
import { buildPilotCardSummary } from '../../src/utils/workbench/pilotCardSummary';

const FIXED_NOW_MS = 1_760_000_000_000;

describe('buildPilotCardSummary', () => {
  it('computes 4-column metrics without repeating them in secondaryAlerts and surfaces WAR/AUTH only', () => {
    const { characters, configs } = buildPreviewFleetSnapshot(FIXED_NOW_MS);

    const kestrelStatus = characters['90000002']!;
    const kestrelSummary = summarizePilot(
      '90000002',
      kestrelStatus,
      configs['90000002'],
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const kestrelCard = buildPilotCardSummary(
      kestrelSummary,
      kestrelStatus,
      configs['90000002'],
      FIXED_NOW_MS
    );

    expect(kestrelCard.subtitle).toBe('WH Scout');
    expect(kestrelCard.metrics.skill.value).toBe('Empty');
    expect(kestrelCard.metrics.skill.tone).toBe('red');
    expect(kestrelCard.metrics.pi.value).toBe('15h');
    expect(kestrelCard.metrics.indy.value).toBe('20h');
    expect(kestrelCard.metrics.isk.tone).toBe('red');
    expect(kestrelCard.secondaryAlerts).toEqual([
      { domain: 'WAR', severity: 'red', label: 'Active war' },
    ]);

    const vexStatus = characters['90000001']!;
    const vexSummary = summarizePilot(
      '90000001',
      vexStatus,
      configs['90000001'],
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const vexCard = buildPilotCardSummary(vexSummary, vexStatus, configs['90000001'], FIXED_NOW_MS);
    expect(vexCard.metrics.pi.value).toBe('DUE');
    expect(vexCard.secondaryAlerts).toEqual([]);
  });

  it('uses total SP as subtitle fallback instead of generic Pilot filler when role and location are absent', () => {
    const { characters } = buildPreviewFleetSnapshot(FIXED_NOW_MS);
    const base = characters['90000005']!;
    const strippedStatus = {
      ...base,
      shipTypeName: undefined,
      locationName: undefined,
      totalSp: 42_500_000,
    };
    const summary = summarizePilot(
      '90000005',
      strippedStatus,
      undefined,
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const card = buildPilotCardSummary(summary, strippedStatus, undefined, FIXED_NOW_MS);
    expect(card.subtitle).toBe('42.5M SP');
  });

  it('handles exact zero boundary for PI and Industry timers as DUE and READY', () => {
    const { characters, configs } = buildPreviewFleetSnapshot(FIXED_NOW_MS);
    const base = characters['90000001']!;
    const exactZeroStatus = {
      ...base,
      pi: 'Red' as const,
      industry: 'Red' as const,
      piTimers: [
        {
          ...(base.piTimers![0]!),
          expiresAt: FIXED_NOW_MS,
          status: 'Red' as const,
        },
      ],
      indyTimers: [
        {
          ...(base.indyTimers![0]!),
          endAt: FIXED_NOW_MS,
          jobStatus: 'active' as const,
          status: 'Red' as const,
        },
      ],
    };

    const summary = summarizePilot(
      '90000001',
      exactZeroStatus,
      configs['90000001'],
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const card = buildPilotCardSummary(summary, exactZeroStatus, configs['90000001'], FIXED_NOW_MS);

    expect(card.metrics.pi.value).toBe('DUE');
    expect(card.metrics.indy.value).toBe('READY');
  });
});
