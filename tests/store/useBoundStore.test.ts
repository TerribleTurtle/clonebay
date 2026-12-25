import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  useBoundStore,
  serializeCharacterState,
  resetSerializedCharacterCache,
  DEFAULT_OFFLINE_STATUS,
} from "../../src/store/useBoundStore";

describe('useBoundStore', () => {
  beforeEach(() => {
    localStorage.clear();
    resetSerializedCharacterCache();
    // Reset store before each test
    useBoundStore.setState({ characters: {}, lastPolled: null });
    resetSerializedCharacterCache();
  });

  afterEach(() => {
    resetSerializedCharacterCache();
    localStorage.clear();
  });

  it('initializes with an empty character dictionary', () => {
    const state = useBoundStore.getState();
    expect(state.characters).toEqual({});
  });

  it('adds a new character with partial status payload and defaults the rest to Offline', () => {
    const { updateCharacterStatus } = useBoundStore.getState();
    
    updateCharacterStatus('char-1', { skills: 'Green' });
    
    const state = useBoundStore.getState();
    expect(state.characters['char-1']).toEqual({
      skills: 'Green',
      industry: 'Offline',
      pi: 'Offline',
      walletStatus: 'Offline',
      mailStatus: 'Offline',
      cloneStatus: 'Offline',
      locationStatus: 'Offline',
      structureStatus: 'Offline',
      warStatus: 'Offline'
    });
  });

  it('updates an existing character status without overwriting unprovided fields', () => {
    useBoundStore.getState().updateCharacterStatus('char-1', { skills: 'Green', industry: 'Green', pi: 'Red' });
    
    // Now update just PI
    useBoundStore.getState().updateCharacterStatus('char-1', { pi: 'Green' });

    const state = useBoundStore.getState();
    expect(state.characters['char-1']).toEqual({
      skills: 'Green',
      industry: 'Green',
      pi: 'Green',
      walletStatus: 'Offline',
      mailStatus: 'Offline',
      cloneStatus: 'Offline',
      locationStatus: 'Offline',
      structureStatus: 'Offline',
      warStatus: 'Offline'
    });
  });

  it('updates serialized lastPolled even when characters reference has not changed', () => {
    useBoundStore.getState().updateCharacterStatus('char-1', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot One',
    });
    useBoundStore.getState().setLastPolled(1700000001000);
    const firstSerialized = serializeCharacterState(useBoundStore.getState());
    expect(firstSerialized.lastPolled).toBe(1700000001000);

    useBoundStore.getState().setLastPolled(1700000002000);
    const secondSerialized = serializeCharacterState(useBoundStore.getState());
    expect(secondSerialized.lastPolled).toBe(1700000002000);
    expect(secondSerialized.characters).toBe(firstSerialized.characters);
  });

  it('clears memoized character PII on resetSerializedCharacterCache, deleteCharacterState, and clearAll', () => {
    useBoundStore.getState().updateMultipleCharacters({
      'char-1': { ...DEFAULT_OFFLINE_STATUS, name: 'Sensitive One', isk: 99_000_000 },
      'char-2': { ...DEFAULT_OFFLINE_STATUS, name: 'Sensitive Two', isk: 42_000_000 },
    });

    const snapshotBefore = useBoundStore.getState();
    const memoizedBefore = serializeCharacterState(snapshotBefore);
    expect(serializeCharacterState(snapshotBefore)).toBe(memoizedBefore);

    resetSerializedCharacterCache();
    const recomputed = serializeCharacterState(snapshotBefore);
    expect(recomputed).not.toBe(memoizedBefore);
    expect(recomputed.characters?.['char-1']).not.toBe(memoizedBefore.characters?.['char-1']);

    useBoundStore.getState().deleteCharacterState('char-1');
    const afterDelete = serializeCharacterState(useBoundStore.getState());
    expect(afterDelete.characters?.['char-1']).toBeUndefined();
    expect(serializeCharacterState(snapshotBefore).characters?.['char-2']).not.toBe(
      recomputed.characters?.['char-2']
    );

    useBoundStore.getState().clearAll();
    expect(useBoundStore.getState().characters).toEqual({});
    expect(serializeCharacterState(snapshotBefore)).not.toBe(recomputed);
  });

  it('strips heavy piTimers and indyTimers drawer arrays in serializeCharacterState while preserving scalar skill finish timestamps', () => {
    useBoundStore.getState().updateCharacterStatus('char-1', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Timer Pilot',
      activeSkillFinishAt: 1700001000000,
      queueFinishAt: 1700500000000,
      piTimers: [
        {
          planetId: 40000001,
          planetName: 'Jita I',
          systemName: 'Jita',
          expiresAt: 1700005000000,
          status: 'Yellow',
        },
      ],
      indyTimers: [
        {
          jobId: 99,
          activityId: 1,
          blueprintName: 'Rifter Blueprint',
          runs: 10,
          endAt: 1700009000000,
          jobStatus: 'active',
          status: 'Green',
        },
      ],
    });

    const serialized = serializeCharacterState(useBoundStore.getState());
    const serializedChar = serialized.characters?.['char-1'];
    expect(serializedChar?.activeSkillFinishAt).toBe(1700001000000);
    expect(serializedChar?.queueFinishAt).toBe(1700500000000);
    expect(serializedChar?.piTimers).toBeUndefined();
    expect(serializedChar?.indyTimers).toBeUndefined();
  });
});


