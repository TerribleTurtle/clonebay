import type { EsiCharacterSkillsResponse, EsiSkillQueue } from "../schemas/esi";

export function calculateTotalSp(
  totalSp: number | undefined,
  skillsData: EsiSkillQueue[] | undefined,
  nowMs: number,
  characterSkills?: EsiCharacterSkillsResponse['skills']
): number | undefined {
  if (totalSp === undefined || !skillsData || !Number.isFinite(nowMs)) return totalSp;

  const recordedSkillSp = new Map<number, number>();
  if (characterSkills) {
    for (const skill of characterSkills) {
      if (skill.skillpoints_in_skill !== undefined && Number.isFinite(skill.skillpoints_in_skill)) {
        recordedSkillSp.set(skill.skill_id, skill.skillpoints_in_skill);
      }
    }
  }

  const maxProjectedBySkill = new Map<number, number>();
  const fallbackBaselineBySkill = new Map<number, number>();

  for (const entry of skillsData) {
    if (
      !entry.start_date ||
      !entry.finish_date ||
      entry.training_start_sp === undefined ||
      entry.level_end_sp === undefined
    ) {
      continue;
    }

    const start = new Date(entry.start_date).getTime();
    const finish = new Date(entry.finish_date).getTime();
    const durationMs = finish - start;
    if (!Number.isFinite(start) || !Number.isFinite(finish) || durationMs <= 0) {
      continue;
    }

    if (nowMs < start) {
      continue;
    }

    let projectedSp: number;
    if (nowMs >= finish) {
      projectedSp = entry.level_end_sp;
    } else {
      const elapsedMs = nowMs - start;
      const spToTrain = Math.max(0, entry.level_end_sp - entry.training_start_sp);
      projectedSp = entry.training_start_sp + Math.floor((elapsedMs * spToTrain) / durationMs);
    }

    const prevProjected = maxProjectedBySkill.get(entry.skill_id);
    if (prevProjected === undefined || projectedSp > prevProjected) {
      maxProjectedBySkill.set(entry.skill_id, projectedSp);
    }

    const prevFallback = fallbackBaselineBySkill.get(entry.skill_id);
    if (prevFallback === undefined || entry.training_start_sp < prevFallback) {
      fallbackBaselineBySkill.set(entry.skill_id, entry.training_start_sp);
    }
  }

  let additionalSp = 0;
  for (const [skillId, maxProjectedSp] of maxProjectedBySkill.entries()) {
    const baselineSp =
      characterSkills !== undefined
        ? (recordedSkillSp.get(skillId) ?? 0)
        : (fallbackBaselineBySkill.get(skillId) ?? 0);
    additionalSp += Math.max(0, maxProjectedSp - baselineSp);
  }

  return totalSp + additionalSp;
}
