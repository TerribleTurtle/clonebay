import { describe, it, expect } from 'vitest';
import { calculateWalletStatus } from '../../../src/utils/thresholds/wallet';
import { DEFAULT_WALLET_MIN_THRESHOLD } from '../../../src/utils/thresholds/core';
import walletJournalFixture from '../../fixtures/mockWalletJournal.json';

describe('calculateWalletStatus', () => {
  it('returns Offline when isk is undefined, null, or non-finite', () => {
    expect(calculateWalletStatus(undefined)).toBe('Offline');
    expect(calculateWalletStatus(null)).toBe('Offline');
    expect(calculateWalletStatus(Number.NaN)).toBe('Offline');
    expect(calculateWalletStatus(Number.POSITIVE_INFINITY)).toBe('Offline');
  });

  it('Exact Zero Boundary (2-arg legacy mode): returns Green when isk === redThreshold and Red below', () => {
    expect(calculateWalletStatus(DEFAULT_WALLET_MIN_THRESHOLD)).toBe('Green');
    expect(calculateWalletStatus(DEFAULT_WALLET_MIN_THRESHOLD - 1)).toBe('Red');
    expect(calculateWalletStatus(DEFAULT_WALLET_MIN_THRESHOLD - 0.01)).toBe('Red');
    expect(calculateWalletStatus(DEFAULT_WALLET_MIN_THRESHOLD + 1)).toBe('Green');
  });

  it('supports custom redThreshold in 2-arg mode', () => {
    const customThreshold = 500_000_000;
    expect(calculateWalletStatus(500_000_000, customThreshold)).toBe('Green');
    expect(calculateWalletStatus(499_999_999, customThreshold)).toBe('Red');
  });

  it('enforces Exact Zero Boundaries across Red, Yellow, and Green bands when yellowThreshold is supplied', () => {
    const red = 100_000_000;
    const yellow = 500_000_000;

    expect(calculateWalletStatus(red - 0.01, red, yellow)).toBe('Red');
    expect(calculateWalletStatus(0, red, yellow)).toBe('Red');
    expect(calculateWalletStatus(red, red, yellow)).toBe('Yellow');
    expect(calculateWalletStatus(yellow - 0.01, red, yellow)).toBe('Yellow');
    expect(calculateWalletStatus(yellow, red, yellow)).toBe('Green');
    expect(calculateWalletStatus(yellow + 1, red, yellow)).toBe('Green');
  });

  it('handles zero-ISK thresholds at exact zero boundary', () => {
    expect(calculateWalletStatus(-0.01, 0, 0)).toBe('Red');
    expect(calculateWalletStatus(0, 0, 0)).toBe('Green');
    expect(calculateWalletStatus(0, 0, 100)).toBe('Yellow');
    expect(calculateWalletStatus(100, 0, 100)).toBe('Green');
  });

  it('guards against partial-override threshold inversions where yellowThreshold <= redThreshold', () => {
    // e.g. per-character walletRed=700M overriding global yellow=500M
    expect(calculateWalletStatus(699_999_999, 700_000_000, 500_000_000)).toBe('Red');
    expect(calculateWalletStatus(700_000_000, 700_000_000, 500_000_000)).toBe('Green');

    // e.g. per-character walletYellow=50M overriding global red=100M
    expect(calculateWalletStatus(99_999_999, 100_000_000, 50_000_000)).toBe('Red');
    expect(calculateWalletStatus(100_000_000, 100_000_000, 50_000_000)).toBe('Green');

    // Equal thresholds collapse yellow band cleanly
    expect(calculateWalletStatus(99_999_999, 100_000_000, 100_000_000)).toBe('Red');
    expect(calculateWalletStatus(100_000_000, 100_000_000, 100_000_000)).toBe('Green');
  });

  it('handles fully hydrated mock structure from fixture', () => {
    const journalEntry = { ...walletJournalFixture[0] } as { balance: number };
    const balance = journalEntry.balance; // 1015000000.5

    expect(calculateWalletStatus(balance, 100_000_000, 500_000_000)).toBe('Green');

    const yellowEntry = { ...journalEntry, balance: 250_000_000 };
    expect(calculateWalletStatus(yellowEntry.balance, 100_000_000, 500_000_000)).toBe('Yellow');

    const poorEntry = { ...journalEntry, balance: DEFAULT_WALLET_MIN_THRESHOLD - 0.01 };
    expect(calculateWalletStatus(poorEntry.balance, 100_000_000, 500_000_000)).toBe('Red');
  });
});
