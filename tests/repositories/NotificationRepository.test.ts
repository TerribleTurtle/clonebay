import { describe, it, expect, vi, beforeEach } from 'vitest';
import { saveCharacterNotifications, getCharacterNotifications } from '../../src/repositories/NotificationRepository';
import { StorageError } from '../../src/auth/AuthRepository';
import mockNotifications from '../fixtures/mockNotifications.json';
import * as idb from 'idb-keyval';
import 'fake-indexeddb/auto';

function cloneNotification(overrides: Partial<(typeof mockNotifications)[number]> = {}) {
  const base = mockNotifications[0];
  if (!base) {
    throw new Error('Missing mockNotifications[0] fixture');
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

describe('NotificationRepository', () => {
  beforeEach(async () => {
    failIdb = false;
    await idb.clear();
    vi.clearAllMocks();
  });

  it('saves character notifications', async () => {
    await idb.del('eve_notifications_char1');
    const mockNotes = [
      cloneNotification({
        notification_id: 1,
        sender_id: 2,
        sender_type: 'character',
        text: '',
        timestamp: '2025-01-01T00:00:00Z',
        type: 'test',
      }),
    ];

    await saveCharacterNotifications('char1', mockNotes);
    const dict = await idb.get('eve_notifications_char1');
    expect(dict).toEqual(mockNotes);
  });

  it('gets character notifications', async () => {
    const expectedNotes = [cloneNotification({ notification_id: 1 })];
    await idb.set('eve_notifications_char1', expectedNotes);
    const notes = await getCharacterNotifications('char1');
    expect(notes).toEqual(expectedNotes);
    expect(notes[0]?.notification_id).toBe(1);
  });

  it('throws StorageError when persisted notifications fail strict Zod validation', async () => {
    await idb.set('eve_notifications_char1', [{ notification_id: 1 }]);
    await expect(getCharacterNotifications('char1')).rejects.toThrow(StorageError);

    await idb.set('eve_notifications_char1', [
      { ...cloneNotification({ notification_id: 2 }), unexpectedKey: true },
    ]);
    await expect(getCharacterNotifications('char1')).rejects.toThrow(StorageError);
  });

  it('fails loudly with StorageError on IDB read failure', async () => {
    failIdb = true;
    await expect(getCharacterNotifications('char1')).rejects.toThrow(StorageError);
  });

  it('fails loudly with StorageError on IDB write failure', async () => {
    failIdb = true;
    await expect(saveCharacterNotifications('char1', [])).rejects.toThrow(StorageError);
  });

  it('caps stored notifications and evicts corrupt entries on schema failure', async () => {
    const manyNotes = Array.from({ length: 250 }, (_, i) =>
      cloneNotification({
        notification_id: i + 1,
        timestamp: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      })
    );
    await saveCharacterNotifications('char1', manyNotes);
    const saved = await getCharacterNotifications('char1');
    expect(saved.length).toBeLessThanOrEqual(200);

    await idb.set('eve_notifications_char1', [{ bad: true }]);
    await expect(getCharacterNotifications('char1')).rejects.toThrow(StorageError);
    expect(await idb.get('eve_notifications_char1')).toBeUndefined();
  });
});
