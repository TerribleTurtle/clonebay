import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { saveCharacterWalletJournal, getCharacterWalletJournal } from '../../src/repositories/WalletJournalRepository';
import { EsiWalletJournalEntry } from '../../src/schemas/esi/walletJournal';
import { StorageError } from '../../src/auth/AuthRepository';
import mockWalletJournal from '../fixtures/mockWalletJournal.json';
import * as idb from 'idb-keyval';
import 'fake-indexeddb/auto';

function cloneJournalEntry(overrides: Partial<(typeof mockWalletJournal)[number]> = {}): EsiWalletJournalEntry {
  const base = mockWalletJournal[0];
  if (!base) {
    throw new Error('Missing mockWalletJournal[0] fixture');
  }
  return { ...base, ...overrides };
}

let failIdb = false;
vi.mock('idb-keyval', async (importOriginal) => {
  const actual = await importOriginal<typeof import('idb-keyval')>();
  return {
    ...actual,
    get: async (...args: Parameters<typeof actual.get>) => {
      if (failIdb) throw new Error('Simulated IDB error');
      return actual.get(...args);
    },
    set: async (...args: Parameters<typeof actual.set>) => {
      if (failIdb) throw new Error('Simulated IDB error');
      return actual.set(...args);
    },
    update: async (...args: Parameters<typeof actual.update>) => {
      if (failIdb) throw new Error('Simulated IDB error');
      return actual.update(...args);
    }
  };
});

describe('WalletJournalRepository', () => {
  beforeEach(async () => {
    failIdb = false;
    await idb.clear();
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2025-01-01T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves character wallet journal entries', async () => {
    await idb.del('eve_wallet_journal_char1');

    const mockEntries: EsiWalletJournalEntry[] = [
      cloneJournalEntry({ id: 1, ref_type: 'bounty_prizes', date: '2025-01-01T10:00:00Z' }),
      cloneJournalEntry({ id: 2, ref_type: 'unknown_type', date: '2025-01-01T10:00:00Z' }),
      cloneJournalEntry({ id: 3, ref_type: 'market_transaction', date: '2024-10-01T10:00:00Z' }),
    ];

    await saveCharacterWalletJournal('char1', mockEntries);
    const dict = await idb.get<EsiWalletJournalEntry[]>('eve_wallet_journal_char1');

    expect(dict).toBeDefined();
    expect(dict?.length).toBe(3);
    expect(dict?.[0]?.id).toBe(1);
    expect(dict?.[1]?.id).toBe(2);
    expect(dict?.[2]?.id).toBe(3);
  });

  it('gets character wallet journal', async () => {
    const expectedEntries = [cloneJournalEntry({ id: 1 })];
    await idb.set('eve_wallet_journal_char1', expectedEntries);
    const dict = await getCharacterWalletJournal('char1');
    expect(dict).toEqual(expectedEntries);
    expect(dict[0]?.id).toBe(1);
  });

  it('throws StorageError when persisted wallet journal fails strict Zod validation', async () => {
    await idb.set('eve_wallet_journal_char1', [{ id: 1 }]);
    await expect(getCharacterWalletJournal('char1')).rejects.toThrow(StorageError);

    await idb.set('eve_wallet_journal_char1', [
      { ...cloneJournalEntry({ id: 2 }), unexpectedKey: 'corrupted' },
    ]);
    await expect(getCharacterWalletJournal('char1')).rejects.toThrow(StorageError);
  });

  it('fails loudly with StorageError on IDB read failure', async () => {
    failIdb = true;
    await expect(getCharacterWalletJournal('char1')).rejects.toThrow(StorageError);
  });

  it('fails loudly with StorageError on IDB write failure', async () => {
    failIdb = true;
    await expect(saveCharacterWalletJournal('char1', [])).rejects.toThrow(StorageError);
  });

  it('caps stored wallet journal entries and evicts corrupt entries on schema failure', async () => {
    const manyEntries = Array.from({ length: 250 }, (_, i) =>
      cloneJournalEntry({
        id: i + 1,
        date: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      })
    );
    await saveCharacterWalletJournal('char1', manyEntries);
    const saved = await getCharacterWalletJournal('char1');
    expect(saved.length).toBeLessThanOrEqual(200);

    await idb.set('eve_wallet_journal_char1', [{ bad: true }]);
    await expect(getCharacterWalletJournal('char1')).rejects.toThrow(StorageError);
    expect(await idb.get('eve_wallet_journal_char1')).toBeUndefined();
  });
});
