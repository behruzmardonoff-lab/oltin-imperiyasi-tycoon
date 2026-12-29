import { balance, type GameState } from '@/core';
import type { SceneId } from '@/scenes';

export interface StoryQuest {
  id: string;
  order: number;
  titleUz: string;
  hintUz: string;
  targetScene: SceneId;
  targetSiteId?: string;
  completed: boolean;
}

/**
 * Derives the bankrupt startup storyline quests directly from live GameState.
 */
export function getStoryQuests(state: GameState): StoryQuest[] {
  const firstSite = state.sites[balance.startingState.openSiteId];
  const anyQuarryOpen = Object.values(state.sites).some(
    (s) => s.status === 'quarry_active',
  );
  const allQuarriesOpen = Object.values(state.sites).every(
    (s) => s.status === 'quarry_active',
  );

  return [
    {
      id: 'q1_repair_cutting',
      order: 1,
      titleUz: `1-topshiriq: Bazadagi kesish dastgohini ta'mirlang ($${balance.stations.coreCutting.repairCost})`,
      hintUz: '1. Baza → Kern Kesish Sexi',
      targetScene: 'processing_base',
      completed: !state.coreCutting.broken,
    },
    {
      id: 'q2_repair_crushing',
      order: 2,
      titleUz: `2-topshiriq: 2-bosqichli maydalash sexini ta'mirlang ($${balance.stations.crushing.repairCost})`,
      hintUz: '1. Baza → Jag‘li maydalagich + Pulverizator',
      targetScene: 'processing_base',
      completed: !state.crushing.broken,
    },
    {
      id: 'q3_survey_site1',
      order: 3,
      titleUz: '3-topshiriq: Qizilqum Chekkasida geologik razvedka boshlang',
      hintUz: 'Xarita → Qizilqum Chekkasi',
      targetScene: 'field_site',
      targetSiteId: balance.startingState.openSiteId,
      completed:
        firstSite.status !== 'locked' && firstSite.status !== 'purchased',
    },
    {
      id: 'q4_drill_site1',
      order: 4,
      titleUz: "4-topshiriq: Burg'ulash uskunasini uchastkaga biriktiring",
      hintUz: "Qizilqum Chekkasi → Uskuna biriktirish",
      targetScene: 'field_site',
      targetSiteId: balance.startingState.openSiteId,
      completed:
        firstSite.drilledMeters > 0 ||
        firstSite.assignedRigCount > 0 ||
        firstSite.status === 'assay_pending' ||
        firstSite.status === 'quarry_active',
    },
    {
      id: 'q5_first_assay',
      order: 5,
      titleUz: '5-topshiriq: Laboratoriyada birinchi oltin tahlilini oling',
      hintUz: '2. Laboratoriya → Tashqi shartnoma',
      targetScene: 'laboratory',
      completed: state.laboratory.reports.length > 0,
    },
    {
      id: 'q6_open_quarry',
      order: 6,
      titleUz: '6-topshiriq: Birinchi Oltin Karyerini oching (+$/s)',
      hintUz: 'Qizilqum Chekkasi → Karer ochish',
      targetScene: 'field_site',
      targetSiteId: balance.startingState.openSiteId,
      completed: anyQuarryOpen,
    },
    {
      id: 'q7_buy_own_lab',
      order: 7,
      titleUz: '7-topshiriq: Shaxsiy Assay Laboratoriyasini sotib oling',
      hintUz: '2. Laboratoriya → Bepul tahlil',
      targetScene: 'laboratory',
      completed: state.laboratory.ownLab.owned,
    },
    {
      id: 'q8_empire',
      order: 8,
      titleUz: '8-topshiriq: Barcha 6 ta konda Oltin Karyeri oching',
      hintUz: 'Xarita → Oltin Imperiyasi',
      targetScene: 'world_map',
      completed: allQuarriesOpen,
    },
  ];
}

export function getActiveQuest(state: GameState): StoryQuest {
  const quests = getStoryQuests(state);
  return quests.find((q) => !q.completed) ?? quests[quests.length - 1];
}
