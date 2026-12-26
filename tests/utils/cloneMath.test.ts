import { describe, it, expect } from 'vitest';
import {
  INFOMORPH_PSYCHOLOGY_SKILL_ID,
  ADVANCED_INFOMORPH_PSYCHOLOGY_SKILL_ID,
  ELITE_INFOMORPH_PSYCHOLOGY_SKILL_ID,
  calculateMaxClones,
} from '../../src/utils/cloneMath';
import type { EsiCharacterSkillsResponse } from '../../src/schemas/esi';

describe('calculateMaxClones', () => {
  it('uses authentic EVE SDE Infomorph Psychology skill IDs', () => {
    expect(INFOMORPH_PSYCHOLOGY_SKILL_ID).toBe(24242);
    expect(ADVANCED_INFOMORPH_PSYCHOLOGY_SKILL_ID).toBe(33407);
    expect(ELITE_INFOMORPH_PSYCHOLOGY_SKILL_ID).toBe(73910);
  });

  it('sums active levels of Infomorph, Advanced, and Elite Infomorph Psychology', () => {
    const skills: EsiCharacterSkillsResponse['skills'] = [
      { skill_id: 24242, active_skill_level: 5, trained_skill_level: 5, skillpoints_in_skill: 256000 },
      { skill_id: 33407, active_skill_level: 4, trained_skill_level: 4, skillpoints_in_skill: 226275 },
      { skill_id: 73910, active_skill_level: 2, trained_skill_level: 2, skillpoints_in_skill: 14143 },
    ];

    expect(calculateMaxClones(skills, 3)).toBe(11);
  });

  it('ignores deprecated/incorrect skill IDs 164 and 24063', () => {
    const skills: EsiCharacterSkillsResponse['skills'] = [
      { skill_id: 164, active_skill_level: 5, trained_skill_level: 5, skillpoints_in_skill: 256000 },
      { skill_id: 24063, active_skill_level: 5, trained_skill_level: 5, skillpoints_in_skill: 1280000 },
    ];

    expect(calculateMaxClones(skills, 0)).toBe(0);
  });

  it('never returns less than currentClonesCount when skills are present', () => {
    const skills: EsiCharacterSkillsResponse['skills'] = [
      { skill_id: 24242, active_skill_level: 2, trained_skill_level: 2, skillpoints_in_skill: 1415 },
    ];

    expect(calculateMaxClones(skills, 4)).toBe(4);
  });

  it('returns 0 when skillsData is undefined', () => {
    expect(calculateMaxClones(undefined, 2)).toBe(0);
  });
});
