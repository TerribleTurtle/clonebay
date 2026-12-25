export const ESI_SCOPE = {
  READ_SKILLQUEUE: 'esi-skills.read_skillqueue.v1',
  READ_SKILLS: 'esi-skills.read_skills.v1',
  READ_INDUSTRY_JOBS: 'esi-industry.read_character_jobs.v1',
  MANAGE_PLANETS: 'esi-planets.manage_planets.v1',
  READ_WALLET: 'esi-wallet.read_character_wallet.v1',
  READ_CLONES: 'esi-clones.read_clones.v1',
  READ_FATIGUE: 'esi-characters.read_fatigue.v1',
  READ_LOCATION: 'esi-location.read_location.v1',
  READ_SHIP_TYPE: 'esi-location.read_ship_type.v1',
  READ_MAIL: 'esi-mail.read_mail.v1',
  READ_CONTRACTS: 'esi-contracts.read_character_contracts.v1',
  READ_MARKET_ORDERS: 'esi-markets.read_character_orders.v1',
  READ_CORP_ROLES: 'esi-characters.read_corporation_roles.v1',
  READ_CORP_STRUCTURES: 'esi-corporations.read_structures.v1',
  READ_NOTIFICATIONS: 'esi-characters.read_notifications.v1',
} as const;

export type ScopePackId = 'core' | 'intel' | 'corp';

export interface ScopePackDefinition {
  readonly id: ScopePackId;
  readonly label: string;
  readonly description: string;
  readonly defaultEnabled: boolean;
  readonly scopes: readonly string[];
  readonly scopeNotes?: Readonly<Record<string, string>>;
}

export const PI_SCOPE_READ_ONLY_NOTE =
  'CCP does not offer a read_planets scope name; ESI Planetary Interaction endpoints are strictly read-only.';

export const CORE_CHORES_SCOPES: readonly string[] = [
  ESI_SCOPE.READ_SKILLQUEUE,
  ESI_SCOPE.READ_SKILLS,
  ESI_SCOPE.READ_INDUSTRY_JOBS,
  ESI_SCOPE.MANAGE_PLANETS,
  ESI_SCOPE.READ_WALLET,
  ESI_SCOPE.READ_CLONES,
  ESI_SCOPE.READ_FATIGUE,
];

export const INTEL_COMMS_SCOPES: readonly string[] = [
  ESI_SCOPE.READ_LOCATION,
  ESI_SCOPE.READ_SHIP_TYPE,
  ESI_SCOPE.READ_MAIL,
  ESI_SCOPE.READ_CONTRACTS,
  ESI_SCOPE.READ_MARKET_ORDERS,
];

export const CORP_DIRECTOR_SCOPES: readonly string[] = [
  ESI_SCOPE.READ_CORP_ROLES,
  ESI_SCOPE.READ_CORP_STRUCTURES,
  ESI_SCOPE.READ_NOTIFICATIONS,
];

export const SCOPE_PACKS: readonly ScopePackDefinition[] = [
  {
    id: 'core',
    label: 'Core Chores',
    description: 'Skill queues, industry jobs, planetary interaction, wallet balance, jump clones, and jump fatigue.',
    defaultEnabled: true,
    scopes: CORE_CHORES_SCOPES,
    scopeNotes: {
      [ESI_SCOPE.MANAGE_PLANETS]: PI_SCOPE_READ_ONLY_NOTE,
    },
  },
  {
    id: 'intel',
    label: 'Intel & Comms',
    description: 'Current system/station location, active ship, unread EVE mail, contracts, and market orders.',
    defaultEnabled: false,
    scopes: INTEL_COMMS_SCOPES,
  },
  {
    id: 'corp',
    label: 'Corp Director',
    description: 'Corporation roles, structure fuel/vulnerability timers, and war notifications.',
    defaultEnabled: false,
    scopes: CORP_DIRECTOR_SCOPES,
  },
] as const;

export const DEFAULT_ESI_SCOPES: readonly string[] = [...CORE_CHORES_SCOPES];

export const ALL_ESI_SCOPES: readonly string[] = [
  ...CORE_CHORES_SCOPES,
  ...INTEL_COMMS_SCOPES,
  ...CORP_DIRECTOR_SCOPES,
];

const VALID_PACK_IDS = new Set<string>(SCOPE_PACKS.map((pack) => pack.id));

export function isScopePackId(value: string): value is ScopePackId {
  return VALID_PACK_IDS.has(value);
}

export function parseScopePackIds(raw: string | null | undefined): ScopePackId[] {
  if (!raw) return [];
  const parsed: ScopePackId[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim().toLowerCase();
    if (isScopePackId(trimmed) && !parsed.includes(trimmed)) {
      parsed.push(trimmed);
    }
  }
  return parsed;
}

export function resolveScopesForPacks(packIds: readonly ScopePackId[]): string[] {
  const scopes: string[] = [];
  const seen = new Set<string>();
  for (const pack of SCOPE_PACKS) {
    if (!packIds.includes(pack.id)) continue;
    for (const scope of pack.scopes) {
      if (!seen.has(scope)) {
        seen.add(scope);
        scopes.push(scope);
      }
    }
  }
  return scopes;
}

export function mergeScopes(...scopeLists: ReadonlyArray<readonly string[] | undefined>): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const list of scopeLists) {
    if (!list) continue;
    for (const scope of list) {
      const trimmed = scope.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        merged.push(trimmed);
      }
    }
  }
  return merged;
}

export function isPackGranted(
  grantedScopes: ReadonlySet<string> | readonly string[] | undefined,
  packId: ScopePackId
): boolean {
  if (!grantedScopes) return false;
  const pack = SCOPE_PACKS.find((candidate) => candidate.id === packId);
  if (!pack) return false;
  const grantedSet: ReadonlySet<string> =
    'has' in grantedScopes ? grantedScopes : new Set(grantedScopes);
  return pack.scopes.every((scope) => grantedSet.has(scope));
}

export function hasGrantedScope(
  grantedScopes: ReadonlySet<string> | undefined,
  requiredScope: string
): boolean {
  return grantedScopes === undefined || grantedScopes.has(requiredScope);
}
