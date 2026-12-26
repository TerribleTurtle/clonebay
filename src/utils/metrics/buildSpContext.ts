import type { EsiSkillQueue } from "../../schemas/esi";
import type { IEsiService } from "../../services/esi/IEsiService";
import { logger } from "../logger";

const ATTRIBUTE_SECONDARY_DIVISOR = 2;
const MINUTES_PER_HOUR = 60;

function hasActiveSkillTraining(skillsQueue: EsiSkillQueue[] | undefined, nowMs: number | undefined): boolean {
  if (skillsQueue === undefined || nowMs === undefined) return true;
  if (!Number.isFinite(nowMs) || skillsQueue.length === 0) return false;
  return skillsQueue.some((entry) => {
    if (!entry.start_date || !entry.finish_date) return false;
    const start = new Date(entry.start_date).getTime();
    const finish = new Date(entry.finish_date).getTime();
    return Number.isFinite(start) && Number.isFinite(finish) && nowMs >= start && nowMs < finish;
  });
}

export async function buildSpContext(
  charId: string,
  totalSp: number | undefined,
  unallocatedSp: number,
  esiService: IEsiService,
  accessToken: string,
  skillsQueue?: EsiSkillQueue[],
  nowMs?: number
) {
  if (totalSp === undefined) return undefined;
  if (!hasActiveSkillTraining(skillsQueue, nowMs)) {
    return {
      current: totalSp,
      unallocated: unallocatedSp,
      ratePerHour: 0,
    };
  }
  try {
    const attrsResponse = await esiService.character.getAttributes(charId, accessToken);
    if (!attrsResponse?.data) return undefined;

    const { intelligence, memory } = attrsResponse.data;
    const primary = intelligence || 0;
    const secondary = memory || 0;
    const ratePerHour = (primary + secondary / ATTRIBUTE_SECONDARY_DIVISOR) * MINUTES_PER_HOUR;

    return {
      current: totalSp,
      unallocated: unallocatedSp,
      ratePerHour,
    };
  } catch (e) {
    logger.error(`Failed to fetch attributes for SP rate context for ${charId}`, e);
    throw e;
  }
}
