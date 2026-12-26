import { calculateSkillQueueStatus } from "../../utils/thresholds";
import type { EsiSkillQueue } from "../../schemas/esi";
import { getAdjustedNow, type EsiResponse } from "../../services/esi/esiClient";
import { logger } from "../../utils/logger";
import { formatDuration } from "../../utils/formatters";

const MAX_DISPLAYED_SKILLS = 3;

export async function processSkills(
  charId: string,
  skillsResult: EsiResponse<EsiSkillQueue[]> | null,
  nameCache: import('../../services/NameCacheService').NameCacheService,
  postMessage: (msg: unknown) => void
) {
  try {
    if (skillsResult && skillsResult.data) {
      const now = getAdjustedNow();
      const sortedQueue = [...skillsResult.data].sort((a, b) => a.queue_position - b.queue_position);
      const status = calculateSkillQueueStatus(sortedQueue, now);

      let skillsContext:
        | {
            activeSkill: string;
            timeRemaining: number;
            queue: string[];
            activeSkillFinishAt?: number;
            queueFinishAt?: number;
          }
        | undefined = undefined;

      try {
        const remainingQueue = sortedQueue.filter((item) => {
          if (!item.finish_date) return true;
          const finish = new Date(item.finish_date).getTime();
          return !Number.isFinite(finish) || finish > now;
        });

        const top3 = remainingQueue.slice(0, MAX_DISPLAYED_SKILLS);
        if (top3.length > 0) {
          const skillIds = top3.map((s) => s.skill_id);
          const resolvedNames = await nameCache.resolveIdsToNames(
            skillIds
          );

          const queue = top3.map(
            (s) => resolvedNames[s.skill_id] || s.skill_id.toString(),
          );
          const activeSkillData = top3[0];

          if (activeSkillData) {
            const activeSkillName =
              resolvedNames[activeSkillData.skill_id] ||
              activeSkillData.skill_id.toString();

            let timeRemaining = 0;
            let activeSkillFinishAt: number | undefined;
            if (activeSkillData.finish_date) {
              const finish = new Date(activeSkillData.finish_date).getTime();
              if (Number.isFinite(finish)) {
                activeSkillFinishAt = finish;
                timeRemaining = Math.max(0, finish - now);
              }
            }

            let queueFinishAt: number | undefined;
            for (const item of remainingQueue) {
              if (!item.finish_date) continue;
              const parsedFinish = new Date(item.finish_date).getTime();
              if (Number.isFinite(parsedFinish) && (queueFinishAt === undefined || parsedFinish > queueFinishAt)) {
                queueFinishAt = parsedFinish;
              }
            }

            const totalQueueTimeRemaining =
              queueFinishAt !== undefined ? Math.max(0, queueFinishAt - now) : 0;

            if (totalQueueTimeRemaining > 0) {
              queue.push(`Total Queue: ${formatDuration(totalQueueTimeRemaining)}`);
            }

            skillsContext = {
              activeSkill: activeSkillName,
              timeRemaining,
              queue,
              ...(activeSkillFinishAt !== undefined ? { activeSkillFinishAt } : {}),
              ...(queueFinishAt !== undefined ? { queueFinishAt } : {}),
            };
          }
        } else {
          skillsContext = {
            activeSkill: 'None',
            timeRemaining: 0,
            queue: [sortedQueue.length === 0 ? 'Skill Queue is Empty' : 'Skill Queue Completed']
          };
        }
      } catch (e) {
        logger.error(
          `Error generating hover context for skills processor for ${charId}`,
          e,
        );
        throw e;
      }

      postMessage({
        type: "ESI_DATA_UPDATE",
        payload: {
          characterId: charId,
          dataType: "skills",
          status,
          skillsContext,
        },
      });
    } else if (skillsResult?.status === "Offline") {
      postMessage({
        type: "ESI_DATA_UPDATE",
        payload: {
          characterId: charId,
          dataType: "skills",
          status: "Offline",
        },
      });
    } else {
      postMessage({
        type: "ESI_DATA_UPDATE",
        payload: {
          characterId: charId,
          dataType: "skills",
          status: "Red",
        },
      });
    }
  } catch (error) {
    logger.error(
      `ESI Worker: Error calculating skills status for ${charId}`,
      error,
    );
    postMessage({
      type: "ESI_DATA_UPDATE",
      payload: {
        characterId: charId,
        dataType: "skills",
        status: "Red",
      },
    });
    throw error;
  }
}
