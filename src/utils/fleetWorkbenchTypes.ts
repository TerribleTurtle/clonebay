import type { StatusLight } from '../schemas/storage';

export type PiUrgencyBucket = 'expired' | 'under4h' | 'under24h' | 'healthy';

export interface PiColonyRow {
  readonly id: string;
  readonly characterId: string;
  readonly displayName: string;
  readonly roleTag: string | undefined;
  readonly planetId: number;
  readonly planetName: string;
  readonly systemName: string;
  readonly planetType: string | undefined;
  readonly expiresAt: number | null;
  readonly remainingMs: number | null;
  readonly status: StatusLight;
  readonly bucket: PiUrgencyBucket;
  readonly depletionPct: number;
}

export interface PiColonyTotals {
  readonly total: number;
  readonly expired: number;
  readonly under4h: number;
  readonly under24h: number;
  readonly healthy: number;
}

export interface PiColonyBoard {
  readonly rows: readonly PiColonyRow[];
  readonly totals: PiColonyTotals;
}

export interface IndustryJobRow {
  readonly id: string;
  readonly characterId: string;
  readonly displayName: string;
  readonly roleTag: string | undefined;
  readonly jobId: number;
  readonly activityId: number;
  readonly activityName: string;
  readonly blueprintName: string;
  readonly locationName: string | undefined;
  readonly runs: number;
  readonly endAt: number;
  readonly remainingMs: number;
  readonly jobStatus: string;
  readonly status: StatusLight;
}

export interface IdleSlotAlertRow {
  readonly characterId: string;
  readonly displayName: string;
  readonly roleTag: string | undefined;
  readonly message: string;
}

export interface SkillQueueRow {
  readonly characterId: string;
  readonly displayName: string;
  readonly roleTag: string | undefined;
  readonly status: StatusLight;
  readonly activeSkill: string;
  readonly activeSkillFinishAt: number | null;
  readonly queueFinishAt: number | null;
  readonly remainingMs: number | null;
  readonly queuePreview: readonly string[];
  readonly totalSp: number;
  readonly unallocatedSp: number;
  readonly ratePerHour: number;
}

export interface IndustrySkillTotals {
  readonly activeJobs: number;
  readonly readyOrDueJobs: number;
  readonly idleSlotPilots: number;
  readonly pausedQueues: number;
  readonly totalSpPerHour: number;
}

export interface IndustrySkillBoard {
  readonly jobs: readonly IndustryJobRow[];
  readonly idleSlotAlerts: readonly IdleSlotAlertRow[];
  readonly skillQueues: readonly SkillQueueRow[];
  readonly totals: IndustrySkillTotals;
}
