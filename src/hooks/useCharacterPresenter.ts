import { useMemo } from 'react';
import { CharacterStatus, StatusLight } from '../store/slices/types';
import { useCharacterConfigStore } from '../store/useCharacterConfigStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { formatFatigueTimer } from '../utils/formatters';
import { calculateWalletStatus } from '../utils/thresholds/wallet';

export type PresenterStatus = 'green' | 'yellow' | 'red' | 'offline';

export function mapStatus(s: StatusLight): PresenterStatus {
  switch (s) {
    case 'Green':
      return 'green';
    case 'Yellow':
      return 'yellow';
    case 'Red':
      return 'red';
    case 'Offline':
    default:
      return 'offline';
  }
}

export function useCharacterPresenter(
  status: CharacterStatus | undefined,
  characterId: string,
  // eslint-disable-next-line react-hooks/purity
  nowMs: number = Date.now()
) {
  const globalWalletRed = useSettingsStore((state) => state.walletRedThreshold);
  const globalWalletYellow = useSettingsStore((state) => state.walletYellowThreshold);
  const walletOverrides = useCharacterConfigStore(
    (state) => state.configs[characterId]?.overrides
  );

  const clonesContext = status?.clonesContext;
  const clonesContextGroups = useMemo(() => {
    if (!clonesContext) return undefined;
    const grouped: Record<string, (typeof clonesContext)[0] & { count: number }> = {};
    clonesContext.forEach((clone) => {
      const key = clone.locationName;
      if (!grouped[key]) grouped[key] = { ...clone, count: 0 };
      grouped[key].count++;
    });
    return Object.values(grouped);
  }, [clonesContext]);

  const mailContextRaw = status?.mailContext;
  const mailContext = useMemo(() => {
    return mailContextRaw ? mailContextRaw.unreadSubjects.map((s) => ({ subject: s })) : undefined;
  }, [mailContextRaw]);

  if (!status) {
    return null;
  }

  const displayName = status.name || characterId;
  const locationText =
    status.locationName ||
    (status.location?.solar_system_id ? String(status.location.solar_system_id) : 'Unknown System');

  const isk = typeof status.isk === 'number' ? status.isk.toLocaleString() : '---';
  const totalSp =
    typeof status.totalSp === 'number'
      ? (status.totalSp + (status.unallocatedSp || 0)).toLocaleString()
      : '---';

  const clonesCount = status.clones ? status.clones.jump_clones.length : 0;
  const maxClones = status.maxClones || 0;
  const fatigueTimer = formatFatigueTimer(status.fatigue?.jump_fatigue_expire_date, nowMs);
  const fatigueContext =
    fatigueTimer !== '00:00:00' && status.fatigue?.jump_fatigue_expire_date
      ? { jumpFatigueExpireDate: status.fatigue.jump_fatigue_expire_date }
      : undefined;
  const activeShip = status.ship?.ship_name ?? '---';
  const activeOrders = status.marketOrders
    ? Array.isArray(status.marketOrders)
      ? status.marketOrders.length
      : status.marketOrders.count
    : 0;
  const unreadMail =
    status.mail?.total_unread_count !== undefined ? status.mail.total_unread_count : 0;

  const effectiveWalletRed = walletOverrides?.walletRed ?? globalWalletRed;
  const effectiveWalletYellow = walletOverrides?.walletYellow ?? globalWalletYellow;
  const walletStatusLight: StatusLight = status.authExpired
    ? 'Offline'
    : status.isk === undefined
      ? status.walletStatus === 'Red'
        ? 'Red'
        : 'Offline'
      : calculateWalletStatus(status.isk, effectiveWalletRed, effectiveWalletYellow);

  const metrics = {
    clonesCount,
    maxClones,
    clonesContext: clonesContextGroups,
    fatigueTimer,
    fatigueContext,
    activeShip,
    shipContext: status.ship
      ? {
          shipName: status.ship.ship_name,
          typeName: status.shipTypeName || status.ship.ship_type_id.toString(),
        }
      : undefined,
    activeOrders,
    unreadMail,
    mailContext,
  };

  const statuses = {
    skill: mapStatus(status.skills),
    pi: mapStatus(status.pi),
    indy: mapStatus(status.industry),
    mail: mapStatus(status.mailStatus),
    war: mapStatus(status.warStatus),
    wallet: mapStatus(walletStatusLight),
  };

  const alerts = {
    skill: status.skillsContext?.queue,
    pi: status.piContext?.alerts,
    indy: status.indyContext?.alerts,
    mail: status.mailContext?.unreadSubjects,
    war: status.warContext?.alerts,
  };

  const timers = {
    activeSkillFinishAt:
      status.skills === 'Offline'
        ? undefined
        : (status.activeSkillFinishAt ?? status.skillsContext?.activeSkillFinishAt),
    queueFinishAt:
      status.skills === 'Offline'
        ? undefined
        : (status.queueFinishAt ?? status.skillsContext?.queueFinishAt),
    piTimers: status.piTimers,
    indyTimers: status.indyTimers,
  };

  return {
    displayName,
    authExpired: Boolean(status.authExpired),
    grantedScopes: status.grantedScopes,
    locationText,
    isk,
    totalSp,
    spContext: status.spContext,
    metrics,
    statuses,
    alerts,
    timers,
    stationName: status.stationName,
    structureId: status.structureId,
  };
}
