import type { CharacterStatus, StatusLight } from '../../schemas/storage';

export type { CharacterStatus, StatusLight };

export const DEFAULT_OFFLINE_STATUS = {
  skills: 'Offline',
  industry: 'Offline',
  pi: 'Offline',
  walletStatus: 'Offline',
  mailStatus: 'Offline',
  cloneStatus: 'Offline',
  locationStatus: 'Offline',
  structureStatus: 'Offline',
  warStatus: 'Offline'
} as const;
