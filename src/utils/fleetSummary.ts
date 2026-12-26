import { isPackGranted, SCOPE_PACKS, type ScopePackId } from '../config/scopePacks';
import type {
  CharacterConfig,
  CharacterStatus,
  CharacterVisibility,
  StatusLight,
} from '../schemas/storage';
import { formatCompactIsk } from './formatters';
import { calculateWalletStatus } from './thresholds/wallet';

export type FleetSortKey = 'alerts' | 'name' | 'isk' | 'timer';
export type PilotSeverity = 'red' | 'yellow' | 'green' | 'offline';
export type FleetStatusFilter = 'all' | 'red' | 'yellow' | 'green';

export interface UrgentAlert {
  readonly domain: 'AUTH' | 'SKILL' | 'PI' | 'INDY' | 'WALLET' | 'MAIL' | 'WAR';
  readonly severity: 'red' | 'yellow';
  readonly message: string;
}

export interface NextTimerInfo {
  readonly domain: 'SKILL' | 'PI' | 'INDY';
  readonly label: string;
  readonly expiresAt: number;
  readonly severity: 'red' | 'yellow' | 'green';
}

export interface NextUpExpiry extends NextTimerInfo {
  readonly characterId: string;
  readonly displayName: string;
}

export interface PilotSummary {
  readonly characterId: string;
  readonly displayName: string;
  readonly severity: PilotSeverity;
  readonly redCount: number;
  readonly yellowCount: number;
  readonly walletStatus: StatusLight;
  readonly isk: number;
  readonly urgentAlerts: readonly UrgentAlert[];
  readonly lockedPacks: readonly ScopePackId[];
  readonly nextTimerMs: number | null;
  readonly nextTimer: NextTimerInfo | null;
}

export interface FleetSummaryTotals {
  readonly totalPilots: number;
  readonly redPilots: number;
  readonly yellowPilots: number;
  readonly greenPilots: number;
  readonly urgentCount: number;
  readonly totalIsk: number;
}

const DEFAULT_VISIBILITY: CharacterVisibility = {
  trackSkills: true,
  trackPi: true,
  trackIndy: true,
  trackMail: true,
  trackWar: true,
};

const SEVERITY_RANK: Readonly<Record<PilotSeverity, number>> = {
  red: 0,
  yellow: 1,
  green: 2,
  offline: 3,
};

const SEVERITY_ORDER: Readonly<Record<'red' | 'yellow', number>> = {
  red: 0,
  yellow: 1,
};

function lightToSeverity(light: StatusLight): 'red' | 'yellow' | 'green' {
  if (light === 'Red') return 'red';
  if (light === 'Yellow') return 'yellow';
  return 'green';
}

export function resolveEffectiveWalletStatus(
  status: CharacterStatus,
  config: CharacterConfig | undefined,
  globalWalletRed: number,
  globalWalletYellow: number
): StatusLight {
  if (status.authExpired) return 'Offline';
  if (status.isk === undefined) {
    return status.walletStatus === 'Red' ? 'Red' : 'Offline';
  }
  const redThreshold = config?.overrides.walletRed ?? globalWalletRed;
  const yellowThreshold = config?.overrides.walletYellow ?? globalWalletYellow;
  return calculateWalletStatus(status.isk, redThreshold, yellowThreshold);
}

export function getLockedOptionalPacks(
  grantedScopes: readonly string[] | undefined
): ScopePackId[] {
  if (grantedScopes === undefined) return [];
  return SCOPE_PACKS.filter(
    (pack) => !pack.defaultEnabled && !isPackGranted(grantedScopes, pack.id)
  ).map((pack) => pack.id);
}

export function extractUrgentAlerts(
  status: CharacterStatus,
  visibility: CharacterVisibility,
  walletStatus: StatusLight
): UrgentAlert[] {
  const alerts: UrgentAlert[] = [];
  if (status.authExpired) {
    alerts.push({ domain: 'AUTH', severity: 'red', message: 'OAuth session expired' });
  }
  const push = (
    domain: UrgentAlert['domain'],
    light: StatusLight,
    detail: string | undefined,
    fallback: string
  ) => {
    if (light !== 'Red' && light !== 'Yellow') return;
    alerts.push({ domain, severity: light === 'Red' ? 'red' : 'yellow', message: detail || fallback });
  };

  if (visibility.trackSkills) {
    const firstSkillMsg = status.skillsContext?.queue.find((l) => !l.startsWith('Total Queue:'));
    push(
      'SKILL',
      status.skills,
      status.skills === 'Red' && firstSkillMsg ? firstSkillMsg : undefined,
      status.skills === 'Red' ? 'Skill queue idle or paused' : 'Skill queue under 24h'
    );
  }
  if (visibility.trackPi) {
    push(
      'PI',
      status.pi,
      status.piContext?.alerts[0],
      status.pi === 'Red' ? 'Extractor expired or storage full' : 'Extractor expiring soon'
    );
  }
  if (visibility.trackIndy) {
    push(
      'INDY',
      status.industry,
      status.indyContext?.alerts[0],
      status.industry === 'Red' ? 'Industry slots idle or job ready' : 'Industry job finishing soon'
    );
  }
  if (walletStatus === 'Red' || walletStatus === 'Yellow') {
    const iskDetail =
      typeof status.isk === 'number'
        ? `Wallet low (${formatCompactIsk(status.isk)} ISK)`
        : 'Wallet telemetry failed';
    push('WALLET', walletStatus, iskDetail, iskDetail);
  }
  if (visibility.trackWar !== false) {
    push('WAR', status.warStatus, status.warContext?.alerts[0], 'Active war alert');
  }
  if (visibility.trackMail && status.mailStatus === 'Red') {
    push('MAIL', 'Red', status.mailContext?.unreadSubjects[0], 'Unread mail alert');
  }

  return alerts.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function findSoonestTimerInfo(
  status: CharacterStatus,
  visibility: CharacterVisibility = DEFAULT_VISIBILITY
): NextTimerInfo | null {
  const candidates: NextTimerInfo[] = [];

  if (visibility.trackSkills && status.skills !== 'Offline') {
    const skillFinish = status.activeSkillFinishAt ?? status.skillsContext?.activeSkillFinishAt;
    if (typeof skillFinish === 'number' && Number.isFinite(skillFinish)) {
      candidates.push({
        domain: 'SKILL',
        label: status.skillsContext?.activeSkill || 'Skill Queue',
        expiresAt: skillFinish,
        severity: lightToSeverity(status.skills),
      });
    }
  }
  if (visibility.trackPi) {
    for (const timer of status.piTimers ?? []) {
      if (timer.expiresAt !== null && Number.isFinite(timer.expiresAt)) {
        candidates.push({
          domain: 'PI',
          label: `PI Extractor (${timer.planetName})`,
          expiresAt: timer.expiresAt,
          severity: lightToSeverity(timer.status),
        });
      }
    }
  }
  if (visibility.trackIndy) {
    for (const timer of status.indyTimers ?? []) {
      if (Number.isFinite(timer.endAt)) {
        candidates.push({
          domain: 'INDY',
          label: timer.blueprintName,
          expiresAt: timer.endAt,
          severity: lightToSeverity(timer.status),
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.expiresAt - b.expiresAt);
  return candidates[0] ?? null;
}

export function findSoonestTimerMs(status: CharacterStatus): number | null {
  return findSoonestTimerInfo(status)?.expiresAt ?? null;
}

export function findNextUpExpiry(pilots: readonly PilotSummary[], nowMs: number): NextUpExpiry | null {
  let soonestUpcoming: NextUpExpiry | null = null;
  let soonestOverdue: NextUpExpiry | null = null;

  for (const pilot of pilots) {
    if (!pilot.nextTimer) continue;
    const entry: NextUpExpiry = {
      characterId: pilot.characterId,
      displayName: pilot.displayName,
      ...pilot.nextTimer,
    };
    if (entry.expiresAt > nowMs) {
      if (!soonestUpcoming || entry.expiresAt < soonestUpcoming.expiresAt) {
        soonestUpcoming = entry;
      }
    } else if (!soonestOverdue || entry.expiresAt > soonestOverdue.expiresAt) {
      soonestOverdue = entry;
    }
  }

  return soonestUpcoming ?? soonestOverdue;
}

export function summarizePilot(
  characterId: string,
  status: CharacterStatus,
  config: CharacterConfig | undefined,
  globalWalletRed: number,
  globalWalletYellow: number
): PilotSummary {
  const visibility = config?.visibility ?? DEFAULT_VISIBILITY;
  const walletStatus = resolveEffectiveWalletStatus(status, config, globalWalletRed, globalWalletYellow);
  const trackedLights: StatusLight[] = [
    ...(visibility.trackSkills ? [status.skills] : []),
    ...(visibility.trackPi ? [status.pi] : []),
    ...(visibility.trackIndy ? [status.industry] : []),
    ...(visibility.trackMail ? [status.mailStatus] : []),
    ...(visibility.trackWar !== false ? [status.warStatus] : []),
    walletStatus,
  ];
  const redCount = trackedLights.filter((l) => l === 'Red').length + (status.authExpired ? 1 : 0);
  const yellowCount = trackedLights.filter((l) => l === 'Yellow').length;
  const greenCount = trackedLights.filter((l) => l === 'Green').length;
  const severity: PilotSeverity =
    redCount > 0 ? 'red' : yellowCount > 0 ? 'yellow' : greenCount > 0 ? 'green' : 'offline';
  const nextTimer = findSoonestTimerInfo(status, visibility);

  return {
    characterId,
    displayName: status.name || characterId,
    severity,
    redCount,
    yellowCount,
    walletStatus,
    isk: typeof status.isk === 'number' && Number.isFinite(status.isk) ? status.isk : 0,
    urgentAlerts: extractUrgentAlerts(status, visibility, walletStatus),
    lockedPacks: getLockedOptionalPacks(status.grantedScopes),
    nextTimerMs: nextTimer?.expiresAt ?? null,
    nextTimer,
  };
}

export function summarizeFleet(
  characters: Record<string, CharacterStatus>,
  configs: Record<string, CharacterConfig>,
  globalWalletRed: number,
  globalWalletYellow: number,
  sortBy: FleetSortKey = 'alerts'
): { pilots: PilotSummary[]; totals: FleetSummaryTotals } {
  const pilots = Object.entries(characters).map(([id, status]) =>
    summarizePilot(id, status, configs[id], globalWalletRed, globalWalletYellow)
  );

  pilots.sort((a, b) => {
    if (sortBy === 'name') return a.displayName.localeCompare(b.displayName);
    if (sortBy === 'isk') {
      if (b.isk !== a.isk) return b.isk - a.isk;
      return a.displayName.localeCompare(b.displayName);
    }
    if (sortBy === 'timer') {
      if (a.nextTimerMs === null && b.nextTimerMs === null) {
        return a.displayName.localeCompare(b.displayName);
      }
      if (a.nextTimerMs === null) return 1;
      if (b.nextTimerMs === null) return -1;
      if (a.nextTimerMs !== b.nextTimerMs) return a.nextTimerMs - b.nextTimerMs;
      return a.displayName.localeCompare(b.displayName);
    }
    const rankDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (rankDiff !== 0) return rankDiff;
    if (b.redCount !== a.redCount) return b.redCount - a.redCount;
    if (b.yellowCount !== a.yellowCount) return b.yellowCount - a.yellowCount;
    return a.displayName.localeCompare(b.displayName);
  });

  let redPilots = 0;
  let yellowPilots = 0;
  let greenPilots = 0;
  let totalIsk = 0;
  for (const pilot of pilots) {
    if (pilot.severity === 'red') redPilots += 1;
    else if (pilot.severity === 'yellow') yellowPilots += 1;
    else if (pilot.severity === 'green') greenPilots += 1;
    totalIsk += pilot.isk;
  }

  return {
    pilots,
    totals: {
      totalPilots: pilots.length,
      redPilots,
      yellowPilots,
      greenPilots,
      urgentCount: redPilots,
      totalIsk,
    },
  };
}
