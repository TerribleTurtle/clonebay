import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  addOrUpdateCharacter,
  updateExistingCharacter,
  clearAuthDictionary,
  getAuthDictionary,
  setAuthDictionary,
  removeCharacter,
  StorageError,
} from '../../src/auth/AuthRepository';
import { clear, keys, set } from 'idb-keyval';
import 'fake-indexeddb/auto';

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

describe('AuthRepository', () => {
  beforeEach(async () => {
    failIdb = false;
    await clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('returns empty dictionary when no data exists', async () => {
    const dict = await getAuthDictionary();
    expect(dict).toEqual({});
  });

  it('addOrUpdateCharacter merges tokens without deleting old ones', async () => {
    await addOrUpdateCharacter('char1', {
      accessToken: 'token1',
      refreshToken: 'refresh1',
      characterName: 'Alice'
    });

    await addOrUpdateCharacter('char2', {
      accessToken: 'token2',
      refreshToken: 'refresh2',
      characterName: 'Bob'
    });

    const dict = await getAuthDictionary();
    
    if (dict === undefined) {
      throw new Error('Dictionary should be defined');
    }
    
    const char1Data = dict['char1'];
    if (char1Data === undefined) {
      throw new Error('char1 should be defined');
    }
    expect(char1Data.characterName).toBe('Alice');
    
    const char2Data = dict['char2'];
    if (char2Data === undefined) {
      throw new Error('char2 should be defined');
    }
    expect(char2Data.characterName).toBe('Bob');
    
    const EXPECTED_DICT_LENGTH = 2;
    expect(Object.keys(dict).length).toBe(EXPECTED_DICT_LENGTH);
  });

  it('setAuthDictionary overwrites the entire dictionary', async () => {
    await setAuthDictionary({
      'char3': {
        accessToken: 'token3',
        refreshToken: 'refresh3',
        characterName: 'Charlie'
      }
    });

    const dict = await getAuthDictionary();
    expect(Object.keys(dict).length).toBe(1);
    expect(dict['char3']?.characterName).toBe('Charlie');
  });

  it('removeCharacter removes only the specified character', async () => {
    await addOrUpdateCharacter('char1', {
      accessToken: 'token1',
      refreshToken: 'refresh1',
      characterName: 'Alice'
    });
    await addOrUpdateCharacter('char2', {
      accessToken: 'token2',
      refreshToken: 'refresh2',
      characterName: 'Bob'
    });

    await removeCharacter('char1');

    const dict = await getAuthDictionary();
    expect(Object.keys(dict).length).toBe(1);
    expect(dict['char1']).toBeUndefined();
    expect(dict['char2']?.characterName).toBe('Bob');
  });

  it('fails loudly with StorageError on IDB read failure', async () => {
    failIdb = true;
    await expect(getAuthDictionary()).rejects.toThrow(StorageError);
  });

  it('fails loudly with StorageError on IDB write failure', async () => {
    failIdb = true;
    await expect(addOrUpdateCharacter('char1', {
      accessToken: 'token',
      refreshToken: 'refresh',
      characterName: 'Alice'
    })).rejects.toThrow(StorageError);
  });

  it('updateExistingCharacter updates existing character and preserves sibling records', async () => {
    await addOrUpdateCharacter('char1', {
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
      characterName: 'Alice',
    });
    await addOrUpdateCharacter('char2', {
      accessToken: 'bob-access',
      refreshToken: 'bob-refresh',
      characterName: 'Bob',
    });

    const updated = await updateExistingCharacter('char1', (current) => ({
      ...current,
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    }));

    expect(updated).toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      characterName: 'Alice',
    });
    const dict = await getAuthDictionary();
    expect(dict['char1']?.accessToken).toBe('new-access');
    expect(dict['char2']?.characterName).toBe('Bob');
  });

  it('updateExistingCharacter returns null and never resurrects removed or wiped characters', async () => {
    await addOrUpdateCharacter('char1', {
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
      characterName: 'Alice',
    });
    await removeCharacter('char1');

    const afterRemove = await updateExistingCharacter('char1', (current) => ({
      ...current,
      accessToken: 'zombie-access',
    }));
    expect(afterRemove).toBeNull();
    expect((await getAuthDictionary())['char1']).toBeUndefined();

    await clearAuthDictionary();
    const afterWipe = await updateExistingCharacter('char1', (current) => ({
      ...current,
      accessToken: 'zombie-access',
    }));
    expect(afterWipe).toBeNull();
    expect(await keys()).toEqual([]);
  });

  it('updateExistingCharacter throws StorageError on IDB failure', async () => {
    failIdb = true;
    await expect(
      updateExistingCharacter('char1', (current) => current)
    ).rejects.toThrow(StorageError);
  });

  it('throws StorageError on corrupted or non-strict auth dictionary payloads in IndexedDB', async () => {
    await set('eve_auth_tokens', {
      char1: {
        accessToken: 'token1',
        refreshToken: 'refresh1',
        characterName: 'Alice',
        injectedField: 'evil',
      },
    });
    await expect(getAuthDictionary()).rejects.toThrow(StorageError);
    await expect(updateExistingCharacter('char1', (current) => current)).rejects.toThrow(
      StorageError
    );

    await set('eve_auth_tokens', 'not-a-dictionary');
    await expect(getAuthDictionary()).rejects.toThrow(StorageError);
  });

  it('removeCharacter aborts without creating eve_auth_tokens when IndexedDB has no auth record', async () => {
    expect(await keys()).toEqual([]);

    await expect(removeCharacter('nonexistent-char')).resolves.toBeUndefined();

    expect(await keys()).toEqual([]);
  });

  it('removeCharacter surgically removes a corrupted pilot entry while preserving valid sibling entries', async () => {
    await set('eve_auth_tokens', {
      corruptChar: {
        accessToken: 'bad-token',
        refreshToken: 'bad-refresh',
        characterName: 'Corrupt Pilot',
        injectedField: 'unexpected',
      },
      healthyChar: {
        accessToken: 'good-token',
        refreshToken: 'good-refresh',
        characterName: 'Healthy Pilot',
      },
    });

    await expect(getAuthDictionary()).rejects.toThrow(StorageError);

    await expect(removeCharacter('corruptChar')).resolves.toBeUndefined();

    const recoveredDict = await getAuthDictionary();
    expect(recoveredDict).toEqual({
      healthyChar: {
        accessToken: 'good-token',
        refreshToken: 'good-refresh',
        characterName: 'Healthy Pilot',
      },
    });
  });

  it('removeCharacter still throws StorageError if remaining entries are corrupt or root payload is not a plain object', async () => {
    await set('eve_auth_tokens', {
      charA: { accessToken: 'a', refreshToken: 'ra', characterName: 'A', extra: 1 },
      charB: { accessToken: 'b', refreshToken: 'rb', characterName: 'B', extra: 2 },
    });
    await expect(removeCharacter('charA')).rejects.toThrow(StorageError);

    await set('eve_auth_tokens', ['not', 'an', 'object']);
    await expect(removeCharacter('0')).rejects.toThrow(StorageError);
  });
});
