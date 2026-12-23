import { WOW_GOLD_FARMING_METHODS, WOW_GOLD_LEVEL_SUGGESTIONS, WOW_GOLD_OTHER_TIPS, WOW_GOLD_SHAMAN_GUIDANCE, WOW_GOLD_MAGE_GUIDANCE, WOW_GOLD_PALADIN_GUIDANCE, WOW_GOLD_PALADIN_LEVEL_SUGGESTIONS, WOW_GOLD_HUNTER_GUIDANCE, WOW_GOLD_HUNTER_LEVEL_SUGGESTIONS } from '../data/games/wow-forever-gold-farming.js';

const COMPANION_TABS = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'];
const CLASS_GUIDE_TABS = new Set(['combat', 'dungeons']);
const COMPANION_TAB_LABELS = { overview: 'Overview', stats: 'Stats', talents: 'Talents', combat: 'Combat', gear: 'Weapons & Gear', leveling: 'Leveling', dungeons: 'Dungeons', professions: 'Professions', 'gold-farming': 'Gold Farming' };
const COMPANION_STORAGE_PREFIX = 'bm-wow-leveling-companion-v1:';
export const WARRIOR_CHECKLIST_STORAGE_KEY = 'bm-warrior-leveling-checklist-v1';
export const SHAMAN_CHECKLIST_STORAGE_KEY = 'bm-shaman-leveling-checklist-v1';
export const MAGE_CHECKLIST_STORAGE_KEY = 'bm-mage-leveling-checklist-v1';
export const PALADIN_CHECKLIST_STORAGE_KEY = 'bm-paladin-leveling-checklist-v1';
export const HUNTER_CHECKLIST_STORAGE_KEY = 'bm-hunter-leveling-checklist-v1';
export const ROGUE_CHECKLIST_STORAGE_KEY = 'bm-rogue-leveling-checklist-v1';
const WARRIOR_CHECKLIST_CATEGORIES = ['class-quest', 'ability', 'talent', 'equipment', 'dungeon'];
export const WARRIOR_DUNGEON_PROGRESS_STORAGE_KEY = 'bm-warrior-dungeon-prep-v1';
export const SHAMAN_DUNGEON_PROGRESS_STORAGE_KEY = 'bm-shaman-dungeon-prep-v1';
export const MAGE_DUNGEON_PROGRESS_STORAGE_KEY = 'bm-mage-dungeon-prep-v1';
export const PALADIN_DUNGEON_PROGRESS_STORAGE_KEY = 'bm-paladin-dungeon-prep-v1';
export const HUNTER_DUNGEON_PROGRESS_STORAGE_KEY = 'bm-hunter-dungeon-prep-v1';
export const ROGUE_DUNGEON_PROGRESS_STORAGE_KEY = 'bm-rogue-dungeon-prep-v1';

// Keep the initial Shaman markup and its interactive rerenders on one data projection.
export function buildShamanGuideData({ classRecord, wowData = {}, clientData = null, dungeonPreparation = null, loadStatus = 'ready' } = {}) {
  const resourceStatus = key => loadStatus !== 'ready'
    ? loadStatus
    : Object.hasOwn(wowData, key) && wowData[key] != null ? 'ready' : 'error';
  return {
    classRecord,
    guide: classRecord?.starterGuide,
    sources: wowData.sources || [],
    talentClass: clientData?.classes?.find(record => record.id === 'shaman'),
    shamanGuide: wowData.shamanGuide,
    shamanLeveling: wowData.shamanLeveling,
    shamanCombat: wowData.shamanCombat,
    shamanCombatStatus: resourceStatus('shamanCombat'),
    shamanEquipment: wowData.shamanEquipment,
    shamanProfessions: wowData.shamanProfessions,
    shamanProfessionsStatus: resourceStatus('shamanProfessions'),
    dungeons: [...(wowData.dungeons || []), ...(dungeonPreparation?.dungeons || [])],
    dungeonIndex: wowData.warriorLeveling?.dungeons || [],
    dungeonPreparation,
    combatCatalog: clientData,
    raceCombinations: wowData.raceCombinations,
    zones: wowData.zones
  };
}

function companionStorageKey(classId, specializationId = '') {
  return classId === 'shaman' && specializationId
    ? `${COMPANION_STORAGE_PREFIX}${classId}:${specializationId}`
    : `${COMPANION_STORAGE_PREFIX}${classId}`;
}

function tabsForClass(classId) {
  return COMPANION_TABS.filter(tab => !CLASS_GUIDE_TABS.has(tab) || ['warrior', 'shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(classId));
}

function checklistStorageKey(classId = 'warrior') {
  return classId === 'shaman' ? SHAMAN_CHECKLIST_STORAGE_KEY : classId === 'mage' ? MAGE_CHECKLIST_STORAGE_KEY : classId === 'paladin' ? PALADIN_CHECKLIST_STORAGE_KEY : classId === 'hunter' ? HUNTER_CHECKLIST_STORAGE_KEY : classId === 'rogue' ? ROGUE_CHECKLIST_STORAGE_KEY : WARRIOR_CHECKLIST_STORAGE_KEY;
}

export function loadWarriorChecklistProgress(storage, classId = 'warrior') {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(checklistStorageKey(classId)) || '[]');
    return Array.isArray(value) ? value.filter(id => typeof id === 'string') : [];
  } catch { return []; }
}

export function saveWarriorChecklistProgress(progress, storage, classId = 'warrior') {
  try {
    (storage ?? globalThis.localStorage)?.setItem(checklistStorageKey(classId), JSON.stringify([...new Set(progress.filter(id => typeof id === 'string'))]));
    return true;
  } catch { return false; }
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function validLevel(value, fallback = 1) {
  const level = Number(value);
  return Number.isFinite(level) ? Math.max(1, Math.min(60, Math.round(level))) : fallback;
}

function specIds(specializations = []) {
  return specializations.map(spec => spec.id).filter(id => typeof id === 'string' && id);
}

export function normalizeCompanionState(classId, state = {}, specializations = []) {
  const ids = specIds(specializations);
  const fallbackSpec = ids[0] || '';
  return {
    classId: typeof classId === 'string' ? classId : '',
    level: validLevel(state.level ?? state.currentLevel, 1),
    specializationId: ids.includes(state.specializationId) ? state.specializationId : fallbackSpec,
    tab: tabsForClass(classId).includes(state.tab) ? state.tab : 'overview',
    selectedTalentId: typeof state.selectedTalentId === 'string' ? state.selectedTalentId : '',
    faction: state.faction === 'Horde' ? 'Horde' : 'Alliance'
  };
}

export function updateCompanionState(classId, state, change, specializations = []) {
  return normalizeCompanionState(classId, { ...state, ...change }, specializations);
}

export function changeCompanionSpecialization(state, specializationId, specializations = [], storage) {
  if (state.classId !== 'shaman' || specializationId === state.specializationId) {
    return updateCompanionState(state.classId, state, { specializationId }, specializations);
  }
  const selected = loadCompanionState(state.classId, { ...state, specializationId }, specializations, storage, false);
  return { ...selected, level: state.level, faction: state.faction, tab: state.tab };
}

export function loadCompanionState(classId, fallback = {}, specializations = [], storage, preferRememberedSpecialization = true) {
  let initial = normalizeCompanionState(classId, fallback, specializations);
  try {
    const store = storage ?? globalThis.localStorage;
    const baseKey = companionStorageKey(classId);
    const baseValue = classId === 'shaman' ? store?.getItem(baseKey) : null;
    const baseState = JSON.parse(baseValue || 'null');
    if (classId === 'shaman' && preferRememberedSpecialization && specIds(specializations).includes(baseState?.specializationId)) {
      initial = normalizeCompanionState(classId, { ...initial, specializationId: baseState.specializationId }, specializations);
    }
    const specializationValue = store?.getItem(companionStorageKey(classId, initial.specializationId));
    const savedValue = specializationValue || (classId === 'shaman' && (!baseState || baseState.specializationId === initial.specializationId) ? baseValue : null)
      || (classId !== 'shaman' ? store?.getItem(baseKey) : null);
    const saved = JSON.parse(savedValue || 'null');
    if (!saved || typeof saved !== 'object') return initial;
    return normalizeCompanionState(classId, { ...initial, ...saved }, specializations);
  } catch {
    return initial;
  }
}

export function saveCompanionState(state, storage) {
  try {
    const store = storage ?? globalThis.localStorage;
    if (!store?.setItem || !state?.classId) return false;
    const value = JSON.stringify({
      level: validLevel(state.level),
      specializationId: state.specializationId,
      tab: tabsForClass(state.classId).includes(state.tab) ? state.tab : 'overview',
      faction: state.faction === 'Horde' ? 'Horde' : 'Alliance',
    });
    store.setItem(companionStorageKey(state.classId, state.specializationId), value);
    if (state.classId === 'shaman') store.setItem(companionStorageKey(state.classId), value);
    return true;
  } catch {
    return false;
  }
}

function levelRange(range) {
  const values = String(range || '').match(/\d+/g)?.map(Number);
  return values?.length >= 2 ? values : null;
}

function rangesOverlap(level, minimum, maximum) {
  return Number.isFinite(Number(minimum)) && Number.isFinite(Number(maximum)) && level >= Number(minimum) && level <= Number(maximum);
}

function buildWarriorLevelingData(state, guideData, tabContent) {
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const reference = guideData.warriorLeveling || {};
  const zones = (reference.zones || []).filter(zone => zone.faction === faction || zone.faction === 'Contested' || zone.faction === 'Both');
  const currentZones = zones.filter(zone => rangesOverlap(state.level, zone.minLevel, zone.maxLevel));
  const upcomingZones = zones.filter(zone => Number(zone.minLevel) > state.level)
    .sort((left, right) => left.minLevel - right.minLevel || left.name.localeCompare(right.name)).slice(0, 4);
  const dungeons = (reference.dungeons || []).filter(dungeon => rangesOverlap(state.level, dungeon.minLevel, dungeon.maxLevel));
  // The existing Arms guide contains the shared class unlocks; specialization-only build milestones are added separately.
  const recordedMilestones = tabContent?.milestones?.length
    ? tabContent.milestones
    : guideData.classRecord?.specializationGuides?.arms?.sections?.leveling?.milestones || [];
  const milestones = recordedMilestones.filter(milestone => Number.isFinite(Number(milestone.level)));
  const specializationGuidance = reference.specializationGuidance?.[state.specializationId] || null;
  const specializationMilestones = reference.specializationMilestones?.[state.specializationId] || [];
  const questMilestones = (reference.questMilestones || []).filter(item =>
    (item.faction === faction || item.faction === 'Both')
    && (!item.specializations || item.specializations.includes(state.specializationId))
    && !(reference.classQuests || []).some(quest => (quest.id === item.id || quest.checklistId === item.id)
      && quest.specializations && !quest.specializations.includes(state.specializationId))
  );
  const classQuests = (reference.classQuests || []).filter(item =>
    item.factions?.includes(faction)
    && (!item.specializations || item.specializations.includes(state.specializationId))
  );
  const unknownNames = [...new Set((tabContent?.zones?.[faction] || []).filter(name => !(reference.zones || []).some(zone => zone.name === name)))];
  return {
    faction,
    level: state.level,
    specializationId: state.specializationId,
    specializationGuidance,
    specializationMilestones,
    preparationTips: reference.preparationTips || null,
    questMilestones,
    classQuests,
    currentZones,
    upcomingZones,
    dungeons,
    milestones,
    checklistTasks: buildWarriorChecklistTasks(milestones, reference, faction, state.specializationId, specializationMilestones, questMilestones, classQuests),
    unknownNames,
    sourceIds: [...new Set([...(reference.sourceIds || []), ...(reference.dungeonSourceIds || []), ...(specializationGuidance?.sourceIds || []), ...(reference.preparationTips?.sourceIds || []), ...specializationMilestones.flatMap(item => item.sourceIds || []), ...questMilestones.flatMap(item => item.sourceIds || []), ...classQuests.flatMap(item => item.sourceIds || [])])]
  };
}

function buildShamanLevelingData(state, guideData) {
  const reference = guideData.shamanLeveling || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const routes = (reference.routes || []).filter(route => route.factions.includes(faction));
  const currentZones = routes.filter(route => rangesOverlap(state.level, route.minLevel, route.maxLevel))
    .map(route => ({ name: route.zones.length === 1 ? route.zones[0] : 'Zones in this level band', zones: [...route.zones], minLevel: route.minLevel, maxLevel: route.maxLevel, faction, description: route.note }));
  const upcomingZones = routes.filter(route => route.minLevel > state.level)
    .sort((a, b) => a.minLevel - b.minLevel).slice(0, 3)
    .map(route => ({ name: route.zones.length === 1 ? route.zones[0] : 'Zones in this level band', zones: [...route.zones], minLevel: route.minLevel, maxLevel: route.maxLevel, faction, description: route.note }));
  const classQuests = (reference.classQuests || []).filter(quest => quest.factions.includes(faction));
  const questsForFaction = classQuests.map(quest => ({
    id: quest.checklistId, checklistId: quest.checklistId, requiredLevel: quest.requiredLevel,
    title: quest.name, objectives: quest.objectives, rewards: quest.rewards,
    startingNpc: quest.startingNpc, location: quest.location,
    prerequisites: quest.prerequisites, groupRequirement: quest.groupRequirement,
    recommendedCompletionLevel: quest.recommendedCompletionLevel,
    recommendedCompletionNote: quest.recommendedCompletionNote,
    routeOptions: (quest.routeOptions || []).filter(route =>
      route.faction ? route.faction === faction
        : route.location?.includes(faction) || route.location?.includes('Alliance / Horde')
    ), sourceIds: quest.sourceIds,
    steps: quest.steps || [],
    rewardsEquipmentIds: quest.rewardsEquipmentIds, dungeonIds: quest.dungeonIds,
    dungeonNames: quest.dungeonNames, combatIds: quest.combatIds,
    specializations: ['elemental', 'enhancement', 'restoration']
  }));
  const classRecord = guideData.classRecord || {};
  const specializationGuidance = reference.specializationGuidance?.[state.specializationId] || null;
  const milestones = (reference.milestones || []).filter(item =>
    (!item.factions || item.factions.includes(faction))
    && (!item.specializations || item.specializations.includes(state.specializationId))
  );
  const dungeons = (reference.dungeons || []).map(record => {
    const dungeon = (guideData.dungeons || []).find(item => item.id === record.id);
    return dungeon ? { ...dungeon, minLevel: record.minLevel ?? dungeon.minLevel, maxLevel: record.maxLevel ?? dungeon.maxLevel } : null;
  }).filter(dungeon => dungeon && rangesOverlap(state.level, dungeon.minLevel, dungeon.maxLevel));
  const specialization = classRecord.specializations?.find(item => item.id === state.specializationId)?.name || state.specializationId;
  const levelBand = (reference.levelBands || []).find(band => state.level >= band.minLevel && state.level <= band.maxLevel) || null;
  const bandGuidance = levelBand?.specializations?.[state.specializationId] || null;
  const equipmentRecords = guideData.shamanEquipment?.items || [];
  const recommendation = bandGuidance ? {
    ...bandGuidance,
    quests: (bandGuidance.questIds || []).map(id => classQuests.find(quest => quest.id === id && quest.factions.includes(faction))).filter(Boolean),
    equipment: (bandGuidance.equipmentIds || []).map(id => equipmentRecords.find(item => item.id === id)).filter(item => item && item.specializations?.includes(state.specializationId) && (!item.faction || item.faction === faction)),
    dungeons: (bandGuidance.dungeonIds || []).map(id => (reference.dungeons || []).find(item => item.id === id && item.factions.includes(faction))).filter(Boolean).map(record => {
      const found = (guideData.dungeons || []).find(item => item.id === record.id);
      return found ? { ...found, minLevel: record.minLevel ?? found.minLevel, maxLevel: record.maxLevel ?? found.maxLevel } : null;
    }).filter(Boolean)
  } : null;
  const equipmentQuestReferences = guideData.shamanEquipment?.questReferences || [];
  const routeStops = (reference.routeStops || []).filter(stop => stop.factions.includes(faction) && rangesOverlap(state.level, stop.minLevel, stop.maxLevel)).map(stop => ({
    ...stop,
    classQuests: (stop.classQuestIds || []).map(id => classQuests.find(quest => quest.id === id && quest.factions.includes(faction))).filter(Boolean),
    quests: (stop.questReferenceIds || []).map(id => equipmentQuestReferences.find(quest => quest.id === id && (!quest.faction || quest.faction === faction))).filter(Boolean),
    equipment: (stop.equipmentIds || []).map(id => equipmentRecords.find(item => item.id === id)).filter(item => item && (!item.faction || item.faction === faction)),
    dungeons: (stop.dungeonIds || []).map(id => (guideData.dungeons || []).find(item => item.id === id) || (reference.dungeons || []).find(item => item.id === id)).filter(Boolean)
  }));
  const upcomingRouteStops = (reference.routeStops || []).filter(stop => stop.factions.includes(faction) && stop.minLevel > state.level)
    .sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name)).slice(0, 4);
  const checklistTasks = questsForFaction.map(quest => ({
    id: quest.checklistId, level: Number(quest.requiredLevel), category: 'class-quest',
    title: `Level ${quest.requiredLevel} · Quest completed: ${quest.title}`, text: 'Mark this only after completing the quest in game; reaching its level requirement does not complete it.',
    classQuest: quest
  }));
  for (const quest of questsForFaction) {
    for (const step of quest.steps) checklistTasks.push({
      id: `${quest.checklistId}:step:${step.id}`, level: Number(quest.requiredLevel),
      category: 'class-quest', title: `${quest.title} · ${step.label}`, text: step.objective,
      classQuestStep: true, totemQuest: Boolean(quest.combatIds?.length)
    });
  }
  for (const milestone of milestones) checklistTasks.push({
    id: milestone.id, level: milestone.level, category: milestone.category || 'ability',
    title: `Level ${milestone.level} · ${milestone.title}`, text: milestone.text
  });
  for (const dungeon of reference.dungeons || []) {
    if (!dungeon.factions.includes(faction)) continue;
    const found = (guideData.dungeons || []).find(item => item.id === dungeon.id);
    if (found) checklistTasks.push({
      id: `shaman-dungeon-${dungeon.id}`, level: dungeon.minLevel ?? found.minLevel,
      maxLevel: dungeon.maxLevel ?? found.maxLevel, category: 'dungeon', title: found.name,
      text: dungeon.questIds?.length ? `Includes the Shaman quest ${dungeon.questIds.join(', ')}.` : `Dungeon opportunity for levels ${dungeon.minLevel ?? found.minLevel}–${dungeon.maxLevel ?? found.maxLevel}.`
    });
  }
  const sourceIds = [...new Set([
    ...(reference.sourceIds || []), ...classQuests.flatMap(quest => quest.sourceIds || []),
    ...milestones.flatMap(item => item.sourceIds || []), ...(specializationGuidance?.sourceIds || [])
  ])];
  return {
    className: 'Shaman', faction, level: state.level, specializationId: state.specializationId,
    specializationName: specialization, specializationGuidance, levelBand, levelBandGuidance: recommendation, specializationMilestones: [],
    preparationTips: reference.preparationTips, questMilestones: [], classQuests: questsForFaction,
    currentZones, upcomingZones, routeStops, upcomingRouteStops, dungeons, milestones, checklistTasks, unknownNames: [],
    questCoverageNote: reference.questCoverageNote, sourceIds
  };
}

function buildMageLevelingData(state, guideData) {
  const reference = guideData.mageLeveling || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const zoneIndex = guideData.warriorLeveling || {};
  const zones = (zoneIndex.zones || []).filter(zone => zone.faction === faction || zone.faction === 'Contested' || zone.faction === 'Both');
  const currentZones = zones.filter(zone => rangesOverlap(state.level, zone.minLevel, zone.maxLevel));
  const upcomingZones = zones.filter(zone => Number(zone.minLevel) > state.level)
    .sort((left, right) => left.minLevel - right.minLevel || left.name.localeCompare(right.name)).slice(0, 4);
  const dungeonRecords = zoneIndex.dungeons || [];
  const dungeons = dungeonRecords.filter(dungeon => rangesOverlap(state.level, dungeon.minLevel, dungeon.maxLevel)).map(dungeon => {
    const full = (guideData.dungeons || []).find(item => normalizeDungeonName(item.name) === normalizeDungeonName(dungeon.name));
    return { ...dungeon, id: full?.id, name: full?.name || dungeon.name, href: full?.id ? `#game/world-of-warcraft/dungeons/${full.id}` : '' };
  });
  const specializationGuidance = reference.specializationGuidance?.[state.specializationId] || null;
  const classQuests = (reference.classQuests || []).filter(quest => quest.factions?.includes(faction));
  const checklistTasks = classQuests.map(quest => ({
    id: quest.checklistId || quest.id,
    level: Number(quest.requiredLevel),
    category: 'class-quest',
    title: `Level ${quest.requiredLevel} · ${quest.title}`,
    text: quest.recommendedCompletionNote || quest.objectives,
    classQuest: quest
  }));
  const level = Number(state.level);
  const equipment = (guideData.mageEquipment?.items || []).filter(item => item.specializations?.includes(state.specializationId)
    && (!item.faction || item.faction === faction));
  const inBracket = item => {
    if (item.availabilityLevel === 60 && level === 60) return true;
    const range = String(item.recommendationBracket || '').match(/(\d+)\s*[–-]\s*(\d+)/);
    return range ? level >= Number(range[1]) && level <= Number(range[2]) : false;
  };
  const availableGear = equipment.filter(item => inBracket(item) && (!Number.isFinite(item.availabilityLevel) || item.availabilityLevel <= level));
  const gearUpgrades = availableGear
    .sort((left, right) => (right.availabilityLevel || 0) - (left.availabilityLevel || 0) || left.name.localeCompare(right.name)).slice(0, 4);
  const specializationName = guideData.classRecord?.specializations?.find(spec => spec.id === state.specializationId)?.name || state.specializationId;
  return {
    className: 'Mage', faction, level, specializationId: state.specializationId, specializationName,
    specializationGuidance, preparationTips: reference.preparationTips,
    classQuests, currentZones, upcomingZones, dungeons, gearUpgrades,
    zoneRecommendationNote: reference.zoneRecommendationNote,
    checklistTasks,
    milestones: [], questMilestones: [], specializationMilestones: [], unknownNames: [], routeStops: [], upcomingRouteStops: [],
    sourceIds: [...new Set([...(reference.sourceIds || []), ...(reference.zoneSourceIds || []), ...(reference.dungeonSourceIds || []), ...(specializationGuidance?.sourceIds || []), ...(reference.preparationTips?.sourceIds || []), ...classQuests.flatMap(quest => quest.sourceIds || []), ...gearUpgrades.flatMap(item => item.sourceIds || [])])]
  };
}

function buildPaladinLevelingData(state, guideData) {
  const reference = guideData.paladinLeveling || {};
  const zoneIndex = guideData.warriorLeveling || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const zones = (zoneIndex.zones || []).filter(zone => zone.faction === faction || zone.faction === 'Contested' || zone.faction === 'Both');
  const currentZones = zones.filter(zone => rangesOverlap(state.level, zone.minLevel, zone.maxLevel));
  const upcomingZones = zones.filter(zone => Number(zone.minLevel) > state.level)
    .sort((left, right) => left.minLevel - right.minLevel || left.name.localeCompare(right.name)).slice(0, 4);
  const dungeons = (zoneIndex.dungeons || []).filter(dungeon => rangesOverlap(state.level, dungeon.minLevel, dungeon.maxLevel));
  const classQuests = (reference.classQuests || []).filter(quest => quest.factions?.includes(faction));
  const checklistTasks = classQuests.map(quest => ({
    id: quest.checklistId || quest.id,
    level: Number(quest.requiredLevel),
    category: 'class-quest',
    title: `Level ${quest.requiredLevel} · ${quest.title}`,
    text: quest.recommendedCompletionNote || quest.objectives,
    classQuest: quest
  }));
  const specializationGuidance = reference.specializationGuidance?.[state.specializationId] || null;
  const level = Number(state.level);
  const levelBand = (reference.levelBands || []).find(band => level >= band.minLevel && level <= band.maxLevel) || null;
  const levelBandGuidance = levelBand?.specializations?.[state.specializationId] || null;
  const specializationName = guideData.classRecord?.specializations?.find(spec => spec.id === state.specializationId)?.name || state.specializationId;
  return {
    className: 'Paladin', faction, level, specializationId: state.specializationId, specializationName,
    specializationGuidance, levelBand, levelBandGuidance, preparationTips: reference.preparationTips,
    classQuests, currentZones, upcomingZones, dungeons, checklistTasks,
    milestones: [], questMilestones: [], specializationMilestones: [], unknownNames: [], routeStops: [], upcomingRouteStops: [],
    zoneRecommendationNote: reference.zoneRecommendationNote,
    sourceIds: [...new Set([...(reference.sourceIds || []), ...(reference.zoneSourceIds || []), ...(reference.dungeonSourceIds || []), ...(specializationGuidance?.sourceIds || []), ...(levelBandGuidance?.sourceIds || []), ...(reference.preparationTips?.sourceIds || []), ...classQuests.flatMap(quest => quest.sourceIds || [])])]
  };
}

function buildHunterLevelingData(state, guideData) {
  const reference = guideData.hunterLeveling || {};
  const zoneIndex = guideData.warriorLeveling || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const level = Number(state.level);
  const zones = (zoneIndex.zones || []).filter(zone => zone.faction === faction || zone.faction === 'Contested' || zone.faction === 'Both');
  const currentZones = zones.filter(zone => rangesOverlap(level, zone.minLevel, zone.maxLevel));
  const upcomingZones = zones.filter(zone => Number(zone.minLevel) > level)
    .sort((left, right) => left.minLevel - right.minLevel || left.name.localeCompare(right.name)).slice(0, 4);
  const dungeons = (zoneIndex.dungeons || []).filter(dungeon => rangesOverlap(level, dungeon.minLevel, dungeon.maxLevel)).map(dungeon => {
    const full = (guideData.dungeons || []).find(item => normalizeDungeonName(item.name) === normalizeDungeonName(dungeon.name));
    return { ...dungeon, id: full?.id, name: full?.name || dungeon.name, href: full?.id ? `#game/world-of-warcraft/dungeons/${full.id}` : '' };
  });
  const classQuests = (reference.classQuests || []).filter(quest => quest.factions?.includes(faction)
    && (!quest.specializations || quest.specializations.includes(state.specializationId)))
    .map(quest => ({ ...quest, routeOptions: (quest.routeOptions || []).filter(route => !route.faction || route.faction === 'Both' || route.faction === faction) }));
  const checklistTasks = classQuests.flatMap(quest => [
    { id: quest.checklistId || quest.id, level: Number(quest.requiredLevel), category: 'class-quest', title: `Level ${quest.requiredLevel} · ${quest.title}`, text: quest.recommendedCompletionNote || quest.objectives, classQuest: quest },
    ...(quest.steps || []).map(step => ({ id: `${quest.checklistId || quest.id}:step:${step.id}`, level: Number(quest.requiredLevel), category: 'class-quest', title: `${quest.title} · ${step.label}`, text: step.objective, classQuest: quest, classQuestStep: true }))
  ]);
  const specializationGuidance = reference.specializationGuidance?.[state.specializationId] || null;
  const levelBand = (reference.levelBands || []).find(band => level >= band.minLevel && level <= band.maxLevel) || null;
  const levelBandGuidance = levelBand?.specializations?.[state.specializationId] || null;
  const specializationName = guideData.classRecord?.specializations?.find(spec => spec.id === state.specializationId)?.name || state.specializationId;
  return {
    className: 'Hunter', faction, level, specializationId: state.specializationId, specializationName,
    specializationGuidance, levelBand, levelBandGuidance, preparationTips: reference.preparationTips,
    classQuests, currentZones, upcomingZones, dungeons, checklistTasks,
    milestones: [], questMilestones: [], specializationMilestones: [], unknownNames: [], routeStops: [], upcomingRouteStops: [],
    zoneRecommendationNote: reference.zoneRecommendationNote,
    sourceIds: [...new Set([...(reference.sourceIds || []), ...(reference.zoneSourceIds || []), ...(specializationGuidance?.sourceIds || []), ...(levelBandGuidance?.sourceIds || []), ...(reference.preparationTips?.sourceIds || []), ...classQuests.flatMap(quest => quest.sourceIds || [])])]
  };
}

function buildRogueLevelingData(state, guideData) {
  const reference = guideData.rogueLeveling || {};
  const zoneIndex = guideData.warriorLeveling || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const zones = (zoneIndex.zones || []).filter(zone => zone.faction === faction || zone.faction === 'Contested' || zone.faction === 'Both');
  const currentZones = zones.filter(zone => rangesOverlap(state.level, zone.minLevel, zone.maxLevel));
  const upcomingZones = zones.filter(zone => Number(zone.minLevel) > state.level)
    .sort((left, right) => left.minLevel - right.minLevel || left.name.localeCompare(right.name)).slice(0, 4);
  const levelBand = (reference.levelBands || []).find(band => state.level >= band.minLevel && state.level <= band.maxLevel) || null;
  const levelBandGuidance = levelBand?.specializations?.[state.specializationId] || null;
  const classQuests = (reference.classQuests || []).filter(quest => quest.factions.includes(faction)
    && (!quest.specializations || quest.specializations.includes(state.specializationId)));
  const milestones = (reference.milestones || []).filter(item => item.specializations?.includes(state.specializationId));
  const checklistTasks = buildWarriorChecklistTasks([], { dungeons: [] }, faction, state.specializationId, [], [], classQuests);
  for (const item of milestones) checklistTasks.push({ id: item.id, level: item.level, category: item.category || 'ability', title: item.title, text: item.text });
  return {
    className: 'Rogue', faction, level: state.level, specializationId: state.specializationId,
    specializationName: guideData.classRecord?.specializations?.find(spec => spec.id === state.specializationId)?.name || state.specializationId,
    specializationGuidance: reference.specializationGuidance?.[state.specializationId] || null,
    levelBand, levelBandGuidance, preparationTips: reference.preparationTips,
    classQuests, currentZones, upcomingZones, dungeons: [], milestones: [], checklistTasks, unknownNames: [],
    questCoverageNote: reference.questCoverageNote,
    zoneRecommendationNote: zoneIndex.zoneRecommendationNote,
    sourceIds: [...new Set([...(reference.sourceIds || []), ...(reference.zoneSourceIds || []), ...(levelBandGuidance?.sourceIds || []), ...(reference.specializationGuidance?.[state.specializationId]?.sourceIds || []), ...(reference.preparationTips?.sourceIds || []), ...classQuests.flatMap(quest => quest.sourceIds || []), ...milestones.flatMap(item => item.sourceIds || [])])]
  };
}

function buildWarriorChecklistTasks(milestones, reference, faction = 'Alliance', specializationId = 'arms', specializationMilestones = [], questMilestones = [], classQuests = []) {
  const tasks = milestones.flatMap(item => {
    if (item.kind === 'Training and build milestone') {
      const buildMilestone = specializationMilestones.find(candidate => Number(candidate.level) === Number(item.level));
      return [
      { id: `milestone-${item.level}-equipment`, level: Number(item.level), category: 'equipment', title: `Level ${item.level} · Equipment training`, text: 'Plate Armor training and 60% mount availability.' },
      ...(specializationId === 'arms' ? [{ id: `milestone-${item.level}-talent`, level: Number(item.level), category: 'talent', title: `Level ${item.level} · ${buildMilestone?.title || 'Arms build milestone'}`, text: buildMilestone?.text || 'Mortal Strike is a milestone in the cited Arms leveling build.' }] : [])
      ];
    }
    const questDetail = item.kind === 'Class quest'
      ? questMilestones.find(candidate => Number(candidate.level) === Number(item.level))?.text
      : '';
    return [{
      id: `milestone-${item.level}-${item.kind.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      level: Number(item.level), category: item.kind === 'Class quest' ? 'class-quest'
        : item.kind.toLowerCase().includes('talent') || item.kind.toLowerCase().includes('build') ? 'talent' : 'ability',
      title: `Level ${item.level} · ${item.kind}`, text: [item.text, questDetail].filter(Boolean).join(' ')
    }];
  });
  tasks.push({ id: 'weapon-training-reminder', level: 1, category: 'equipment', title: 'Level 1+ · Keep your weapon skill trained', text: 'Compare upgrades with your equipped weapon; no level-specific weapon weights are recorded.' });
  if (specializationId === 'fury') tasks.push({ id: 'dual-wield-training', level: 20, category: 'equipment', title: 'Level 20 · Train Dual Wield', text: 'The Warrior starter guide records Dual Wield training at level 20; maintain both weapon skills afterward.' });
  tasks.push(...specializationMilestones.filter(item => !(specializationId === 'arms' && item.id === 'arms-mortal-strike')).map(item => ({
    id: `milestone-${item.id}`, level: Number(item.level), category: /talent/i.test(item.title) ? 'talent' : 'ability',
    title: `Level ${item.level} · ${item.title}`, text: item.text
  })));
  tasks.push(...questMilestones.filter(item => ![10, 30].includes(Number(item.level))).map(item => ({
    id: item.id, level: Number(item.level), category: 'class-quest', title: `Level ${item.level} · ${item.title}`, text: item.text
  })));
  for (const quest of classQuests) {
    const existing = tasks.find(task => task.id === quest.checklistId);
    if (existing) existing.classQuest = quest;
    else tasks.push({
      id: quest.checklistId || quest.id, level: Number(quest.requiredLevel), category: 'class-quest',
      title: `Level ${quest.requiredLevel} · ${quest.title}`, text: quest.objectives, classQuest: quest
    });
  }
  for (const dungeon of reference.dungeons || []) tasks.push({
    id: `dungeon-${dungeon.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    level: Number(dungeon.minLevel), maxLevel: Number(dungeon.maxLevel), category: 'dungeon', title: dungeon.name,
    text: `Recorded opportunity range: levels ${dungeon.minLevel}–${dungeon.maxLevel}.`
  });
  return tasks.filter(task => Number.isFinite(task.level) && WARRIOR_CHECKLIST_CATEGORIES.includes(task.category));
}

export function groupWarriorChecklistTasks(tasks, level, progress, filter = 'all') {
  const selected = new Set(progress);
  const groups = { available: [], upcoming: [], completed: [] };
  const nearbyDungeons = tasks.filter(task => task.category === 'dungeon' && task.maxLevel >= level);
  const dungeonIds = new Set([
    ...nearbyDungeons.filter(task => task.level <= level).map(task => task.id),
    ...nearbyDungeons.filter(task => task.level > level).sort((a, b) => a.level - b.level).slice(0, 4).map(task => task.id),
    ...tasks.filter(task => task.category === 'dungeon' && selected.has(task.id)).map(task => task.id)
  ]);
  for (const task of tasks) {
    if (filter !== 'all' && task.category !== filter) continue;
    if (task.category === 'dungeon' && !dungeonIds.has(task.id)) continue;
    if (selected.has(task.id) || (task.maxLevel != null && task.maxLevel < level) || (task.maxLevel == null && task.level < level)) {
      if (task.category !== 'dungeon' || selected.has(task.id)) groups.completed.push(task);
    }
    else if (task.level > level) groups.upcoming.push(task);
    else groups.available.push(task);
  }
  return groups;
}

export function calculateWarriorChecklistProgress(tasks, progress) {
  const completedIds = new Set(progress);
  const completed = tasks.reduce((count, task) => count + Number(completedIds.has(task.id)), 0);
  return { completed, total: tasks.length, percent: tasks.length ? Math.round(completed / tasks.length * 100) : 0 };
}

export function loadWarriorDungeonProgress(storage) {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(WARRIOR_DUNGEON_PROGRESS_STORAGE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

export function saveWarriorDungeonProgress(progress, storage) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(WARRIOR_DUNGEON_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch { return false; }
}

export function loadShamanDungeonProgress(storage) {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(SHAMAN_DUNGEON_PROGRESS_STORAGE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

export function saveShamanDungeonProgress(progress, storage) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(SHAMAN_DUNGEON_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch { return false; }
}

export function loadMageDungeonProgress(storage) {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(MAGE_DUNGEON_PROGRESS_STORAGE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

export function saveMageDungeonProgress(progress, storage) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(MAGE_DUNGEON_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch { return false; }
}

export function loadPaladinDungeonProgress(storage) {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(PALADIN_DUNGEON_PROGRESS_STORAGE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

export function savePaladinDungeonProgress(progress, storage) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(PALADIN_DUNGEON_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch { return false; }
}

export function loadHunterDungeonProgress(storage) {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(HUNTER_DUNGEON_PROGRESS_STORAGE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

export function saveHunterDungeonProgress(progress, storage) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(HUNTER_DUNGEON_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch { return false; }
}

export function loadRogueDungeonProgress(storage) {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(ROGUE_DUNGEON_PROGRESS_STORAGE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

export function saveRogueDungeonProgress(progress, storage) {
  try {
    (storage ?? globalThis.localStorage)?.setItem(ROGUE_DUNGEON_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch { return false; }
}

function normalizeDungeonName(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function buildWarriorDungeonPreparation(state, guideData = {}) {
  const pack = guideData.dungeonPreparation || {};
  const levelRecords = guideData.warriorLeveling?.dungeons || [];
  const detailedRecords = pack.dungeons || [];
  const fullRecords = guideData.dungeons || [];
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const specializationId = ['arms', 'fury', 'protection'].includes(state.specializationId) ? state.specializationId : 'arms';
  const config = pack.warriorPreparation?.specializations?.[specializationId];
  const specs = guideData.classRecord?.specializationGuides || {};
  const armsItems = specs.arms?.sections?.gear?.equipmentGuide?.items || [];
  const genericSource = guideData.sources?.find(source => source.id === 'icy-dungeons-index');
  const itemFaction = item => item.faction || String(item.acquisition || '').match(/^(Alliance|Horde) quest reward/i)?.[1] || '';
  const getRecord = dungeon => {
    const key = normalizeDungeonName(dungeon.name);
    const detail = detailedRecords.find(record => normalizeDungeonName(record.name) === key) || null;
    const full = fullRecords.find(record => normalizeDungeonName(record.name) === key
      || normalizeDungeonName(record.name) === key.replace('wetlands', '')
      || normalizeDungeonName(record.name) === key.replace('islandprison', 'prison')) || null;
    return { detail, full };
  };
  const gearFor = (dungeon, full, detail) => {
    const dungeonId = full?.id || detail?.id || normalizeDungeonName(dungeon.name);
    const aliases = [...new Set([
      normalizeDungeonName(dungeon.name), normalizeDungeonName(dungeon.name).replace(/^the/, ''),
      normalizeDungeonName(full?.name), normalizeDungeonName(full?.id), normalizeDungeonName(detail?.name),
      normalizeDungeonName(dungeonId)
    ].filter(alias => alias.length >= 6))];
    const belongsToDungeon = item => {
      if (item.dungeonId && normalizeDungeonName(item.dungeonId) === normalizeDungeonName(dungeonId)) return true;
      const acquisition = normalizeDungeonName(item.acquisition || '');
      return aliases.some(alias => acquisition.includes(alias));
    };
    const matchesProfile = item => (!item.specializations || item.specializations.includes(specializationId))
      && (!itemFaction(item) || itemFaction(item) === faction);
    const gearRecords = [
      ...(guideData.warriorEquipment?.items || []).map(item => ({ ...item, gearRecordType: 'shared' })),
      ...(specializationId === 'arms' ? armsItems.map(item => ({ ...item, gearRecordType: 'arms-guide' })) : [])
    ];
    const byId = new Map(gearRecords.map(item => [item.id, item]));
    const byName = new Map(gearRecords.map(item => [normalizeDungeonName(item.name), item]));
    const linkedItems = gearRecords.filter(item => belongsToDungeon(item) && matchesProfile(item)).map(item => {
      const boss = item.boss || String(item.acquisition || '').match(/Dropped by (.+?) in /i)?.[1] || '';
      return {
        ...item, faction: itemFaction(item) || undefined, equipmentId: item.id, boss, stats: item.attributes || [],
        specializations: item.specializations || ['arms', 'fury', 'protection']
      };
    });
    const linkedIds = new Set(linkedItems.map(item => item.id));
    const configuredItems = (pack.warriorPreparation?.equipmentDrops || []).filter(item =>
      normalizeDungeonName(item.dungeon) === normalizeDungeonName(dungeon.name)
        || (dungeon.name === 'Alcaz Island Prison' && normalizeDungeonName(item.dungeon) === 'alcazprison'));
    for (const drop of configuredItems) {
      const record = byId.get(drop.id) || byName.get(normalizeDungeonName(drop.name));
      if (record) {
        if (linkedIds.has(record.id) || !matchesProfile(record)) continue;
        linkedItems.push({ ...record, equipmentId: record.id, boss: drop.boss, stats: record.attributes || drop.stats || [], specializations: record.specializations || drop.specializations });
        linkedIds.add(record.id);
        continue;
      }
      if (!drop.specializations?.includes(specializationId) || (drop.faction && drop.faction !== faction)) continue;
      linkedItems.push({ ...drop, equipmentId: null, boss: drop.boss, acquisition: `Dropped by ${drop.boss} in ${drop.dungeon}.`, stats: drop.stats || [] });
    }
    return linkedItems;
  };
  const records = levelRecords.map(dungeon => {
    const { detail, full } = getRecord(dungeon);
    const quests = (detail?.quests || []).filter(quest => quest.factions?.includes(faction));
    for (const quest of guideData.warriorLeveling?.classQuests || []) {
      if (!quest.factions?.includes(faction) || (quest.specializations && !quest.specializations.includes(specializationId))
        || !quest.dungeonIds?.some(id => normalizeDungeonName(id) === normalizeDungeonName(dungeon.name))) continue;
      quests.push({
        id: quest.id, classQuestId: quest.id, name: quest.title, npc: quest.startingNpc, where: quest.location,
        min: quest.requiredLevel, factions: quest.factions, kind: 'class', stage: 'CLASS QUEST REQUIRING INSTANCE PARTICIPATION',
        outside: quest.prerequisites?.join('; '), unlock: quest.objectives, rewards: quest.rewards?.join('; '), sourceIds: quest.sourceIds
      });
    }
    const equipment = gearFor(dungeon, full, detail);
    const bosses = [...new Set(equipment.map(item => item.boss).filter(Boolean))];
    const sourceIds = [...new Set([
      genericSource?.id,
      full?.sourceId,
      dungeon.sourceId,
      ...(config?.sourceIds || []),
      ...equipment.flatMap(item => item.sourceIds || (item.sourceId ? [item.sourceId] : [])),
      ...quests.flatMap(quest => quest.sourceIds || [])
    ].filter(Boolean))];
    return {
      ...dungeon, id: detail?.id || full?.id || normalizeDungeonName(dungeon.name), detail, full, quests, equipment, bosses, sourceIds,
      levelRange: `${dungeon.minLevel}–${dungeon.maxLevel}`,
      withinRange: state.level >= dungeon.minLevel && state.level <= dungeon.maxLevel,
      location: detail?.zone || full?.location || dungeon.location || '',
      entrance: detail?.entrance || '',
      note: detail?.warnings || ''
    };
  });
  const available = records.filter(dungeon => dungeon.withinRange)
    .sort((left, right) => left.minLevel - right.minLevel || left.name.localeCompare(right.name));
  const comingUp = records.filter(dungeon => dungeon.minLevel > state.level)
    .sort((left, right) => left.minLevel - right.minLevel || left.name.localeCompare(right.name)).slice(0, 3);
  return {
    level: state.level, faction, specializationId, specializationName: guideData.classRecord?.specializations?.find(spec => spec.id === specializationId)?.name || specializationId,
    preparation: config ? {
      ...config,
      advice: specializationId === 'protection'
        ? state.level < 14
          ? 'Before level 14, use your strongest current two-handed weapon while you build toward Revenge. Complete the level 10 class quest, train Taunt and Sunder Armor, and check your weapon skill before the run.'
          : 'Bring a one-handed weapon and shield. Keep Revenge, Taunt, and Sunder Armor ready; use Shield Block when trained against heavy melee pressure, and recover loose enemies with Taunt before rebuilding threat.'
        : config.advice
    } : null,
    available, comingUp, sourceIds: config?.sourceIds || [],
    allDungeonCount: records.length
  };
}

export function buildShamanDungeonPreparation(state, guideData = {}) {
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const specializationId = ['elemental', 'enhancement', 'restoration'].includes(state.specializationId) ? state.specializationId : 'enhancement';
  const equipment = guideData.shamanEquipment?.items || [];
  const questReferences = guideData.shamanEquipment?.questReferences || [];
  const records = (guideData.shamanLeveling?.dungeons || []).filter(route => !route.factions?.length || route.factions.includes(faction)).map(route => {
    const full = (guideData.dungeons || []).find(item => item.id === route.id) || null;
    const detail = (guideData.dungeonPreparation?.dungeons || []).find(item => item.id === route.id) || null;
    const indexedName = (guideData.dungeonIndex || []).find(item => normalizeDungeonName(item.name) === normalizeDungeonName(route.id));
    const linked = equipment.filter(item => item.dungeonId === route.id
      && item.classRestrictions?.includes('shaman') && item.specializations?.includes(specializationId)
      && (!item.faction || item.faction === faction)).map(item => ({ ...item, equipmentId: item.id, stats: item.attributes || [], boss: item.boss || String(item.acquisition || '').match(/(?:Dropped by|Boss drop:?)\s+(.+?)(?:\s+in\s+|\.|$)/i)?.[1] || '' }));
    const questRewards = linked.flatMap(item => (item.questIds || []).map(id => {
      const quest = questReferences.find(record => record.id === id);
      if (!quest || quest.dungeonId !== route.id || (quest.faction && quest.faction !== faction)) return null;
      return { id: quest.id, name: quest.name, sourceUrl: quest.url, min: item.questRequiredLevel ?? quest.requiredLevel,
        factions: [item.faction || quest.faction || faction], kind: 'quest-reward', stage: 'DUNGEON QUEST REWARD',
        rewards: item.name, unlock: quest.objective || `Quest reward: ${item.name}.` };
    }).filter(Boolean));
    const quests = [...(detail?.quests || []).filter(quest => quest.factions?.includes(faction)), ...questRewards];
    const bosses = [...new Set(linked.map(item => item.boss || String(item.acquisition || '').match(/Dropped by (.+?) in /i)?.[1]).filter(Boolean))];
    const name = full?.name || detail?.name || route.name || indexedName?.name || route.id;
    const relevantItemNames = linked.slice(0, 2).map(item => item.name);
    const relevance = linked.length
      ? `Targets recorded ${specializationId} Shaman gear${relevantItemNames.length ? ` such as ${relevantItemNames.join(' and ')}${linked.length > relevantItemNames.length ? `, plus ${linked.length - relevantItemNames.length} more` : ''}` : ''}${quests.length ? `, with ${quests.length} ${faction} quest record${quests.length === 1 ? '' : 's'} also listed` : ''}.`
      : quests.length
        ? `Includes ${quests.length} recorded ${faction} quest${quests.length === 1 ? '' : 's'} with reward details below.`
        : '';
    return { ...route, id: route.id, name, location: full?.location || detail?.zone || route.location || '', levelRange: `${route.minLevel}–${route.maxLevel}`, equipment: linked, quests, bosses,
      relevance: relevance || `Suggested level-range option; no verified ${specializationId} quest or equipment link is recorded.`,
      withinRange: state.level >= route.minLevel && state.level <= route.maxLevel };
  });
  const available = records.filter(item => item.withinRange).sort((a, b) => a.minLevel - b.minLevel);
  const comingUp = records.filter(item => item.minLevel > state.level).sort((a, b) => a.minLevel - b.minLevel).slice(0, 3);
  const elsewhere = equipment.filter(item => !item.dungeonId && item.classRestrictions?.includes('shaman')
    && item.specializations?.includes(specializationId) && (!item.faction || item.faction === faction))
    .map(item => ({ ...item, questRecords: (item.questIds || []).map(id => questReferences.find(quest => quest.id === id)).filter(Boolean) }));
  const preparationAdvice = {
    elemental: 'Open from range, use Lightning Bolt as your main cast, and avoid spending Mana on unnecessary casts. Use Earthbind when you need space and pause between pulls when the group is safe.',
    enhancement: 'Bring your best usable slow two-handed weapon. Use the weapon imbue and totems available at your level, and avoid extra shocks when saving Mana for utility or healing matters.',
    restoration: 'Use Healing Wave for a single target and choose group heals for multiple injured allies. Place useful totems before the pull and pause healing when the group is safe so Mana can recover.'
  }[specializationId];
  const preparationSources = guideData.shamanLeveling?.specializationGuidance?.[specializationId]?.sourceIds || [];
  return {
    className: 'Shaman', level: state.level, faction, specializationId,
    specializationName: guideData.classRecord?.specializations?.find(spec => spec.id === specializationId)?.name || specializationId,
    available, comingUp, elsewhere,
    preparation: { label: specializationId === 'restoration' ? 'Healer preparation' : 'Group preparation', advice: preparationAdvice },
    sourceIds: [...new Set([...equipment.filter(item => item.specializations?.includes(specializationId)).flatMap(item => item.sourceIds || []), ...preparationSources, ...(guideData.shamanEquipment?.sources || []).map(source => source.id)])]
  };
}

export function buildMageDungeonPreparation(state, guideData = {}, progressionEngine = {}) {
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const specializationId = ['arcane', 'fire', 'frost'].includes(state.specializationId) ? state.specializationId : 'arcane';
  const routes = guideData.mageLeveling?.dungeons?.length
    ? guideData.mageLeveling.dungeons
    : guideData.warriorLeveling?.dungeons || guideData.dungeonIndex || [];
  const equipment = (guideData.mageEquipment?.items || []).filter(item => item.specializations?.includes(specializationId)
    && (!item.faction || item.faction === faction));
  const detailedRecords = guideData.dungeonPreparation?.dungeons || [];
  const allDungeons = guideData.dungeons || [];
  const normalize = normalizeDungeonName;
  const knownAliases = route => [...new Set([route.name, route.id, route.dungeonId].filter(Boolean).map(normalize))];
  const records = routes.map(route => {
    const aliases = knownAliases(route);
    const detail = detailedRecords.find(record => [record.name, record.id].filter(Boolean).some(value => aliases.includes(normalize(value)))) || null;
    const full = allDungeons.find(record => [record.name, record.id].filter(Boolean).some(value => aliases.includes(normalize(value)))) || null;
    const name = full?.name || detail?.name || route.name || route.id;
    const id = detail?.id || full?.id || normalize(name);
    const detailAliases = [...new Set([...aliases, normalize(name), normalize(id)])];
    const relevantEquipment = equipment.filter(item => {
      if (item.dungeonId && normalize(item.dungeonId) === normalize(id)) return true;
      const acquisition = normalize(item.acquisition);
      return detailAliases.some(alias => alias.length >= 5 && acquisition.includes(alias));
    }).map(item => {
      const isBossDrop = /^Dropped by /i.test(item.acquisition || '');
      const boss = isBossDrop ? String(item.acquisition).match(/^Dropped by (.+?) in /i)?.[1] || '' : '';
      const acquisitionType = isBossDrop ? 'boss-drop'
        : /^(?:Quest reward|Choice reward) from /i.test(item.acquisition || '') ? 'quest-reward'
          : /^(?:Purchased|Bought) from /i.test(item.acquisition || '') ? 'reputation-vendor' : '';
      return { ...item, equipmentId: item.id, stats: item.attributes || [], boss, acquisitionType };
    });
    const linkedClassQuests = (guideData.mageLeveling?.classQuests || []).filter(quest => quest.factions?.includes(faction)
      && detailAliases.some(alias => alias.length >= 5 && normalize(quest.objectives).includes(alias))).map(quest => ({
      id: quest.id, classQuestId: quest.id, name: quest.title, sourceUrl: quest.url,
      npc: quest.startingNpc, where: quest.location, min: quest.requiredLevel,
      factions: quest.factions, kind: 'class', stage: 'CLASS QUEST WITH A DOCUMENTED DUNGEON OBJECTIVE',
      unlock: quest.objectives, rewards: quest.rewards?.join('; ') || 'Not listed', sourceIds: quest.sourceIds
    }));
    const quests = [
      ...(detail?.quests || []).filter(quest => quest.factions?.includes(faction)),
      ...linkedClassQuests
    ];
    const bosses = [...new Set(relevantEquipment.map(item => item.boss).filter(Boolean))];
    const sourceIds = [...new Set([
      ...(guideData.mageLeveling?.dungeonSourceIds || []),
      ...(full?.sourceId ? [full.sourceId] : []),
      ...(detail?.sourceIds || []),
      ...relevantEquipment.flatMap(item => item.sourceIds || []),
      ...quests.flatMap(quest => quest.sourceIds || [])
    ])];
    const equipmentOrQuest = [
      relevantEquipment.length ? `${relevantEquipment.length} linked Mage equipment record${relevantEquipment.length === 1 ? '' : 's'}` : '',
      linkedClassQuests.length ? `${linkedClassQuests.length} documented Mage class quest${linkedClassQuests.length === 1 ? '' : 's'}` : ''
    ].filter(Boolean).join(' and ');
    return {
      ...route, id, name, detail, full, location: full?.location || detail?.zone || route.location || '',
      // Some legacy dungeon notes are written for Shaman or Warrior; omit them here rather than reuse class-specific advice.
      entrance: detail?.entrance || '', note: '', quests, equipment: relevantEquipment, bosses, sourceIds,
      levelRange: `${route.minLevel}–${route.maxLevel}`,
      withinRange: state.level >= route.minLevel && state.level <= route.maxLevel,
      relevance: equipmentOrQuest
        ? `Mage relevance: ${equipmentOrQuest} ${relevantEquipment.length + linkedClassQuests.length === 1 ? 'is' : 'are'} linked in the available records.`
        : 'Suggested group option for this level range; no Mage-specific reward relationship is recorded here.'
    };
  });
  const available = records.filter(record => record.withinRange).sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name));
  const comingUp = records.filter(record => record.minLevel > state.level).sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name)).slice(0, 3);
  const linkedEquipmentIds = new Set(records.flatMap(record => record.equipment.map(item => item.id)));
  const elsewhere = equipment.filter(item => !linkedEquipmentIds.has(item.id));
  const combat = buildMageCombatGuide(state, guideData, progressionEngine);
  const availableAbilities = new Set(combat.sections.flatMap(section => section.steps.map(step => step.ability)));
  const useAvailable = names => names.filter(name => availableAbilities.has(name));
  const adviceBySpec = {
    arcane: () => {
      const tools = useAvailable(['Arcane Blast', 'Arcane Missiles', 'Evocation', 'Mage Armor']);
      return `Pace damage around your current Mana and use safe downtime to recover.${tools.length ? ` Current guide-listed tools include ${tools.join(', ')}.` : ' Follow the spells trained at your current level; no named combat tool is verified as available yet.'}`;
    },
    fire: () => {
      const tools = useAvailable(['Fireball', 'Fire Blast', 'Pyroblast', 'Polymorph']);
      return `Use the Fire damage spells and control tools you have trained; avoid pulling extra enemies while casting.${tools.length ? ` Current guide-listed tools include ${tools.join(', ')}.` : ' No named combat tool is verified as available yet.'}`;
    },
    frost: () => {
      const tools = useAvailable(['Frostbolt', 'Frost Nova', 'Cone of Cold', 'Ice Barrier']);
      return `Use available slows or freezes to create space, and avoid breaking control effects before your group is ready.${tools.length ? ` Current guide-listed tools include ${tools.join(', ')}.` : ' No named control or defensive tool is verified as available yet.'}`;
    }
  };
  const specializationName = guideData.classRecord?.specializations?.find(spec => spec.id === specializationId)?.name || specializationId;
  const otherSourceIds = equipment.filter(item => !linkedEquipmentIds.has(item.id)).flatMap(item => item.sourceIds || []);
  return {
    className: 'Mage', level: state.level, faction, specializationId, specializationName, available, comingUp, elsewhere,
    preparation: { label: 'Group preparation', advice: adviceBySpec[specializationId]() },
    sourceIds: [...new Set([...records.flatMap(record => record.sourceIds), ...otherSourceIds, ...(combat.sourceIds || [])])]
  };
}

export function buildPaladinDungeonPreparation(state, guideData = {}) {
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const specializationId = ['holy', 'protection', 'retribution'].includes(state.specializationId) ? state.specializationId : 'holy';
  const routes = guideData.dungeonIndex?.length ? guideData.dungeonIndex : guideData.warriorLeveling?.dungeons || [];
  const equipment = (guideData.paladinDungeonEquipment?.items || []).filter(item => item.specializations?.includes(specializationId)
    && (!item.faction || item.faction === faction));
  const detailedRecords = guideData.dungeonPreparation?.dungeons || [];
  const fullDungeons = guideData.dungeons || [];
  const normalize = normalizeDungeonName;
  const records = routes.map(route => {
    const routeNames = [route.name, route.name?.replace(/:\s*.*/, ''), route.id].filter(Boolean);
    const routeAliases = new Set(routeNames.map(normalize));
    if (normalize(route.name) === 'stormwindstockades') routeAliases.add('stockade');
    if (normalize(route.name) === 'alcazislandprison') routeAliases.add('alcazprison');
    const detail = detailedRecords.find(record => [record.name, record.id].filter(Boolean).some(value => routeAliases.has(normalize(value)))) || null;
    const full = fullDungeons.find(record => [record.name, record.id].filter(Boolean).some(value => routeAliases.has(normalize(value)))) || null;
    const name = full?.name || detail?.name || route.name || route.id;
    const id = detail?.id || full?.id || normalize(name);
    const aliases = new Set([...routeAliases, normalize(name), normalize(id)]);
    const relevantEquipment = equipment.filter(item => {
      if (item.dungeonId && normalize(item.dungeonId) === normalize(id)) return true;
      const acquisition = normalize(item.acquisition).replace(/^the/, '');
      return [...aliases].some(alias => alias.length >= 5 && acquisition.includes(alias));
    }).map(item => {
      const isBossDrop = /^Dropped by /i.test(item.acquisition || '');
      const boss = isBossDrop ? String(item.acquisition).match(/^Dropped by (.+?) in /i)?.[1] || '' : '';
      const acquisitionType = isBossDrop ? 'boss-drop'
        : /^(?:Quest reward|Choice reward) from /i.test(item.acquisition || '') ? 'quest-reward'
          : /^(?:Purchased|Bought) from /i.test(item.acquisition || '') ? 'reputation-vendor' : '';
      return { ...item, equipmentId: item.id, stats: item.attributes || [], boss, acquisitionType };
    });
    const quests = (detail?.quests || []).filter(quest => !quest.factions?.length || quest.factions.includes(faction));
    const sourceIds = [...new Set([
      ...(guideData.paladinDungeonGuide?.sourceIds || []),
      ...(full?.sourceId ? [full.sourceId] : []),
      ...(detail?.sourceIds || []),
      ...relevantEquipment.flatMap(item => item.sourceIds || []),
      ...quests.flatMap(quest => quest.sourceIds || [])
    ])];
    return {
      ...route, id, name, detail, full, location: full?.location || detail?.zone || route.location || '',
      entrance: detail?.entrance || '', note: detail?.warnings || '', quests, equipment: relevantEquipment,
      bosses: [...new Set(relevantEquipment.map(item => item.boss).filter(Boolean))], sourceIds,
      levelRange: `${route.minLevel}–${route.maxLevel}`,
      withinRange: state.level >= route.minLevel && state.level <= route.maxLevel
    };
  });
  const available = records.filter(record => record.withinRange).sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name));
  const comingUp = records.filter(record => record.minLevel > state.level)
    .sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name)).slice(0, 3);
  const linkedEquipmentIds = new Set(records.flatMap(record => record.equipment.map(item => item.id)));
  const elsewhere = equipment.filter(item => !linkedEquipmentIds.has(item.id)).map(item => ({
    ...item, equipmentId: item.id, sourceUrl: item.sourceUrl, stats: item.attributes || []
  }));
  const preparation = guideData.paladinDungeonGuide?.specializationPreparation?.[specializationId] || null;
  return {
    className: 'Paladin', level: state.level, faction, specializationId,
    specializationName: guideData.classRecord?.specializations?.find(spec => spec.id === specializationId)?.name || specializationId,
    available, comingUp, elsewhere, preparation,
    sourceIds: [...new Set([...(guideData.paladinDungeonGuide?.sourceIds || []), ...records.flatMap(record => record.sourceIds), ...elsewhere.flatMap(item => item.sourceIds || []), ...(preparation?.sourceIds || [])])]
  };
}

export function buildHunterDungeonPreparation(state, guideData = {}) {
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const specializationId = ['beast-mastery', 'marksmanship', 'survival'].includes(state.specializationId) ? state.specializationId : 'beast-mastery';
  const routes = guideData.dungeonIndex?.length ? guideData.dungeonIndex : guideData.warriorLeveling?.dungeons || [];
  const equipment = (guideData.hunterEquipment?.items || []).filter(item => item.specializations?.includes(specializationId)
    && (!item.faction || item.faction === faction));
  const detailedRecords = guideData.dungeonPreparation?.dungeons || [];
  const fullDungeons = guideData.dungeons || [];
  const normalize = normalizeDungeonName;
  const preparation = guideData.hunterDungeonGuide?.specializationPreparation?.[specializationId] || null;
  const records = routes.map(route => {
    const routeAliases = new Set([route.name, route.id].filter(Boolean).map(normalize));
    if (normalize(route.name) === 'stormwindstockades') routeAliases.add('stockade');
    if (normalize(route.name) === 'excavationsitewetlands') routeAliases.add('excavationsite');
    const detail = detailedRecords.find(record => [record.name, record.id].filter(Boolean).some(value => routeAliases.has(normalize(value)))) || null;
    const full = fullDungeons.find(record => [record.name, record.id].filter(Boolean).some(value => routeAliases.has(normalize(value)))) || null;
    const name = full?.name || detail?.name || route.name || route.id;
    const id = detail?.id || full?.id || normalize(name);
    const aliases = new Set([...routeAliases, normalize(name), normalize(id)]);
    const relevantEquipment = equipment.filter(item => {
      if (item.dungeonId && normalize(item.dungeonId) === normalize(id)) return true;
      const acquisition = normalize(item.acquisition);
      return [...aliases].some(alias => alias.length >= 5 && acquisition.includes(alias));
    }).map(item => {
      const isBossDrop = /^Dropped by /i.test(item.acquisition || '');
      const boss = isBossDrop ? String(item.acquisition).match(/^Dropped by (.+?) in /i)?.[1] || '' : '';
      const acquisitionType = isBossDrop ? 'boss-drop'
        : /^(?:Quest reward|Choice reward) from /i.test(item.acquisition || '') ? 'quest-reward'
          : /^(?:Purchased|Bought) from /i.test(item.acquisition || '') ? 'reputation-vendor' : '';
      return { ...item, equipmentId: item.id, stats: item.attributes || [], boss, acquisitionType };
    });
    const quests = (detail?.quests || []).filter(quest => !quest.factions?.length || quest.factions.includes(faction));
    const classQuests = (guideData.hunterLeveling?.classQuests || []).filter(quest => quest.factions?.includes(faction)
      && quest.dungeonNames?.some(dungeonName => aliases.has(normalize(dungeonName))));
    for (const quest of classQuests) quests.push({
      id: quest.id, classQuestId: quest.id, name: quest.title, sourceUrl: quest.sourceUrl,
      npc: quest.startingNpc, where: quest.location, min: quest.requiredLevel, factions: quest.factions,
      kind: 'class', stage: 'HUNTER CLASS QUEST REQUIRING INSTANCE PARTICIPATION',
      unlock: quest.objectives, rewards: quest.rewards?.join('; ') || 'Not listed', sourceIds: quest.sourceIds
    });
    const encounters = (guideData.hunterDungeonGuide?.notableEncounters || []).filter(encounter => aliases.has(normalize(encounter.dungeonId)));
    const bosses = [...new Set(relevantEquipment.map(item => item.boss).filter(Boolean))];
    const sourceIds = [...new Set([
      ...(guideData.hunterDungeonGuide?.sourceIds || []),
      ...(full?.sourceId ? [full.sourceId] : []),
      ...(detail?.sourceIds || []),
      ...relevantEquipment.flatMap(item => item.sourceIds || []),
      ...quests.flatMap(quest => quest.sourceIds || []),
      ...encounters.flatMap(encounter => encounter.sourceIds || [])
    ])];
    return {
      ...route, id, name, detail, full, location: full?.location || detail?.zone || route.location || '',
      entrance: detail?.entrance || '', note: detail?.warnings || '', quests, equipment: relevantEquipment,
      bosses, encounters, sourceIds,
      levelRange: `${route.minLevel}–${route.maxLevel}`,
      withinRange: state.level >= route.minLevel && state.level <= route.maxLevel
    };
  });
  const available = records.filter(record => record.withinRange).sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name));
  const comingUp = records.filter(record => record.minLevel > state.level)
    .sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name)).slice(0, 3);
  const linkedEquipmentIds = new Set(records.flatMap(record => record.equipment.map(item => item.id)));
  const elsewhere = equipment.filter(item => !linkedEquipmentIds.has(item.id)).map(item => ({
    ...item, equipmentId: item.id, sourceUrl: item.sourceUrl, stats: item.attributes || []
  }));
  return {
    className: 'Hunter', level: state.level, faction, specializationId,
    specializationName: guideData.classRecord?.specializations?.find(spec => spec.id === specializationId)?.name || specializationId,
    available, comingUp, elsewhere, preparation,
    sourceIds: [...new Set([...(guideData.hunterDungeonGuide?.sourceIds || []), ...records.flatMap(record => record.sourceIds), ...elsewhere.flatMap(item => item.sourceIds || []), ...(preparation?.sourceIds || [])])]
  };
}

export function buildRogueDungeonPreparation(state, guideData = {}) {
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const specializationId = ['assassination', 'combat', 'subtlety'].includes(state.specializationId) ? state.specializationId : 'combat';
  const routes = guideData.dungeonIndex?.length ? guideData.dungeonIndex : guideData.warriorLeveling?.dungeons || [];
  const equipment = (guideData.rogueEquipment?.items || []).filter(item => item.specializations?.includes(specializationId)
    && (!item.faction || item.faction === faction));
  const details = guideData.dungeonPreparation?.dungeons || [];
  const fullDungeons = guideData.dungeons || [];
  const aliasesFor = route => {
    const aliases = new Set([route.name, route.id].filter(Boolean).map(normalizeDungeonName));
    const normalized = normalizeDungeonName(route.name || route.id);
    if (normalized === 'excavationsitewetlands') aliases.add('excavationsite');
    if (normalized === 'stormwindstockades') aliases.add('stockade');
    if (normalized === 'upperblackrockspire') aliases.add('ubrs');
    return aliases;
  };
  const records = routes.map(route => {
    const aliases = aliasesFor(route);
    const detail = details.find(item => [item.name, item.id].filter(Boolean).some(value => aliases.has(normalizeDungeonName(value)))) || null;
    const full = fullDungeons.find(item => [item.name, item.id].filter(Boolean).some(value => aliases.has(normalizeDungeonName(value)))) || null;
    const extraAliases = new Set([...aliases, normalizeDungeonName(detail?.name), normalizeDungeonName(full?.name)].filter(Boolean));
    const encounters = Object.entries(guideData.rogueDungeonGuide?.dungeonEncounters || {})
      .filter(([dungeonName]) => extraAliases.has(normalizeDungeonName(dungeonName)))
      .flatMap(([, items]) => items);
    const linkedItems = equipment.filter(item => {
      if (item.dungeonId && extraAliases.has(normalizeDungeonName(item.dungeonId))) return true;
      const acquisition = normalizeDungeonName(item.acquisition);
      return [...extraAliases].some(alias => alias.length >= 5 && acquisition.includes(alias))
        || encounters.some(encounter => acquisition.includes(normalizeDungeonName(encounter.name)));
    }).map(item => {
      const drop = String(item.acquisition || '').match(/(?:Dungeon drop:\s*|Dropped by\s*)(.+?)(?:\s+in\s+|\s*\.|$)/i);
      const boss = drop?.[1] && normalizeDungeonName(item.acquisition).includes('in') ? drop[1] : '';
      return { ...item, equipmentId: item.id, stats: item.attributes || [], boss, acquisitionType: boss ? 'boss-drop' : /quest reward/i.test(item.acquisition || '') ? 'quest-reward' : '' };
    });
    const quests = (detail?.quests || []).filter(quest => !quest.factions?.length || quest.factions.includes(faction));
    const bosses = [...new Set([...linkedItems.map(item => item.boss).filter(Boolean), ...encounters.map(encounter => encounter.name)])];
    const sourceIds = [...new Set([...(full?.sourceId ? [full.sourceId] : []), ...(detail?.sourceIds || []), ...linkedItems.flatMap(item => item.sourceIds || []), ...quests.flatMap(quest => quest.sourceIds || []), ...encounters.flatMap(encounter => encounter.sourceIds || [])])];
    return {
      ...route,
      id: detail?.id || full?.id || normalizeDungeonName(route.name || route.id),
      name: full?.name || detail?.name || route.name || route.id,
      location: full?.location || detail?.zone || route.location || '',
      entrance: detail?.entrance || '', note: /Shaman|Warrior|Mage|Paladin|Hunter/i.test(detail?.warnings || '') ? '' : detail?.warnings || '',
      quests, equipment: linkedItems, bosses, encounters, sourceIds,
      levelRange: `${route.minLevel}–${route.maxLevel}`,
      withinRange: state.level >= route.minLevel && state.level <= route.maxLevel
    };
  });
  const available = records.filter(record => record.withinRange).sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name));
  const comingUp = records.filter(record => record.minLevel > state.level)
    .sort((a, b) => a.minLevel - b.minLevel || a.name.localeCompare(b.name)).slice(0, 3);
  const linkedItems = new Set(records.flatMap(record => record.equipment.map(item => item.id)));
  const elsewhere = equipment.filter(item => !linkedItems.has(item.id)).map(item => ({ ...item, equipmentId: item.id, stats: item.attributes || [] }));
  const preparation = guideData.rogueDungeonGuide?.specializationPreparation?.[specializationId] || null;
  return {
    className: 'Rogue', level: state.level, faction, specializationId,
    specializationName: guideData.classRecord?.specializations?.find(spec => spec.id === specializationId)?.name || specializationId,
    available, comingUp, elsewhere, preparation,
    sourceIds: [...new Set([...(guideData.rogueDungeonGuide?.sourceIds || []), ...records.flatMap(record => record.sourceIds), ...elsewhere.flatMap(item => item.sourceIds || []), ...(preparation?.sourceIds || [])])]
  };
}

function buildWarriorProfessionGuide(state, guideData) {
  const reference = guideData.warriorProfessions || null;
  const specialization = (guideData.classRecord?.specializations || []).find(item => item.id === state.specializationId);
  const level = state.level;
  const activityKey = level < 10 ? 'before10' : level < 20 ? 'before20' : level < 25 ? 'before25' : level < 35 ? 'before35' : 'artisan';
  const equipment = [
    ...(guideData.warriorEquipment?.items || []),
    ...(guideData.classRecord?.specializationGuides?.arms?.sections?.gear?.equipmentGuide?.items || [])
  ];
  const specializationGuidance = reference?.specializationGuidance?.[state.specializationId] || null;
  return {
    level,
    specializationId: state.specializationId,
    specialization: specialization?.name || state.specializationId,
    reference,
    activity: reference?.activityNotes?.[activityKey] || '',
    specializationGuidance,
    recipes: (reference?.craftExamples || []).map(recipe => ({
      ...recipe,
      relatedEquipment: equipment.find(item => item.id === recipe.gearItemId) || null
    })),
    sourceIds: [...new Set([...(reference?.sourceIds || []), ...(specializationGuidance?.sourceIds || [])])]
  };
}

function buildShamanProfessionGuide(state, guideData) {
  const reference = guideData.shamanProfessions || null;
  const specialization = (guideData.classRecord?.specializations || []).find(item => item.id === state.specializationId);
  const recommendation = reference?.recommendations?.[state.specializationId];
  return {
    level: state.level, specializationId: state.specializationId,
    className: 'Shaman', specialization: specialization?.name || state.specializationId, reference,
    status: guideData.shamanProfessionsStatus || (reference ? 'ready' : 'error'),
    recommendation: recommendation?.find(item => state.level <= item.throughLevel)?.combinationId || recommendation?.at(-1)?.combinationId,
    activity: state.level < 10 ? reference?.activityNotes?.before10 : state.level < 20 ? reference?.activityNotes?.before20 : state.level < 25 ? reference?.activityNotes?.before25 : state.level < 35 ? reference?.activityNotes?.before35 : reference?.activityNotes?.artisan,
    recipes: reference?.craftExamples || [],
    sourceIds: reference?.sourceIds || []
  };
}

function buildMageProfessionGuide(state, guideData) {
  const reference = guideData.mageProfessions || null;
  const specialization = (guideData.classRecord?.specializations || []).find(item => item.id === state.specializationId);
  const recommendation = reference?.recommendations?.[state.specializationId];
  const level = Number(state.level);
  const activityKey = level < 10 ? 'before10' : level < 20 ? 'before20' : level < 25 ? 'before25' : level < 35 ? 'before35' : 'artisan';
  return {
    level, className: 'Mage', specializationId: state.specializationId,
    specialization: specialization?.name || state.specializationId, reference,
    status: guideData.mageProfessionsStatus || (reference ? 'ready' : 'error'),
    recommendation: recommendation?.find(item => level <= item.throughLevel)?.combinationId || recommendation?.at(-1)?.combinationId,
    activity: reference?.activityNotes?.[activityKey] || '',
    specializationGuidance: reference?.specializationGuidance || null,
    recipes: reference?.craftExamples || [],
    sourceIds: [...new Set([...(reference?.sourceIds || []), ...(specialization?.sourceIds || [])])]
  };
}

function buildPaladinProfessionGuide(state, guideData) {
  const reference = guideData.paladinProfessions || null;
  const specialization = (guideData.classRecord?.specializations || []).find(item => item.id === state.specializationId);
  const recommendation = reference?.recommendations?.[state.specializationId];
  const level = Number(state.level);
  const activityKey = level <= 20 ? '1-20' : level <= 40 ? '21-40' : level < 60 ? '41-59' : '60';
  const equipment = guideData.paladinEquipment?.items || [];
  return {
    level, className: 'Paladin', specializationId: state.specializationId,
    specialization: specialization?.name || state.specializationId, reference,
    status: reference ? 'ready' : 'error',
    recommendation: recommendation?.find(item => level <= item.throughLevel)?.combinationId || recommendation?.at(-1)?.combinationId,
    activity: reference?.activityNotes?.[activityKey] || '',
    specializationGuidance: reference?.specializationGuidance?.[state.specializationId] || null,
    recipes: (reference?.craftExamples || []).filter(recipe => !recipe.specializations?.length || recipe.specializations.includes(state.specializationId))
      .map(recipe => ({ ...recipe, relatedEquipment: equipment.find(item => item.id === recipe.gearItemId) || null })),
    sourceIds: [...new Set([...(reference?.sourceIds || []), ...(specialization?.sourceIds || []), ...(reference?.specializationGuidance?.[state.specializationId]?.sourceIds || [])])]
  };
}

function buildHunterProfessionGuide(state, guideData) {
  const reference = guideData.hunterProfessions || null;
  const specialization = (guideData.classRecord?.specializations || []).find(item => item.id === state.specializationId);
  const recommendation = reference?.recommendations?.[state.specializationId];
  const level = Number(state.level);
  const activityKey = level <= 20 ? '1-20' : level <= 40 ? '21-40' : level < 60 ? '41-59' : '60';
  return {
    level, className: 'Hunter', specializationId: state.specializationId,
    specialization: specialization?.name || state.specializationId, reference,
    status: reference ? 'ready' : 'error',
    recommendation: recommendation?.find(item => level <= item.throughLevel)?.combinationId || recommendation?.at(-1)?.combinationId,
    activity: reference?.activityNotes?.[activityKey] || '',
    specializationGuidance: reference?.specializationGuidance?.[state.specializationId] || null,
    recipes: (reference?.craftExamples || []).filter(recipe => !recipe.specializations?.length || recipe.specializations.includes(state.specializationId)),
    checklistTasks: reference?.checklistTasks || [],
    sourceIds: [...new Set([...(reference?.sourceIds || []), ...(reference?.specializationGuidance?.[state.specializationId]?.sourceIds || [])])]
  };
}

function buildRogueProfessionGuide(state, guideData) {
  const reference = guideData.rogueProfessions || null;
  const specialization = (guideData.classRecord?.specializations || []).find(item => item.id === state.specializationId);
  const recommendation = reference?.recommendations?.[state.specializationId];
  const level = Number(state.level);
  const activityKey = level <= 20 ? '1-20' : level <= 40 ? '21-40' : level < 60 ? '41-59' : '60';
  return {
    level, className: 'Rogue', specializationId: state.specializationId,
    specialization: specialization?.name || state.specializationId, reference,
    status: reference ? 'ready' : 'error',
    recommendation: level <= 59 ? recommendation?.find(item => level <= item.throughLevel)?.combinationId || recommendation?.at(-1)?.combinationId : null,
    activity: reference?.activityNotes?.[activityKey] || '',
    specializationGuidance: reference?.specializationGuidance?.[state.specializationId] || null,
    recipes: (reference?.craftExamples || []).filter(recipe => !recipe.specializations?.length || recipe.specializations.includes(state.specializationId)),
    checklistTasks: reference?.checklistTasks || [],
    sourceIds: [...new Set([...(reference?.sourceIds || []), ...(reference?.specializationGuidance?.[state.specializationId]?.sourceIds || [])])]
  };
}

function selectedData(guideData, state) {
  const classRecord = guideData?.classRecord || {};
  const specializations = classRecord.specializations || guideData?.specializations || [];
  const specialization = specializations.find(spec => spec.id === state.specializationId) || null;
  const configuredGuides = guideData?.guides;
  const specializationGuide = Array.isArray(configuredGuides)
    ? configuredGuides.find(item => item.specializationId === state.specializationId || item.specialization === specialization?.name)
    : configuredGuides?.[state.specializationId];
  const guide = specializationGuide || guideData?.guide || classRecord.starterGuide || null;
  const guideMatchesSpec = Boolean(guide && specialization && (specializationGuide || guide.specialization === specialization.name));
  const specializationGuideContent = guideData?.specializationGuides?.[state.specializationId]
    || classRecord.specializationGuides?.[state.specializationId]
    || null;
  return { classRecord, specializations, specialization, guide, guideMatchesSpec, specializationGuideContent };
}

function treePoints(tree, allocation) {
  return (tree?.talents || []).reduce((sum, talent) => sum + (Number(allocation?.[talent.id]) || 0), 0);
}

function pointsAboveRow(tree, row, allocation) {
  return (tree?.talents || []).reduce((sum, talent) => talent.row < row ? sum + (Number(allocation?.[talent.id]) || 0) : sum, 0);
}

// Forever tree references describe five points per row; the planning reference notes Blizzard
// has not separately confirmed this inherited rule: wow-forever.gg/news/2026-09-18-forever-talent-trees/
// and foreverwow.com/talents/.
export function companionTalentLock(talent, tree, allocation) {
  const requiredPoints = Math.max(0, (Number(talent?.row) - 1) * 5);
  const spent = pointsAboveRow(tree, Number(talent?.row), allocation);
  const prerequisite = talent?.prerequisite
    ? tree?.talents?.find(item => item.name === talent.prerequisite)
    : null;
  const unmetPrerequisite = Boolean(talent?.prerequisite && (!prerequisite || Number(allocation?.[prerequisite.id] || 0) < prerequisite.maxRank));
  return {
    requiredPoints,
    spent,
    tierLocked: spent < requiredPoints,
    prerequisiteLocked: unmetPrerequisite,
    locked: spent < requiredPoints || unmetPrerequisite
  };
}

export function validateCompanionTalentTiers(tree, allocation) {
  return (tree?.talents || [])
    .filter(talent => Number(allocation?.[talent.id]) > 0 && pointsAboveRow(tree, Number(talent.row), allocation) < Math.max(0, (Number(talent.row) - 1) * 5))
    .map(talent => `${talent.name} requires ${Math.max(0, (Number(talent.row) - 1) * 5)} points in this tree.`);
}

function sourceSupportedBuildFor(state, progressionEngine) {
  return progressionEngine?.builds?.find(build => build.classId === state.classId
    && build.specializationId === state.specializationId
    && ['verified', 'source-supported'].includes(build.verificationStatus)
    && ['complete', 'partial'].includes(build.coverage?.status)) || null;
}

export function findCompanionTalentTree(classRecord, specializationId, specializationName = '') {
  const trees = classRecord?.trees || [];
  const direct = trees.find(tree => tree.id === specializationId);
  if (direct) return direct;
  const normalizedName = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const specKey = normalizedName(specializationId);
  const nameKey = normalizedName(specializationName);
  return trees.find(tree => normalizedName(tree.id).startsWith(specKey) || normalizedName(tree.name) === nameKey || normalizedName(tree.name).startsWith(nameKey)) || null;
}

function getAutomaticTalentData(state, guideData, progressionEngine) {
  const classRecord = guideData.talentClass || progressionEngine?.catalog?.classes?.find(item => item.id === state.classId);
  const catalog = progressionEngine?.catalog || { classes: classRecord ? [classRecord] : [] };
  const specialization = (guideData.classRecord?.specializations || guideData.specializations || []).find(item => item.id === state.specializationId);
  const tree = findCompanionTalentTree(classRecord, state.specializationId, specialization?.name);
  const availablePoints = progressionEngine?.availablePoints?.(state.level, 0) ?? Math.max(0, Number(state.level) - 9);
  const matchingBuilds = (progressionEngine?.builds || []).filter(build => build.classId === state.classId && build.specializationId === state.specializationId);
  const build = sourceSupportedBuildFor(state, progressionEngine);
  let recommended = build && progressionEngine?.resolve
    ? progressionEngine.resolve(build, catalog, state.level)
    : null;
  let availabilityReason = '';
  if (!tree) availabilityReason = `The ${specialization?.name || state.specializationId} talent tree is missing from the loaded Forever client data.`;
  else if (!matchingBuilds.length) availabilityReason = `No automatic leveling build for ${classRecord?.name || state.classId} ${specialization?.name || state.specializationId} was loaded.`;
  else if (!build) {
    const candidate = matchingBuilds[0];
    availabilityReason = !['verified', 'source-supported'].includes(candidate.verificationStatus)
      ? `The saved build is not eligible for automatic use (status: ${candidate.verificationStatus || 'not recorded'}).`
      : `The saved build does not have complete coverage (status: ${candidate.coverage?.status || 'not recorded'}).`;
  } else if (!progressionEngine?.resolve) availabilityReason = 'The guided-build resolver is unavailable.';
  else if (!recommended?.valid) availabilityReason = `The saved build failed validation: ${(recommended?.issues || ['the resolver returned no allocation']).join(' ')}`;
  else if (state.level >= (build.levelRange?.from || 1)
    && recommended.total !== (recommended.covered ? availablePoints
      : progressionEngine.availablePoints?.(build.coverage.highestDocumentedLevel, 0) ?? Math.max(0, build.coverage.highestDocumentedLevel - 9))) {
    recommended = { ...recommended, valid: false };
    const documentedPoints = recommended.covered ? availablePoints
      : progressionEngine.availablePoints?.(build.coverage.highestDocumentedLevel, 0) ?? Math.max(0, build.coverage.highestDocumentedLevel - 9);
    availabilityReason = `The saved build allocates ${recommended.total} of ${documentedPoints} documented talent points.`;
  }
  const allocation = recommended?.valid ? recommended.allocation : {};
  const allTrees = classRecord?.trees || [];
  const selectedTalent = allTrees.flatMap(item => item.talents || []).find(talent => talent.id === state.selectedTalentId)
    || tree?.talents?.[0] || null;
  const selectedTree = allTrees.find(item => item.talents?.some(talent => talent.id === selectedTalent?.id)) || tree;
  const baseValidation = classRecord && progressionEngine?.validate
    ? progressionEngine.validate(classRecord, allocation, availablePoints)
    : { total: treePoints(tree, allocation), valid: true, issues: [] };
  const tierIssues = allTrees.flatMap(item => validateCompanionTalentTiers(item, allocation));
  const validation = { ...baseValidation, valid: baseValidation.valid && !tierIssues.length, issues: [...baseValidation.issues, ...tierIssues] };
  if (recommended?.valid && !validation.valid) {
    recommended = { ...recommended, valid: false };
    availabilityReason = `The saved build failed talent validation: ${validation.issues.join(' ')}`;
  }
  return { classRecord, tree, allTrees, selectedTree, availablePoints, allocation, selectedTalent, validation, build, recommended, availabilityReason };
}

export function getCompanionPanel(state, guideData = {}, progressionEngine = {}) {
  const { classRecord, specialization, guide, guideMatchesSpec, specializationGuideContent } = selectedData(guideData, state);
  const specName = specialization?.name || 'Specialization';
  if (state.tab === 'leveling' && classRecord.id === 'hunter' && guideData.hunterLeveling) {
    const levelingData = buildHunterLevelingData(state, guideData);
    return { heading: `${specName} leveling · Level ${state.level}`, warriorLeveling: levelingData, sections: [], notices: [], sourceIds: levelingData.sourceIds };
  }
  if (state.tab === 'leveling' && classRecord.id === 'rogue' && guideData.rogueLeveling) {
    const levelingData = buildRogueLevelingData(state, guideData);
    return { heading: `${specName} leveling · Level ${state.level}`, warriorLeveling: levelingData, sections: [], notices: [], sourceIds: levelingData.sourceIds };
  }
  if (classRecord.id === 'hunter' && state.tab === 'gear') {
    const gearGuide = buildHunterGearGuide(state, guideData);
    return { heading: `${specName} · Weapons & Gear · Level ${state.level}`, gearGuide, level: state.level, notices: [], sections: [], sourceIds: gearGuide.sourceIds };
  }
  if (classRecord.id === 'hunter' && !['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'].includes(state.tab)) {
    const label = COMPANION_TAB_LABELS[state.tab] || state.tab;
    return { heading: `${specName} · ${label} · Level ${state.level}`, sections: [], notices: [`Hunter ${label.toLowerCase()} guide data is coming soon.`] };
  }
  if (classRecord.id === 'shaman' && state.tab === 'overview') {
    const races = Object.entries(guideData.raceCombinations || {}).map(([faction, entries]) => ({
      faction,
      names: Object.entries(entries).filter(([, classes]) => classes.includes('Shaman'))
        .map(([race]) => faction === 'Horde' && race === 'Skyborne' ? 'Windshaper Skyborne' : race)
    })).filter(entry => entry.names.length);
    return {
      heading: `Shaman · ${specName} · Level ${state.level}`,
      shamanOverview: {
        level: state.level,
        specialization: specialization || { name: specName, role: 'Role not recorded', focus: 'Specialization details are not yet documented.' },
        availableTalentPoints: progressionEngine?.availablePoints?.(state.level, 0) ?? Math.max(0, state.level - 9),
        classMechanics: guideData.shamanGuide?.classMechanics || '',
        races,
        sourceIds: [...new Set([...(guideData.shamanGuide?.sourceIds || []), specialization?.sourceId].filter(Boolean))]
      },
      sections: [], notices: []
    };
  }
  if (state.tab === 'gear' && classRecord.id === 'shaman') {
    const gearGuide = buildShamanGearGuide(state, guideData);
    return {
      heading: `${specName} · Weapons & Gear · Level ${state.level}`,
      gearGuide,
      level: state.level,
      notices: [],
      sections: [],
      sourceIds: gearGuide.sourceIds
    };
  }
  if (state.tab === 'gear' && classRecord.id === 'mage') {
    const gearGuide = buildMageGearGuide(state, guideData);
    return {
      heading: `${specName} · Weapons & Gear · Level ${state.level}`,
      gearGuide,
      level: state.level,
      notices: [],
      sections: [],
      sourceIds: gearGuide.sourceIds
    };
  }
  if (state.tab === 'gear' && classRecord.id === 'rogue' && guideData.rogueEquipment) {
    const gearGuide = buildRogueGearGuide(state, guideData);
    return {
      heading: `${specName} · Weapons & Gear · Level ${state.level}`,
      gearGuide,
      level: state.level,
      notices: [],
      sections: [],
      sourceIds: gearGuide.sourceIds
    };
  }
  if (state.tab === 'gear' && classRecord.id === 'paladin' && guideData.paladinEquipment) {
    const gearGuide = buildPaladinGearGuide(state, guideData);
    return {
      heading: `${specName} · Weapons & Gear · Level ${state.level}`,
      gearGuide,
      level: state.level,
      notices: [],
      sections: [],
      sourceIds: gearGuide.sourceIds
    };
  }
  if (state.tab === 'leveling' && classRecord.id === 'shaman') {
    const levelingData = buildShamanLevelingData(state, guideData);
    return {
      heading: `${specName} leveling · Level ${state.level}`,
      warriorLeveling: levelingData,
      sections: [], notices: [], sourceIds: levelingData.sourceIds
    };
  }
  if (state.tab === 'leveling' && classRecord.id === 'mage') {
    const levelingData = buildMageLevelingData(state, guideData);
    return {
      heading: `${specName} leveling · Level ${state.level}`,
      warriorLeveling: levelingData,
      sections: [], notices: [], sourceIds: levelingData.sourceIds
    };
  }
  if (state.tab === 'leveling' && classRecord.id === 'paladin' && guideData.paladinLeveling) {
    const levelingData = buildPaladinLevelingData(state, guideData);
    return {
      heading: `${specName} leveling · Level ${state.level}`,
      warriorLeveling: levelingData,
      sections: [], notices: [], sourceIds: levelingData.sourceIds
    };
  }
  if (classRecord.id === 'shaman' && !['combat', 'gear', 'talents', 'gold-farming', 'professions', 'dungeons'].includes(state.tab)
    && !(state.tab === 'stats' && classRecord.statsGuide)) {
    const label = COMPANION_TAB_LABELS[state.tab] || state.tab;
    return { heading: `${specName} · ${label} · Level ${state.level}`, sections: [], notices: [`Not yet documented for Shaman ${specName}.`] };
  }
  if (state.tab === 'stats' && classRecord.statsGuide) {
    const priorityRecord = classRecord.statsGuide.priorities?.[state.specializationId];
    const profile = ['shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(classRecord.id)
      ? (() => {
        const selected = priorityRecord?.[state.level >= 60 ? 'level60' : 'leveling'];
        if (!selected || state.level >= 60) return selected;
        const band = state.level <= 20 ? '1–20' : state.level <= 40 ? '21–40' : '41–59';
        return { ...selected, label: selected.label.replace('1–59', band) };
      })()
      : state.level >= 60 ? priorityRecord
        : state.specializationId === 'fury' && state.level < 20 ? priorityRecord?.beforeDualWield
          : priorityRecord?.leveling || priorityRecord;
    const priority = profile ? { ...profile, id: state.specializationId, level: state.level } : null;
    return {
      heading: `${specName} · Stats & Attributes · Level ${state.level}`,
      statsGuide: classRecord.statsGuide,
      priority: priority ? { ...priority, id: state.specializationId } : null,
      sections: [],
      notices: priority ? [] : [`No stat guidance is recorded for ${specName}.`],
      sourceIds: [...new Set(['foreverdb-stats', ...(priority?.sourceIds || []), ...(classRecord.statsGuide.upgradeSourceIds || [])])]
    };
  }
  if (state.tab === 'combat' && classRecord.id === 'warrior') {
    const combatGuide = buildWarriorCombatGuide(state, guideData);
    return {
      heading: `${specName} · Combat · Level ${state.level}`,
      warriorCombatGuide: combatGuide,
      sections: [],
      notices: [],
      sourceIds: combatGuide.sourceIds
    };
  }
  if (state.tab === 'combat' && classRecord.id === 'shaman') {
    const combatGuide = buildShamanCombatGuide(state, guideData, progressionEngine);
    return {
      heading: `${specName} · Combat · Level ${state.level}`,
      shamanCombatGuide: combatGuide,
      sections: [],
      notices: [],
      sourceIds: combatGuide.sourceIds || []
    };
  }
  if (state.tab === 'combat' && classRecord.id === 'mage') {
    const combatGuide = buildMageCombatGuide(state, guideData, progressionEngine);
    return {
      heading: `${specName} · Combat · Level ${state.level}`,
      mageCombatGuide: combatGuide,
      sections: [],
      notices: [],
      sourceIds: combatGuide.sourceIds || []
    };
  }
  if (state.tab === 'combat' && classRecord.id === 'rogue') {
    const combatGuide = buildRogueCombatGuide(state, guideData, progressionEngine);
    return {
      heading: `${specName} · Combat · Level ${state.level}`,
      rogueCombatGuide: combatGuide,
      sections: [],
      notices: [],
      sourceIds: combatGuide.sourceIds || []
    };
  }
  if (state.tab === 'combat' && classRecord.id === 'paladin') {
    const combatGuide = buildPaladinCombatGuide(state, guideData, progressionEngine);
    return { heading: `${specName} · Combat · Level ${state.level}`, paladinCombatGuide: combatGuide, sections: [], notices: [], sourceIds: combatGuide.sourceIds || [] };
  }
  if (state.tab === 'combat' && classRecord.id === 'hunter') {
    const combatGuide = buildHunterCombatGuide(state, guideData, progressionEngine);
    return { heading: `${specName} · Combat · Level ${state.level}`, hunterCombatGuide: combatGuide, sections: [], notices: [], sourceIds: combatGuide.sourceIds || [] };
  }
  if (state.tab === 'gear' && classRecord.id === 'warrior') {
    const recordedGuide = specializationGuideContent?.sections?.gear?.equipmentGuide
      || (guideMatchesSpec ? guide?.equipmentGuide : null);
    const sharedEquipment = guideData.warriorEquipment || {};
    const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
    const allItems = [...(recordedGuide?.items || []), ...(sharedEquipment.items || [])];
    const eligibleItems = allItems.filter(item => (!item.specializations || item.specializations.includes(state.specializationId))
      && (!item.faction || item.faction === faction));
    const gearGuide = {
      ...(recordedGuide || {}),
      items: eligibleItems,
      slotCoverage: sharedEquipment.slotCoverage || [],
      emptyState: sharedEquipment.emptyState || '',
      availabilityMessage: recordedGuide?.availabilityMessage || (eligibleItems.length ? '' : `No verified ${specName} equipment guidance or item records are stored yet.`)
    };
    return {
      heading: `${specName} · Weapons & Gear · Level ${state.level}`,
      gearGuide,
      level: state.level,
      notices: [],
      sections: []
    };
  }
  if (state.tab === 'professions' && classRecord.id === 'warrior') {
    const professionGuide = buildWarriorProfessionGuide(state, guideData);
    return {
      heading: `${professionGuide.specialization} · Professions · Level ${state.level}`,
      warriorProfessionGuide: professionGuide,
      sections: [],
      notices: [],
      sourceIds: professionGuide.sourceIds
    };
  }
  if (state.tab === 'professions' && classRecord.id === 'shaman') {
    const professionGuide = buildShamanProfessionGuide(state, guideData);
    return { heading: `${professionGuide.specialization} · Professions · Level ${state.level}`, warriorProfessionGuide: professionGuide, sections: [], notices: [], sourceIds: professionGuide.sourceIds };
  }
  if (state.tab === 'professions' && classRecord.id === 'mage') {
    const professionGuide = buildMageProfessionGuide(state, guideData);
    return { heading: `${professionGuide.specialization} · Professions · Level ${state.level}`, warriorProfessionGuide: professionGuide, sections: [], notices: [], sourceIds: professionGuide.sourceIds };
  }
  if (state.tab === 'professions' && classRecord.id === 'paladin') {
    const professionGuide = buildPaladinProfessionGuide(state, guideData);
    return { heading: `${professionGuide.specialization} · Professions · Level ${state.level}`, warriorProfessionGuide: professionGuide, sections: [], notices: [], sourceIds: professionGuide.sourceIds };
  }
  if (state.tab === 'professions' && classRecord.id === 'hunter' && guideData.hunterProfessions) {
    const professionGuide = buildHunterProfessionGuide(state, guideData);
    return { heading: `${professionGuide.specialization} · Professions · Level ${state.level}`, warriorProfessionGuide: professionGuide, sections: [], notices: [], sourceIds: professionGuide.sourceIds };
  }
  if (state.tab === 'professions' && classRecord.id === 'rogue') {
    const professionGuide = buildRogueProfessionGuide(state, guideData);
    return { heading: `${professionGuide.specialization} · Professions · Level ${state.level}`, warriorProfessionGuide: professionGuide, sections: [], notices: [], sourceIds: professionGuide.sourceIds };
  }
  if (state.tab === 'dungeons' && classRecord.id === 'warrior') {
    const dungeonGuide = buildWarriorDungeonPreparation(state, guideData);
    return {
      heading: `${dungeonGuide.specializationName} Dungeons · Level ${state.level}`,
      warriorDungeons: dungeonGuide,
      sections: [], notices: [], sourceIds: dungeonGuide.sourceIds
    };
  }
  if (state.tab === 'dungeons' && classRecord.id === 'shaman') {
    const dungeonGuide = buildShamanDungeonPreparation(state, guideData);
    return { heading: `${dungeonGuide.specializationName} Dungeons · Level ${state.level}`, warriorDungeons: dungeonGuide, sections: [], notices: [], sourceIds: dungeonGuide.sourceIds };
  }
  if (state.tab === 'dungeons' && classRecord.id === 'mage') {
    const dungeonGuide = buildMageDungeonPreparation(state, guideData, progressionEngine);
    return { heading: `${dungeonGuide.specializationName} Dungeons · Level ${state.level}`, warriorDungeons: dungeonGuide, sections: [], notices: [], sourceIds: dungeonGuide.sourceIds };
  }
  if (state.tab === 'dungeons' && classRecord.id === 'paladin') {
    const dungeonGuide = buildPaladinDungeonPreparation(state, guideData);
    return { heading: `${dungeonGuide.specializationName} Dungeons · Level ${state.level}`, warriorDungeons: dungeonGuide, sections: [], notices: [], sourceIds: dungeonGuide.sourceIds };
  }
  if (state.tab === 'dungeons' && classRecord.id === 'hunter' && guideData.hunterDungeonGuide) {
    const dungeonGuide = buildHunterDungeonPreparation(state, guideData);
    return { heading: `${dungeonGuide.specializationName} Dungeons · Level ${state.level}`, warriorDungeons: dungeonGuide, sections: [], notices: [], sourceIds: dungeonGuide.sourceIds };
  }
  if (state.tab === 'dungeons' && classRecord.id === 'rogue') {
    const dungeonGuide = buildRogueDungeonPreparation(state, guideData);
    return { heading: `${specName} Dungeons · Level ${state.level}`, warriorDungeons: dungeonGuide, sections: [], notices: [], sourceIds: dungeonGuide.sourceIds };
  }
  if (state.tab === 'leveling' && classRecord.id === 'warrior') {
    // Leveling references are shared across specs where a dedicated guide section is not yet stored.
    const tabContent = specializationGuideContent?.sections?.leveling
      || classRecord.specializationGuides?.arms?.sections?.leveling;
    const levelingData = buildWarriorLevelingData(state, guideData, tabContent);
    return {
      heading: `${specName} leveling · Level ${state.level}`,
      warriorLeveling: levelingData,
      sections: [],
      notices: [],
      sourceIds: [...new Set([...(tabContent?.sourceIds || []), ...levelingData.sourceIds])]
    };
  }
  if (state.tab === 'gold-farming') {
    return { heading: `${specName} Gold Farming · Level ${state.level}`, goldFarming: { level: state.level, faction: state.faction, specializationId: state.specializationId, classId: classRecord.id || state.classId, rogueGuide: classRecord.id === 'rogue' ? guideData.rogueGoldFarming || null : null }, sections: [], notices: [] };
  }
  if (state.tab !== 'talents' && specializationGuideContent) {
    const tabContent = specializationGuideContent.sections?.[state.tab];
    const sourceIds = tabContent?.sourceIds || specializationGuideContent.sourceIds || [];
    if (state.tab === 'leveling') {
      const milestones = tabContent?.milestones || [];
      const learned = milestones.filter(milestone => milestone.level <= state.level);
      const next = milestones.find(milestone => milestone.level > state.level);
      const sections = [];
      if (learned.length) sections.push({ title: `Recorded milestones through level ${state.level}`, items: learned.map(item => `Level ${item.level} · ${item.kind} · ${item.text}`) });
      if (next) sections.push({ title: `Next recorded milestone · Level ${next.level}`, text: next.text });
      const factionZones = Object.entries(tabContent?.zones || {}).map(([faction, zones]) => `${faction}: ${zones.join(' · ')}`);
      if (factionZones.length) sections.push({ title: 'Source-listed zone options · level brackets not retained', items: factionZones });
      if (tabContent?.dungeons?.length) sections.push({ title: 'Dungeons named by the leveling source', items: tabContent.dungeons });
      return {
        heading: `${specName} leveling · Level ${state.level}`,
        sections,
        notices: tabContent?.zoneSourceDisclosure ? [tabContent.zoneSourceDisclosure] : [],
        sourceIds
      };
    }
    if (state.tab === 'overview' && tabContent?.sections?.length) {
      const strengths = tabContent.sections.find(section => section.title === 'Strengths');
      const weaknesses = tabContent.sections.find(section => section.title === 'Weaknesses');
      if (strengths && weaknesses) return {
        heading: `${specName} · Overview`,
        sections: tabContent.sections.filter(section => section !== strengths && section !== weaknesses),
        overviewHighlights: { strengths: strengths.items || [], weaknesses: weaknesses.items || [] },
        notices: [],
        sourceIds
      };
    }
    if (tabContent?.sections?.length) return {
      heading: `${specName} · ${COMPANION_TAB_LABELS[state.tab] || state.tab}`,
      sections: tabContent.sections,
      notices: [],
      sourceIds
    };
  }
  if (state.tab === 'overview') {
    if (classRecord.id === 'hunter') {
      const activeBand = (guideData.hunterLeveling?.levelBands || []).find(band =>
        state.level >= band.minLevel && state.level <= band.maxLevel);
      const bandGuidance = activeBand?.specializations?.[state.specializationId];
      const combatGuide = buildHunterCombatGuide(state, guideData, progressionEngine);
      const gearGuide = buildHunterGearGuide(state, guideData);
      const dungeonGuide = buildHunterDungeonPreparation(state, guideData);
      const sections = [];
      const notices = [];
      const addText = (values, value) => { if (typeof value === 'string' && value.trim()) values.push(value); };

      if (guideMatchesSpec && guide?.reason) {
        sections.push({ title: 'Class recommendation', text: guide.reason });
      }
      if (bandGuidance) {
        sections.push({
          title: activeBand.minLevel === 60
            ? 'Level 60 leveling guidance'
            : `Level ${activeBand.minLevel}–${activeBand.maxLevel} leveling guidance`,
          items: [bandGuidance.focus, bandGuidance.preparation].filter(Boolean)
        });
      } else {
        notices.push(`No specialization-specific leveling record is stored for Hunter ${specName} at level ${state.level}.`);
      }

      const combatSummary = [];
      addText(combatSummary, combatGuide.note);
      addText(combatSummary, combatGuide.petFocus);
      addText(combatSummary, combatGuide.manaAdvice);
      addText(combatSummary, combatGuide.mechanics);
      if (combatGuide.sections?.length) {
        combatSummary.push(`The Combat tab has ${combatGuide.sections.reduce((total, section) => total + section.steps.length, 0)} currently available priority actions.`);
      } else if (combatGuide.availabilityMessage) {
        notices.push(combatGuide.availabilityMessage);
      }
      if (combatSummary.length) sections.push({ title: 'Combat and pet play', items: combatSummary });

      const gearSummary = [];
      addText(gearSummary, gearGuide.levelAdvice);
      addText(gearSummary, gearGuide.weaponAdvice);
      addText(gearSummary, gearGuide.importantAttributes);
      if (gearGuide.items.length) gearSummary.push(`${gearGuide.items.length} verified equipment records are available for this specialization and faction in Weapons & Gear.`);
      else if (guideData.hunterEquipment) gearSummary.push('No verified equipment records match this specialization and faction; general equipment guidance is still available in Weapons & Gear.');
      else notices.push('Hunter equipment records are not loaded.');
      if (gearSummary.length) sections.push({ title: 'Weapons & Gear', items: gearSummary });

      const dungeonSummary = [];
      addText(dungeonSummary, dungeonGuide.preparation?.advice);
      if (dungeonGuide.available.length) dungeonSummary.push(`${dungeonGuide.available.length} dungeon preparation record(s) match the current level and faction.`);
      if (dungeonGuide.comingUp.length) dungeonSummary.push(`${dungeonGuide.comingUp.length} additional dungeon option(s) are listed for later levels.`);
      if (dungeonSummary.length) sections.push({ title: 'Dungeon preparation', items: dungeonSummary });
      else if (!guideData.hunterDungeonGuide) notices.push('Hunter dungeon preparation data is not loaded.');
      else notices.push(`No Hunter dungeon preparation record is listed for ${specName}.`);

      return {
        heading: `Hunter · ${specName} · Level ${state.level}`,
        sections,
        notices,
        sourceIds: [...new Set([
          ...(bandGuidance?.sourceIds || []), ...(combatGuide.sourceIds || []),
          ...(gearGuide.sourceIds || []), ...(dungeonGuide.sourceIds || [])
        ])]
      };
    }
    if (classRecord.id === 'rogue') {
      const combatGuide = buildRogueCombatGuide(state, guideData, progressionEngine);
      const levelingData = guideData.rogueLeveling ? buildRogueLevelingData(state, guideData) : null;
      const professionGuide = guideData.rogueProfessions ? buildRogueProfessionGuide(state, guideData) : null;
      const goldGuide = guideData.rogueGoldFarming;
      const sections = [];
      if (specialization?.focus) sections.push({ title: `${specName} focus`, text: specialization.focus });
      if (guideMatchesSpec && guide?.reason) sections.push({ title: 'Class recommendation', text: guide.reason });
      const rogueStats = classRecord.statsGuide?.priorities?.[state.specializationId];
      const activeStats = state.level >= 60 ? rogueStats?.level60 : rogueStats?.leveling;
      if (activeStats) {
        const statItems = activeStats.items || activeStats.groups?.flatMap(group => group.items || []) || [];
        sections.push({ title: 'Stats', items: [activeStats.label, ...statItems].filter(Boolean) });
      }
      const combatSummary = [combatGuide.note, combatGuide.mechanics].filter(value => typeof value === 'string' && value.trim());
      const availableActions = combatGuide.sections?.reduce((total, section) => total + section.steps.length, 0) || 0;
      if (availableActions) combatSummary.push(`${availableActions} combat actions are currently available; level-locked abilities appear in the Combat tab as upcoming.`);
      if (combatSummary.length) sections.push({ title: 'Combat, Stealth and poisons', items: combatSummary });
      if (levelingData) {
        const zoneSummary = levelingData.currentZones.length
          ? `${levelingData.currentZones.length} ${levelingData.faction} zone option(s) match level ${state.level}.`
          : `No ${levelingData.faction} zone range is recorded for level ${state.level}.`;
        const questSummary = levelingData.classQuests.length
          ? `${levelingData.classQuests.filter(quest => quest.requiredLevel <= state.level).length} Rogue class quest(s) are level-eligible; ${levelingData.classQuests.filter(quest => quest.requiredLevel > state.level).length} are upcoming.`
          : 'No faction-matched Rogue class quest records are available.';
        sections.push({ title: 'Leveling and class quests', items: [zoneSummary, questSummary, levelingData.levelBandGuidance?.focus].filter(Boolean) });
      }
      const dungeonGuide = buildRogueDungeonPreparation(state, guideData);
      const dungeonSummary = dungeonGuide.available.length
        ? `${dungeonGuide.available.length} dungeon option(s) match the current suggested range.`
        : 'No dungeon has a verified suggested range for this level.';
      const dropCount = dungeonGuide.available.reduce((count, dungeon) => count + dungeon.equipment.length, 0);
      sections.push({ title: 'Dungeon preparation', items: [dungeonSummary, dropCount ? `${dropCount} sourced Rogue equipment record(s) are linked to these dungeons.` : 'No sourced Rogue equipment drop is linked to a dungeon in this level range.'] });
      if (professionGuide) {
        const pairing = professionGuide.reference.combinations.find(item => item.id === professionGuide.recommendation);
        sections.push({ title: 'Professions', items: [pairing ? `Recommended pairing: ${pairing.name}.` : 'No verified level-60 best profession pairing is documented; compare the listed options.', professionGuide.activity].filter(Boolean) });
      }
      const goldSuggestion = goldGuide?.levelSuggestions?.find(item => state.level >= item.min && state.level <= item.max);
      if (goldSuggestion) sections.push({ title: 'Gold farming', items: [goldSuggestion.text, goldGuide.recommendationDisclosure].filter(Boolean) });
      const treeData = getAutomaticTalentData(state, guideData, progressionEngine);
      const notices = treeData.recommended?.valid
        ? [`The Talents tab has the selected ${specName} community route and automatic level-based allocation.`]
        : [treeData.availabilityReason || `A complete automatic talent route is not recorded for ${specName}.`];
      return {
        heading: `Rogue · ${specName} · Level ${state.level}`,
        sections,
        notices,
        sourceIds: [...new Set([specialization?.sourceId, ...(guideMatchesSpec ? [guide?.sourceId] : []), ...(activeStats?.sourceIds || []), ...(combatGuide.sourceIds || []), ...(treeData.build?.sourceIds || []), ...(levelingData?.sourceIds || []), ...dungeonGuide.sourceIds, ...(professionGuide?.sourceIds || []), ...(goldGuide?.sourceIds || []), ...(goldGuide?.specializationGuidance?.[state.specializationId]?.sourceIds || [])].filter(Boolean))]
      };
    }
    const sections = [];
    if (guideMatchesSpec && guide?.reason) sections.push({ title: 'Existing class recommendation', text: guide.reason });
    const activeBand = guideMatchesSpec
      ? guide?.levelingBands?.find(band => {
        const range = levelRange(band.range);
        return range && state.level >= range[0] && state.level <= range[1];
      })
      : null;
    if (activeBand) sections.push({
      title: activeBand.range,
      items: [activeBand.combat, activeBand.survival, activeBand.milestones].filter(Boolean)
    });
    const zones = (guideData.zones || []).filter(zone => {
      const range = levelRange(zone.range);
      return range && state.level >= range[0] && state.level <= range[1];
    });
    if (zones.length) sections.push({ title: 'Recorded world-zone ranges · not a class route', items: zones.map(zone => `${zone.name} · levels ${zone.range} · ${zone.faction}${zone.access ? ` · ${zone.access}` : ''}`) });
    const quests = (guideData.quests || []).filter(quest => Number.isFinite(Number(quest.level)) && Number(quest.level) === state.level);
    if (quests.length) sections.push({ title: 'Recorded class quests', items: quests.map(quest => `${quest.name}${quest.reward ? ` · ${quest.reward}` : ''}`) });
    const dungeons = (guideData.dungeons || []).filter(dungeon => rangesOverlap(state.level, dungeon.minLevel, dungeon.maxLevel));
    if (dungeons.length) sections.push({ title: 'Dungeon level ranges', items: dungeons.map(dungeon => `${dungeon.name} · levels ${dungeon.minLevel}–${dungeon.maxLevel}`) });
    const playableRaces = Object.entries(guideData.raceCombinations || {}).map(([faction, races]) => {
      const names = Object.entries(races).filter(([, classes]) => classes.includes(classRecord.name)).map(([race]) => race);
      return names.length ? `${faction}: ${names.join(', ')}` : '';
    }).filter(Boolean);
    if (playableRaces.length) sections.push({ title: 'Playable races by faction', items: playableRaces });
    const notices = [];
    if (!activeBand) notices.push('Guide data coming soon for this specialization and level.');
    if (!quests.length) notices.push('Guide data coming soon for level-matched class quests.');
    if (!zones.length) notices.push('Guide data coming soon for a recorded zone range at this level.');
    return {
      heading: `${classRecord.name || state.classId} · ${specName} · Level ${state.level}`,
      sections,
      notices
    };
  }

  if (state.tab === 'talents') {
    const treeData = getAutomaticTalentData(state, guideData, progressionEngine);
    if (classRecord.id === 'shaman') return {
      heading: `${specName} talent tree · Level ${state.level}`,
      treeData,
      sections: [{
        title: treeData.recommended?.valid ? 'Talent points spent / available' : 'Talent-point budget',
        text: treeData.recommended?.valid
          ? `${treeData.recommended.total} / ${treeData.availablePoints}`
          : `${treeData.availablePoints} points are available at level ${state.level}. This is the game-rule budget, not an allocated build.`
      }],
      notices: [shamanBuildAvailabilityNotice(treeData, progressionEngine, state.specializationId)].filter(Boolean),
      note: `Talent points start at level 10 and exclude Talented Legacy bonus points. ${treeData.tree ? 'All three trees remain visible; gold ranks show the selected source-supported route.' : ''}`
    };
    return {
      heading: `${specName} talent tree · Level ${state.level}`,
      treeData,
      sections: [{ title: 'Talent points spent / available', text: `${treeData.validation.total} / ${treeData.availablePoints}` }],
      notices: treeData.tree
        ? (treeData.recommended?.valid ? [] : [treeData.availabilityReason || 'Automatic talent allocation is unavailable for this specialization.'])
        : [treeData.availabilityReason || 'Talent tree data coming soon for this specialization.'],
      note: ['paladin', 'hunter', 'rogue'].includes(classRecord.id) && treeData.recommended?.valid && treeData.build
        ? `Talent points start at level 10 and exclude Talented Legacy bonus points. Gold highlights show the source-supported proposed order from ${treeData.build.sourceTitle || 'the linked guide'}; the publisher identifies it as community guidance, not an official or in-game-tested build.${treeData.build.summary ? ` ${treeData.build.summary}` : ''}`
        : 'Talent points start at level 10 and exclude Talented Legacy bonus points.'
    };
  }

  if (state.tab !== 'gear') return {
    heading: `${specName} · ${COMPANION_TAB_LABELS[state.tab] || state.tab}`,
    sections: [],
    notices: ['Guide data coming soon for this specialization.']
  };

  const gear = guideMatchesSpec ? guide?.gear : '';
  return {
    heading: `${specName} gear`,
    sections: gear ? [{ title: 'Existing guide recommendation', text: gear }] : [],
    notices: gear ? [] : ['Guide data coming soon for this specialization’s gear recommendations.']
  };
}

function shamanBuildAvailabilityNotice(treeData, progressionEngine, specializationId) {
  if (treeData.recommended?.valid) return '';
  const candidate = progressionEngine?.builds?.find(build => build.classId === 'shaman'
    && build.specializationId === specializationId);
  if (candidate?.coverage?.status === 'partial') {
    const through = candidate.coverage.highestDocumentedLevel || candidate.levelRange?.through;
    return `A draft route is recorded${through ? ` through level ${through}` : ''}, but its tree-row requirements and full progression are not verified. It is not applied automatically.`;
  }
  return treeData.availabilityReason || 'A complete, source-supported WoW: Forever progression is not available for this specialization. Automatic allocation is withheld.';
}

function buildWarriorCombatGuide(state, guideData) {
  const source = guideData.warriorCombat || {};
  const specialization = source.specializations?.[state.specializationId];
  if (!specialization) return { level: state.level, specializationId: state.specializationId, availabilityMessage: 'Verified combat guidance is not loaded for this specialization.', sections: [], openers: [], abilities: [], sourceIds: [] };
  const client = guideData.combatCatalog || {};
  const classAbilities = client.classAbilities?.warrior || [];
  const descriptions = client.spellDescriptions || {};
  const talentTrees = guideData.talentClass?.trees || [];
  const abilityNames = [...new Set([
    ...(specialization.opening || []).map(step => step.ability),
    ...Object.values(specialization.priorities || {}).flat().map(step => step.ability)
  ].filter(Boolean))];
  const abilities = abilityNames.map(name => {
    const descriptionEntries = Object.entries(descriptions).filter(([key]) => key.startsWith(`Warrior|${name}|`));
    const spell = descriptionEntries.find(([key]) => key.endsWith('|Rank 1'))?.[1]
      || descriptionEntries.find(([key]) => key.endsWith('|'))?.[1]
      || descriptionEntries[0]?.[1];
    const unlockMatch = spell?.level?.match(/Learned at level (\d+)/i);
    const exactAbility = classAbilities.find(item => item.name === name);
    const talent = talentTrees.flatMap(tree => tree.talents || []).find(item => item.name === name && item.icon);
    // Prefer an exact-name talent icon; class ability icons are used only for known matching records.
    const trustedClassIcons = new Set(['Rage', 'Thunder Clap', 'Bloodrage', 'Shield Wall', 'Shield Block']);
    return {
      name,
      unlockLevel: unlockMatch ? Number(unlockMatch[1]) : null,
      description: spell?.description || (trustedClassIcons.has(name) ? exactAbility?.summary : '') || 'No verified ability description is available in the loaded project data.',
      icon: talent?.icon || (trustedClassIcons.has(name) ? exactAbility?.icon : '') || '',
      // Missing trainer-level metadata is not evidence that an ability is usable.
      availability: !unlockMatch ? 'unverified' : state.level >= Number(unlockMatch[1]) ? 'available' : 'upcoming',
      unlocked: Boolean(unlockMatch && state.level >= Number(unlockMatch[1])),
      newAtLevel: Boolean(unlockMatch && state.level === Number(unlockMatch[1]))
    };
  });
  return {
    level: state.level,
    specializationId: state.specializationId,
    specializationName: guideData.classRecord?.specializations?.find(item => item.id === state.specializationId)?.name || state.specializationId,
    sourceIds: specialization.sourceIds || [],
    singleTarget: specialization.priorities?.singleTarget || [],
    multipleEnemies: specialization.priorities?.multipleEnemies || [],
    defensive: specialization.priorities?.defensive || [],
    opening: specialization.opening || [],
    rageManagement: specialization.rageManagement || 'No verified specialization-specific Rage guidance is recorded.',
    abilities
  };
}

function buildShamanCombatGuide(state, guideData, progressionEngine) {
  const source = guideData.shamanCombat || {};
  const specialization = source.specializations?.[state.specializationId];
  if (!specialization) {
    const status = guideData.shamanCombatStatus || (guideData.shamanCombat ? 'empty' : 'error');
    const message = status === 'loading' ? 'Combat and totem data is loading.'
      : status === 'error' ? 'Combat and totem data could not be loaded.'
        : 'No verified combat priorities are recorded for this Shaman specialization.';
    return { level: state.level, specializationId: state.specializationId, specializationName: '', availabilityMessage: message, abilities: [], totems: [], upcomingTotems: [] };
  }

  const talentClass = guideData.talentClass || progressionEngine?.catalog?.classes?.find(record => record.id === 'shaman');
  const tree = talentClass?.trees?.find(record => record.id === state.specializationId);
  const build = progressionEngine?.builds?.find(record => record.classId === 'shaman' && record.specializationId === state.specializationId);
  const snapshot = build && progressionEngine?.resolve ? progressionEngine.resolve(build, progressionEngine.catalog, state.level) : null;
  const allocation = snapshot?.valid ? snapshot.allocation : {};
  const descriptions = guideData.combatCatalog?.spellDescriptions || {};
  const icons = { ...(source.abilityIcons || {}), ...Object.fromEntries((source.totems || []).map(totem => [totem.name, { token: totem.iconToken, url: totem.icon }])) };
  const talentNames = new Map((talentClass?.trees || []).flatMap(item => item.talents || []).map(talent => [talent.name, talent]));
  const abilityNames = new Set([
    ...(specialization.opening || []).map(step => step.ability),
    ...Object.values(specialization).filter(Array.isArray).flat().map(step => typeof step === 'string' ? step : step.ability),
    ...(source.totems || []).map(totem => totem.name)
  ].filter(Boolean));
  const abilities = [...abilityNames].map(name => {
    const talent = talentNames.get(name);
    const talentRank = talent ? Number(allocation[talent.id]) || 0 : 0;
    const spellEntries = Object.entries(descriptions).filter(([key]) => key.startsWith(`Shaman|${name}|`)).map(([key, record]) => {
      const match = record.level?.match(/Learned at level (\d+)/i);
      const rankMatch = key.match(/\|Rank (\d+)$/);
      return { record, level: match ? Number(match[1]) : null, rank: rankMatch ? Number(rankMatch[1]) : 1 };
    }).filter(entry => Number.isFinite(entry.level)).sort((left, right) => left.level - right.level || left.rank - right.rank);
    const firstSpellLevel = spellEntries[0]?.level ?? null;
    const activeSpell = spellEntries.filter(entry => entry.level <= state.level).at(-1) || null;
    const routePoint = talent && build?.talentOrder ? build.talentOrder.indexOf(talent.id) : -1;
    const talentUnlockLevel = routePoint >= 0 ? routePoint + 10 : null;
    const unlockLevel = talent ? talentUnlockLevel : firstSpellLevel;
    const icon = icons[name]?.url || talent?.icon || '';
    let availability = talent
      ? talentRank ? 'available' : talentUnlockLevel && state.level < talentUnlockLevel ? 'upcoming' : 'unverified'
      : activeSpell ? 'available' : firstSpellLevel ? 'upcoming' : 'unverified';
    const totemRecord = source.totems?.find(totem => totem.name === name);
    const totemQuest = totemRecord?.quest || source.totemQuests?.[totemRecord?.element]?.name;
    if (totemRecord && totemQuest && availability === 'available') availability = 'quest-required';
    return {
      name, icon, iconToken: icons[name]?.token || talent?.iconToken || '', unlockLevel,
      availability, rank: talent ? talentRank : activeSpell?.rank || 0,
      description: activeSpell?.record.description || talent?.rankEffects?.[Math.max(0, talentRank - 1)] || talent?.rankEffects?.[0] || '',
      mana: activeSpell?.record.details?.flat()?.find(value => /mana/i.test(value)) || '',
      talentId: talent?.id || '',
      abilityRecord: source.totems?.find(totem => totem.name === name) || null
    };
  });
  const byName = new Map(abilities.map(ability => [ability.name, ability]));
  const stepsFor = steps => (steps || []).filter(step => byName.get(step.ability)?.availability === 'available');
  const upcoming = abilities.filter(ability => !ability.abilityRecord && ['upcoming', 'quest-required', 'unverified'].includes(ability.availability));
  const totems = (source.totems || []).filter(totem => totem.specializations.includes(state.specializationId))
    .map(totem => ({ ...totem, quest: totem.quest || source.totemQuests?.[totem.element]?.name || '', ability: byName.get(totem.name) }))
    .filter(totem => totem.ability?.unlockLevel != null && totem.ability.unlockLevel <= state.level)
    .sort((left, right) => left.ability.unlockLevel - right.ability.unlockLevel || left.name.localeCompare(right.name));
  const upcomingTotems = (source.totems || []).filter(totem => totem.specializations.includes(state.specializationId))
    .map(totem => ({ ...totem, quest: totem.quest || source.totemQuests?.[totem.element]?.name || '', ability: byName.get(totem.name) }))
    .filter(totem => totem.ability?.unlockLevel == null || totem.ability.unlockLevel > state.level)
    .sort((left, right) => (left.ability?.unlockLevel ?? 99) - (right.ability?.unlockLevel ?? 99));
  return {
    level: state.level,
    specializationId: state.specializationId,
    specializationName: guideData.classRecord?.specializations?.find(record => record.id === state.specializationId)?.name || state.specializationId,
    sourceIds: specialization.sourceIds || [],
    singleTarget: stepsFor(specialization.singleTarget),
    multipleEnemies: stepsFor(specialization.multipleEnemies),
    defensive: stepsFor(specialization.defensive),
    opening: stepsFor(specialization.opening),
    resource: specialization.resource || '',
    extraAdvice: specialization.extraAdvice || '',
    abilities,
    upcoming,
    totems,
    upcomingTotems,
    totemQuests: source.totemQuests || {},
    totemQuestNotes: source.totemQuestNotes || ''
  };
}

function buildPaladinCombatGuide(state, guideData, progressionEngine = {}) {
  const source = guideData.paladinCombat || {};
  const specialization = source.specializations?.[state.specializationId];
  const name = guideData.classRecord?.specializations?.find(spec => spec.id === state.specializationId)?.name || state.specializationId;
  if (!specialization) return { level: state.level, specializationId: state.specializationId, specializationName: name, availabilityMessage: 'No sourced combat priorities are recorded for this specialization.', sections: [], sourceIds: [] };
  const spellbook = guideData.combatCatalog?.spellDescriptions || {};
  const icons = source.abilityIcons || {};
  const talents = new Map((guideData.talentClass?.trees || []).flatMap(tree => tree.talents || []).map(talent => [talent.name, talent]));
  const build = progressionEngine.builds?.find(record => record.classId === 'paladin' && record.specializationId === state.specializationId);
  const snapshot = build && progressionEngine.resolve ? progressionEngine.resolve(build, progressionEngine.catalog, state.level) : null;
  const allocation = snapshot?.valid ? snapshot.allocation : {};
  const lookup = abilityName => {
    const records = Object.entries(spellbook).filter(([key]) => key.startsWith(`Paladin|${abilityName}|`)).map(([key, record]) => {
      const rank = key.match(/\|Rank (\d+)$/)?.[1];
      const level = Number(record.level?.match(/Learned at level (\d+)/i)?.[1]);
      return { record, rank: rank ? Number(rank) : null, level: Number.isFinite(level) ? level : null };
    }).filter(item => item.level != null).sort((a,b) => a.level-b.level || (a.rank||0)-(b.rank||0));
    const active = records.filter(item => item.level <= state.level).at(-1);
    const future = records[0];
    const activeRecord = active?.record || future?.record;
    // Spellbook icon metadata is shared by every class; keep curated Paladin
    // tokens as a fallback for older records that contain no icon metadata.
    const iconToken = activeRecord?.iconToken || future?.record?.iconToken || icons[abilityName] || '';
    const iconPath = activeRecord?.icon || (iconToken && guideData.combatCatalog?.gameIconCatalog?.[iconToken])
      || (iconToken ? `assets/images/wow-forever/icons/${iconToken}.jpg` : '');
    const talent = talents.get(abilityName);
    const talentRank = talent ? Number(allocation[talent.id]) || 0 : 0;
    let talentUnlockLevel = null;
    if (talent && build && progressionEngine.resolve) {
      for (let level = 10; level <= 60; level += 1) {
        const levelSnapshot = progressionEngine.resolve(build, progressionEngine.catalog, level);
        if (levelSnapshot?.valid && Number(levelSnapshot.allocation?.[talent.id]) > 0) {
          talentUnlockLevel = level;
          break;
        }
      }
    }
    const unlockType = talent && !talentRank ? 'talent' : 'trainer';
    const availability = talent
      ? talentRank ? active ? 'available' : future ? 'upcoming' : 'unverified' : talentUnlockLevel && state.level < talentUnlockLevel ? 'upcoming' : 'not-in-build'
      : active ? 'available' : future ? 'upcoming' : 'unverified';
    return {
      name: abilityName, availability,
      unlockLevel: talent && !talentRank ? talentUnlockLevel : active?.level ?? future?.level ?? null,
      unlockType, talentRank, talentMaxRank: talent?.maxRank || 0,
      spellRank: active?.rank ?? null, icon: iconPath,
      description: active?.record.description || future?.record.description || talent?.rankEffects?.[0] || '',
      mana: (active?.record || future?.record)?.details?.flat()?.find(value => /mana/i.test(value)) || ''
    };
  };
  const steps = Object.values(specialization.sections || {}).flat();
  const abilities = new Map(steps.map(step => [step.ability, lookup(step.ability)]));
  const sections = Object.entries(specialization.sections || {}).map(([id, entries]) => ({
    id, title: ({ singleTarget:'Single Target / Primary Rotation', multipleTargets:'Multiple Targets', defensiveUtility:'Defensive & Utility', beforeFight:'Before a Fight', manaManagement:'Mana Management' })[id] || id,
    steps: entries.map(step => ({ ...step, abilityData: abilities.get(step.ability) })).filter(step => step.abilityData?.availability === 'available')
  }));
  return { level:state.level, specializationId:state.specializationId, specializationName:name, note:specialization.note, manaAdvice:specialization.manaAdvice, sourceIds:source.sourceIds || [], sections, upcoming:[...abilities.values()].filter(item=>['upcoming','not-in-build'].includes(item.availability)) };
}

function buildMageCombatGuide(state, guideData, progressionEngine) {
  return buildClassCombatGuide(state, guideData, progressionEngine, 'mage', 'mageCombat');
}

function buildRogueCombatGuide(state, guideData, progressionEngine) {
  return buildClassCombatGuide(state, guideData, progressionEngine, 'rogue', 'rogueCombat');
}

function buildClassCombatGuide(state, guideData, progressionEngine, classId, sourceKey) {
  const source = guideData[sourceKey] || {};
  const specialization = source.specializations?.[state.specializationId];
  const specializationName = guideData.classRecord?.specializations?.find(record => record.id === state.specializationId)?.name || state.specializationId;
  if (!specialization) {
    const status = guideData[`${sourceKey}Status`] || (guideData[sourceKey] ? 'empty' : 'error');
    const className = guideData.classRecord?.name || classId;
    const availabilityMessage = status === 'loading' ? `${className} combat data is loading.`
      : status === 'error' ? `${className} combat data could not be loaded.`
        : `No verified combat priorities are recorded for ${className} ${specializationName}.`;
    return { level: state.level, specializationId: state.specializationId, specializationName, availabilityMessage, sourceIds: [], sections: [] };
  }

  const talentClass = guideData.talentClass || progressionEngine?.catalog?.classes?.find(record => record.id === classId);
  const build = progressionEngine?.builds?.find(record => record.classId === classId && record.specializationId === state.specializationId);
  const snapshot = build && progressionEngine?.resolve ? progressionEngine.resolve(build, progressionEngine.catalog, state.level) : null;
  const allocation = snapshot?.valid ? snapshot.allocation : {};
  const talents = new Map((talentClass?.trees || []).flatMap(tree => tree.talents || []).map(talent => [talent.name, talent]));
  const descriptions = guideData.combatCatalog?.spellDescriptions || {};
  const abilities = new Map();
  const configuredSections = specialization.sections || {};
  const allSteps = Object.values(configuredSections).flat();
  for (const step of allSteps) {
    if (abilities.has(step.ability)) continue;
    const name = step.ability;
    const talent = talents.get(name);
    const talentRank = talent ? Number(allocation[talent.id]) || 0 : 0;
    let talentUnlockLevel = null;
    if (talent && build && progressionEngine?.resolve) {
      for (let level = 10; level <= 60; level += 1) {
        const levelSnapshot = progressionEngine.resolve(build, progressionEngine.catalog, level);
        if (levelSnapshot?.valid && Number(levelSnapshot.allocation?.[talent.id]) > 0) {
          talentUnlockLevel = level;
          break;
        }
      }
    }
    const spellEntries = Object.entries(descriptions).filter(([key]) => key.startsWith(`${guideData.classRecord?.name || classId}|${name}|`))
      .map(([key, record]) => {
        const rankMatch = key.match(/\|Rank (\d+)$/);
        const learnedLevel = record.level?.match(/Learned at level (\d+)/i);
        return { record, rank: rankMatch ? Number(rankMatch[1]) : null, level: learnedLevel ? Number(learnedLevel[1]) : null };
      }).filter(entry => entry.level != null).sort((left, right) => left.level - right.level || left.rank - right.rank);
    const activeSpell = spellEntries.filter(entry => entry.level <= state.level).at(-1) || null;
    const firstSpell = spellEntries[0] || null;
    const rule = source.abilityRules?.[name] || {};
    const unlockLevel = rule.unlockLevel ?? (talent ? talentUnlockLevel : firstSpell?.level ?? null);
    const abilityIcon = resolveCombatAbilityIcon(source.abilityIcons, name, talent);
    let availability = talent
      ? talentRank ? 'available' : talentUnlockLevel && state.level < talentUnlockLevel ? 'upcoming' : 'not-in-build'
      : activeSpell ? 'available' : firstSpell ? 'upcoming' : 'unverified';
    // A selected spell talent still needs its client-recorded base spell unlock.
    if (talent && talentRank > 0 && firstSpell && !activeSpell) availability = 'upcoming';
    if (rule.unlockType === 'class-quest') availability = state.level >= unlockLevel ? 'quest-required' : 'upcoming';
    abilities.set(name, {
      name, icon: abilityIcon.url, iconToken: abilityIcon.token,
      availability, unlockLevel: talent ? (talentRank ? firstSpell?.level ?? unlockLevel : unlockLevel) : unlockLevel,
      unlockType: rule.unlockType || (talent ? 'talent' : 'trainer'),
      spellRank: activeSpell?.rank || 0, spellRankVerified: Boolean(activeSpell && activeSpell.rank != null), talentRank, talentMaxRank: talent?.maxRank || 0,
      description: activeSpell?.record.description || firstSpell?.record.description || talent?.rankEffects?.[Math.max(0, talentRank - 1)] || rule.description || '',
      talentEffect: talentRank ? talent?.rankEffects?.[talentRank - 1] || '' : '',
      mana: activeSpell?.record.details?.flat()?.find(value => /mana/i.test(value)) || '',
      sourceNote: activeSpell?.record.sourceNote || (talent?.sourceType ? 'Talent data from the Forever client snapshot.' : '')
    });
  }

  const sections = Object.entries(configuredSections).map(([id, steps]) => ({
    id,
    title: ({ singleTarget: 'Single Target', multipleTargets: 'Multiple Targets', defensiveUtility: 'Defensive & Utility', beforeFight: 'Before a Fight', manaManagement: 'Mana Management' })[id] || id,
    steps: steps.map(step => ({ ...step, abilityData: abilities.get(step.ability) }))
      .filter(step => ['available', 'quest-required'].includes(step.abilityData?.availability))
  }));
  const upcoming = [...abilities.values()].filter(ability => ['upcoming', 'not-in-build', 'quest-required'].includes(ability.availability));
  return {
    level: state.level, classId, specializationId: state.specializationId, specializationName,
    sourceIds: specialization.sourceIds || [], sections,
    availabilityMessage: '',
    mechanics: source.mechanics || '',
    note: specialization.note || '',
    manaAdvice: specialization.manaAdvice || '',
    upcoming
  };
}

function resolveCombatAbilityIcon(iconMappings = {}, abilityName, talent = null) {
  const mapped = iconMappings?.[abilityName];
  return {
    url: mapped?.url || talent?.icon || '',
    token: mapped?.token || talent?.iconToken || ''
  };
}

function buildHunterCombatGuide(state, guideData, progressionEngine = {}) {
  const source = guideData.hunterCombat || {};
  const specialization = source.specializations?.[state.specializationId];
  const specializationName = guideData.classRecord?.specializations?.find(spec => spec.id === state.specializationId)?.name || state.specializationId;
  const base = { level: state.level, specializationId: state.specializationId, specializationName, classId: 'hunter', mechanics: source.mechanics || '' };
  if (!specialization) return { ...base, availabilityMessage: `No verified combat priorities are recorded for Hunter ${specializationName}.`, sections: [], sourceIds: source.sourceIds || [] };

  const talentClass = guideData.talentClass || progressionEngine?.catalog?.classes?.find(record => record.id === 'hunter');
  const build = progressionEngine?.builds?.find(record => record.classId === 'hunter' && record.specializationId === state.specializationId);
  const snapshot = build && progressionEngine?.resolve ? progressionEngine.resolve(build, progressionEngine.catalog, state.level) : null;
  const allocation = snapshot?.valid ? snapshot.allocation : {};
  const talents = new Map((talentClass?.trees || []).flatMap(tree => tree.talents || []).map(talent => [talent.name, talent]));
  const descriptions = guideData.combatCatalog?.spellDescriptions || {};
  const abilities = new Map();
  const configuredSections = specialization.sections || {};
  const allSteps = Object.values(configuredSections).flat();
  for (const step of allSteps) {
    if (abilities.has(step.ability)) continue;
    const name = step.ability;
    const talent = talents.get(name);
    const talentRank = talent ? Number(allocation[talent.id]) || 0 : 0;
    let talentUnlockLevel = null;
    if (talent && build && progressionEngine?.resolve) {
      for (let level = 10; level <= 60; level += 1) {
        const levelSnapshot = progressionEngine.resolve(build, progressionEngine.catalog, level);
        if (levelSnapshot?.valid && Number(levelSnapshot.allocation?.[talent.id]) > 0) {
          talentUnlockLevel = level;
          break;
        }
      }
    }
    const spellEntries = Object.entries(descriptions).filter(([key]) => key.startsWith(`Hunter|${name}|`))
      .map(([key, record]) => {
        const rankMatch = key.match(/\|Rank (\d+)$/);
        const learnedLevel = record.level?.match(/Learned at level (\d+)/i);
        return { record, rank: rankMatch ? Number(rankMatch[1]) : null, level: learnedLevel ? Number(learnedLevel[1]) : null };
      }).filter(entry => entry.level != null).sort((left, right) => left.level - right.level || (left.rank || 0) - (right.rank || 0));
    const activeSpell = spellEntries.filter(entry => entry.level <= state.level).at(-1) || null;
    const firstSpell = spellEntries[0] || null;
    const unlockLevel = talent ? talentUnlockLevel : firstSpell?.level ?? null;
    // Reuse the shared verified local icon lookup; no icon is guessed from a similar ability.
    const abilityIcon = resolveCombatAbilityIcon(source.abilityIcons, name, talent);
    let availability = talent
      ? talentRank ? 'available' : talentUnlockLevel && state.level < talentUnlockLevel ? 'upcoming' : 'not-in-build'
      : activeSpell ? 'available' : firstSpell ? 'upcoming' : 'unverified';
    if (talent && talentRank > 0 && firstSpell && !activeSpell) availability = 'upcoming';
    abilities.set(name, {
      name, icon: abilityIcon.url, iconToken: abilityIcon.token, availability,
      unlockLevel: talent ? (talentRank ? firstSpell?.level ?? unlockLevel : unlockLevel) : unlockLevel,
      unlockType: talent ? 'talent' : 'trainer', spellRank: activeSpell?.rank || 0,
      talentRank, talentMaxRank: talent?.maxRank || 0,
      description: activeSpell?.record.description || firstSpell?.record.description || talent?.rankEffects?.[Math.max(0, talentRank - 1)] || '',
      mana: (activeSpell?.record || firstSpell?.record)?.details?.flat()?.find(value => /mana/i.test(value)) || ''
    });
  }
  const sections = Object.entries(configuredSections).map(([id, steps]) => ({
    id, title: ({ singleTarget: 'Single Target', multipleTargets: 'Multiple Targets', defensiveUtility: 'Defensive & Utility', beforeFight: 'Before a Fight', manaManagement: 'Mana Management' })[id] || id,
    steps: steps.map(step => ({ ...step, abilityData: abilities.get(step.ability) })).filter(step => step.abilityData?.availability === 'available')
  }));
  return {
    ...base, sourceIds: source.sourceIds || [], note: specialization.note || '', manaAdvice: specialization.manaAdvice || '',
    sections, upcoming: [...abilities.values()].filter(ability => ['upcoming', 'not-in-build'].includes(ability.availability)),
    petFundamentals: source.petFundamentals || {}, petFocus: specialization.petFocus || ''
  };
}

function buildShamanGearGuide(state, guideData) {
  const source = guideData.shamanEquipment || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const items = (source.items || []).filter(item => item.classRestrictions?.includes('shaman')
    && item.specializations?.includes(state.specializationId)
    && (!item.faction || item.faction === faction));
  const specializationName = guideData.classRecord?.specializations?.find(item => item.id === state.specializationId)?.name || state.specializationId;
  return {
    ...source,
    items,
    classLabel: 'Shaman',
    specializationId: state.specializationId,
    weaponType: source.weaponGuidance?.[state.specializationId] || '',
    armorAdvice: source.armorGuidance || '',
    faction,
    importantAttributes: state.specializationId === 'enhancement'
      ? 'Weapon damage and speed · Strength · Agility · Stamina'
      : state.specializationId === 'restoration'
        ? 'Spell healing · Intellect · Spirit · Mana per 5 sec'
        : 'Spell damage · Intellect · Spirit · Stamina',
    availabilityMessage: items.length ? '' : `No verified ${specializationName} Shaman item recommendations match ${faction} at this time.`,
    dungeons: guideData.dungeons || [],
    sourceIds: [...new Set(items.flatMap(item => item.sourceIds || []))]
  };
}

function buildMageGearGuide(state, guideData) {
  const source = guideData.mageEquipment || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const items = (source.items || []).filter(item => item.specializations?.includes(state.specializationId)
    && (!item.faction || item.faction === faction));
  const specialization = guideData.classRecord?.specializations?.find(item => item.id === state.specializationId);
  const advice = source.specializationGuidance?.[state.specializationId] || {};
  return {
    ...source,
    items,
    classLabel: 'Mage',
    specializationId: state.specializationId,
    faction,
    weaponType: advice.weaponType || '',
    weaponAdvice: advice.weaponAdvice || '',
    importantAttributes: advice.importantAttributes || '',
    armorAdvice: source.armorGuidance || '',
    availabilityMessage: items.length ? '' : `No verified ${specialization?.name || state.specializationId} Mage items match ${faction} yet.`,
    sourceIds: [...new Set(items.flatMap(item => item.sourceIds || []))]
  };
}

function buildRogueGearGuide(state, guideData) {
  const source = guideData.rogueEquipment || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const items = (source.items || []).filter(item => item.specializations?.includes(state.specializationId)
    && (!item.faction || item.faction === faction));
  const specialization = guideData.classRecord?.specializations?.find(item => item.id === state.specializationId);
  const advice = source.specializationGuidance?.[state.specializationId] || {};
  const levelBand = state.level <= 20 ? '1-20' : state.level <= 40 ? '21-40' : state.level < 60 ? '41-59' : '60';
  const sourceById = new Map((guideData.sources || []).map(record => [record.id, record.url]));
  const sourcedItems = items.map(item => ({
    ...item,
    sourceUrl: item.sourceUrl || sourceById.get((item.sourceIds || [])[0]) || ''
  }));
  return {
    ...source,
    items: sourcedItems,
    classLabel: 'Rogue',
    specializationId: state.specializationId,
    faction,
    weaponType: advice.weaponType || '',
    weaponAdvice: advice.weaponAdvice || '',
    importantAttributes: advice.importantAttributes || '',
    armorAdvice: source.armorGuidance || '',
    levelAdvice: source.levelGuidance?.[levelBand]?.[state.specializationId] || '',
    availabilityMessage: items.length ? '' : `No verified ${specialization?.name || state.specializationId} Rogue equipment records match ${faction}.`,
    sourceIds: [...new Set([...sourcedItems.flatMap(item => item.sourceIds || []), ...(source.sources || [])])]
  };
}

function buildPaladinGearGuide(state, guideData) {
  const source = guideData.paladinEquipment || {};
  const faction = state.faction === 'Horde' ? 'Horde' : 'Alliance';
  const items = (source.items || []).filter(item => item.specializations?.includes(state.specializationId)
    && (!item.faction || item.faction === faction));
  const specialization = guideData.classRecord?.specializations?.find(item => item.id === state.specializationId);
  const advice = source.specializationGuidance?.[state.specializationId] || {};
  return {
    ...source,
    items,
    classLabel: 'Paladin',
    specializationId: state.specializationId,
    faction,
    weaponType: advice.weaponType || '',
    weaponAdvice: advice.weaponAdvice || '',
    importantAttributes: advice.importantAttributes || '',
    armorAdvice: source.armorGuidance || '',
    survivabilityAdvice: advice.survivabilityAdvice || '',
    availabilityMessage: items.length ? '' : `No verified ${specialization?.name || state.specializationId} Paladin equipment records are stored yet.`,
    sourceIds: [...new Set([...items.flatMap(item => item.sourceIds || []), ...(source.sources || [])])]
  };
}

function buildHunterGearGuide(state, guideData) {
  const source = guideData.hunterEquipment || {};
  const specialization = guideData.classRecord?.specializations?.find(item => item.id === state.specializationId);
  const advice = source.specializationGuidance?.[state.specializationId] || {};
  const items = (source.items || []).filter(item => item.specializations?.includes(state.specializationId)
    && (!item.faction || item.faction === state.faction));
  return {
    ...source,
    items,
    classLabel: 'Hunter',
    specializationId: state.specializationId,
    weaponType: advice.weaponType || '',
    weaponAdvice: advice.weaponAdvice || '',
    importantAttributes: advice.importantAttributes || '',
    armorAdvice: source.armorGuidance || '',
    survivabilityAdvice: advice.survivabilityAdvice || '',
    ammunitionAdvice: source.ammunitionGuidance || '',
    levelAdvice: source.levelGuidance?.find(record => state.level >= record.from && state.level <= record.through)?.text || '',
    availabilityMessage: items.length ? '' : `No verified ${specialization?.name || state.specializationId} Hunter equipment records are stored yet.`,
    sourceIds: [...new Set([...items.flatMap(item => item.sourceIds || []), ...(source.sources || [])])]
  };
}

export function calculateTalentTooltipPosition(anchorRect, tooltipRect, viewport, boundaryRect = { left: 0, top: 0 }) {
  const margin = 8;
  const gap = 10;
  const right = anchorRect.right + gap;
  const left = anchorRect.left - tooltipRect.width - gap;
  let x = right + tooltipRect.width <= viewport.width - margin
    ? right
    : left >= margin
      ? left
      : Math.max(margin, Math.min(viewport.width - tooltipRect.width - margin, anchorRect.left + (anchorRect.width - tooltipRect.width) / 2));
  let y = Math.max(margin, anchorRect.top);
  if (y + tooltipRect.height > viewport.height - margin) {
    const above = anchorRect.bottom - tooltipRect.height;
    y = above >= margin ? above : Math.max(margin, viewport.height - tooltipRect.height - margin);
  }
  x = Math.max(margin, Math.min(viewport.width - tooltipRect.width - margin, x));
  y = Math.max(margin, Math.min(viewport.height - tooltipRect.height - margin, y));
  return { left: x - boundaryRect.left, top: y - boundaryRect.top };
}

export function renderTalentTooltipContent(data, escapeHtml = escapeText) {
  const currentLabel = data.rank > 0 ? 'Current effect' : 'Preview · Rank 1 effect (not allocated)';
  const displayedEffect = data.rank > 0 ? data.currentEffect : data.rankOneEffect;
  const availability = data.availablePoints < 1
    ? 'No talent points are available yet.'
    : data.locked
      ? 'The planner currently marks it locked by tree or prerequisite checks.'
      : data.rank >= data.maxRank
        ? 'Maximum rank reached.'
        : 'Available to allocate at this level.';
  const requirements = [];
  if (data.requiredPoints > 0) requirements.push(`Planner row threshold: ${data.requiredPoints} points; ${data.pointsSpent} currently spent above this row. This threshold is not independently verified for Forever.`);
  if (data.prerequisite) requirements.push(`Requires ${data.prerequisite} at full rank (${data.prerequisiteRank}/${data.prerequisiteMaxRank}).`);
  return `<div class="wow-companion-talent-tooltip-heading"><strong>${escapeHtml(data.name)}</strong><span>Rank ${data.rank}/${data.maxRank}</span><button type="button" data-talent-tooltip-close aria-label="Close ${escapeHtml(data.name)} details">×</button></div><p><strong>${currentLabel}:</strong> ${escapeHtml(displayedEffect || 'Rank-specific effect not recorded.')}</p>${data.rank > 0 && data.rank < data.maxRank ? `<p><strong>Next rank (${data.rank + 1}):</strong> ${escapeHtml(data.nextEffect || 'Rank-specific effect not recorded.')}</p>` : ''}<p class="wow-companion-talent-availability"><strong>Level ${data.level}:</strong> ${data.availablePoints} talent point${data.availablePoints === 1 ? '' : 's'} available · ${availability}</p>${requirements.length ? `<ul>${requirements.map(requirement => `<li>${escapeHtml(requirement)}</li>`).join('')}</ul>` : ''}`;
}

function renderTalentTree(state, treeData, escapeHtml) {
  const { tree, allTrees, selectedTree, allocation, validation, selectedTalent } = treeData;
  if (!tree) return '';
  const renderTree = currentTree => {
    const maxRow = Math.max(...currentTree.talents.map(talent => talent.row));
    const maxColumn = Math.max(...currentTree.talents.map(talent => talent.column));
    const talentsByName = new Map(currentTree.talents.map(talent => [talent.name, talent]));
    const connectors = currentTree.talents.flatMap(talent => {
      const prerequisite = talentsByName.get(talent.prerequisite);
      if (!prerequisite) return [];
      const active = Number(allocation[talent.id]) > 0;
      return [`<line class="wow-companion-connector${active ? ' is-active' : ''}" marker-end="url(#companion-arrow-${currentTree.id}${active ? '-active' : ''})" x1="${prerequisite.column - 0.5}" y1="${prerequisite.row - 0.5}" x2="${talent.column - 0.5}" y2="${talent.row - 0.5}"></line>`];
    }).join('');
    const nodes = currentTree.talents.map(talent => {
      const rank = Number(allocation[talent.id]) || 0;
      const lock = companionTalentLock(talent, currentTree, allocation);
      const classes = ['wow-companion-tree-node', rank ? 'is-spent' : '', lock.locked ? 'is-locked' : ''].filter(Boolean).join(' ');
      const lockHint = lock.tierLocked
        ? `Requires ${lock.requiredPoints} points spent in this tree.`
        : lock.prerequisiteLocked ? `Requires ${talent.prerequisite} at full rank.` : '';
      const prerequisite = talent.prerequisite ? currentTree.talents.find(item => item.name === talent.prerequisite) : null;
      const rankEffects = talent.rankEffects || [];
      const tooltipData = {
        name: talent.name,
        rank,
        maxRank: talent.maxRank,
        level: state.level,
        availablePoints: treeData.availablePoints,
        currentEffect: rankEffects[rank - 1] || '',
        rankOneEffect: rankEffects[0] || '',
        nextEffect: rankEffects[rank] || '',
        requiredPoints: lock.requiredPoints,
        pointsSpent: lock.spent,
        prerequisite: talent.prerequisite || '',
        prerequisiteRank: prerequisite ? Number(allocation[prerequisite.id]) || 0 : 0,
        prerequisiteMaxRank: prerequisite?.maxRank || 0,
        locked: lock.locked
      };
      const tooltipId = `${state.classId}-companion-talent-tooltip`;
      return `<article class="${classes}" style="grid-row:${talent.row};grid-column:${talent.column}"><button type="button" class="wow-companion-tree-icon" data-companion-talent="${escapeHtml(talent.id)}" data-talent-tooltip="${escapeHtml(JSON.stringify(tooltipData))}" aria-label="Inspect ${escapeHtml(talent.name)}, rank ${rank} of ${talent.maxRank}${lockHint ? `, locked: ${lockHint}` : ''}" aria-describedby="${tooltipId}" aria-controls="${tooltipId}" aria-expanded="false" aria-pressed="${talent.id === state.selectedTalentId}">${talent.icon ? `<img src="${escapeHtml(talent.icon)}" alt="" width="56" height="56" loading="lazy">` : `<span>${escapeHtml(talent.name.slice(0, 1))}</span>`}<strong>${rank}/${talent.maxRank}</strong></button><span class="wow-companion-tree-name">${escapeHtml(talent.name)}</span></article>`;
    }).join('');
    const selectedPath = currentTree.id === tree.id;
    return `<section class="wow-companion-tree${selectedPath ? ' is-primary' : ' is-secondary'} tree-${escapeHtml(currentTree.id)}" aria-label="${escapeHtml(currentTree.name)} talent tree"${selectedPath ? ' aria-current="true"' : ''}><header><h4>${currentTree.icon ? `<img src="${escapeHtml(currentTree.icon)}" alt="" width="28" height="28" loading="lazy">` : ''}${escapeHtml(currentTree.name)}</h4><span>${selectedPath ? 'Selected path · ' : ''}${treePoints(currentTree, allocation)} points</span></header><div class="wow-companion-tree-scroll"><div class="wow-companion-tree-grid" style="--talent-columns:${maxColumn};--talent-rows:${maxRow}"><svg class="wow-companion-connectors" viewBox="0 0 ${maxColumn} ${maxRow}" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="companion-arrow-${escapeHtml(currentTree.id)}" viewBox="0 0 4 3" refX="3.4" refY="1.5" markerWidth="4" markerHeight="3" orient="auto" markerUnits="strokeWidth"><path d="M 0 0 L 4 1.5 L 0 3 z" fill="#49657f"></path></marker><marker id="companion-arrow-${escapeHtml(currentTree.id)}-active" viewBox="0 0 4 3" refX="3.4" refY="1.5" markerWidth="4" markerHeight="3" orient="auto" markerUnits="strokeWidth"><path d="M 0 0 L 4 1.5 L 0 3 z" fill="#d6a34e"></path></marker></defs>${connectors}</svg>${nodes}</div></div></section>`;
  };
  const visibleTrees = allTrees?.length ? allTrees : [tree];
  const selectedRank = selectedTalent ? Number(allocation[selectedTalent.id]) || 0 : 0;
  const selectedLock = selectedTalent ? companionTalentLock(selectedTalent, selectedTree, allocation) : null;
  const detail = selectedTalent ? `<aside class="wow-companion-talent-detail" aria-live="polite"><div class="wow-companion-talent-detail-heading">${selectedTalent.icon ? `<img src="${escapeHtml(selectedTalent.icon)}" alt="" width="48" height="48">` : ''}<div><h4>${escapeHtml(selectedTalent.name)}</h4><p>Rank ${selectedRank} / ${selectedTalent.maxRank}</p></div></div><p>${escapeHtml(selectedTalent.rankEffects?.[Math.max(0, selectedRank - 1)] || selectedTalent.rankEffects?.[0] || 'Description not recorded.')}</p>${selectedTalent.rankEffects?.length > 1 ? `<ol>${selectedTalent.rankEffects.map((effect, index) => `<li${index + 1 === selectedRank ? ' aria-current="true"' : ''}><strong>Rank ${index + 1}:</strong> ${escapeHtml(effect)}</li>`).join('')}</ol>` : ''}${selectedLock?.locked ? `<p class="wow-companion-tree-lock-note">${selectedLock.tierLocked ? `Spend ${selectedLock.requiredPoints} points in this tree to unlock this row.` : `Requires ${escapeHtml(selectedTalent.prerequisite)} at full rank.`}</p>` : ''}</aside>` : '';
  const tooltip = `<div class="wow-companion-talent-tooltip" id="${state.classId}-companion-talent-tooltip" data-companion-talent-tooltip role="dialog" aria-label="Talent details" hidden></div>`;
  return `<div class="wow-companion-tree-layout" data-companion-tree-layout><div class="wow-companion-tree-stack">${visibleTrees.map(renderTree).join('')}</div>${detail}${tooltip}</div>`;
}

const WARRIOR_STAT_SYMBOLS = {
  strength: '<path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/>',
  agility: '<path d="M20.5 3.5C14 3 7 6 5.2 11.1 3.9 14.8 6 18 9.5 18c5.1 0 8.6-7.6 11-14.5Z"/><path d="M4 21 14.8 10.2M8 17l-1-4M12 13l-1-4"/>',
  stamina: '<path d="M20.8 8.8c0 4.1-8.8 11-8.8 11s-8.8-6.9-8.8-11a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2Z"/>',
  'attack-power': '<path d="m4 3 17 18M20 3 3 20M3 3l4 1 1 4M17 17l1 4 4 1M21 3l-4 1-1 4M7 17l-1 4-4 1"/>',
  'critical-strike': '<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>',
  'hit-chance': '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M12 10v4M10 12h4"/>',
  'weapon-damage': '<path d="M14 4 20 2l2 2-2 6-3-3-9 9-2-2 9-9-1-1Z"/><path d="m6 14-4 4 4 4 4-4"/>',
  expertise: '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="4"/><path d="m14 10 7-7M17 3h4v4"/>',
  defense: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/>',
  armor: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m8 11 2.5 2.5L16 8"/>',
  'block-value': '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m8 12 2.5 2.5L16 9"/><path d="M12 5v3"/>'
};

Object.assign(WARRIOR_STAT_SYMBOLS, {
  'spell-power': '<path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/>',
  'healing-power': '<path d="M20.8 8.8c0 4.1-8.8 11-8.8 11s-8.8-6.9-8.8-11a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2Z"/><path d="M12 8v6M9 11h6"/>',
  intellect: '<path d="M12 3a7 7 0 0 0-4 12.7V19h8v-3.3A7 7 0 0 0 12 3Z"/><path d="M9 22h6M9 19h6M9 10a3 3 0 0 1 3-3"/>',
  spirit: '<path d="M12 22c4-4 6-7 6-11a6 6 0 0 0-12 0c0 4 2 7 6 11Z"/><path d="M12 17c-2-2-2-4 0-6 2 2 2 4 0 6Z"/>',
  mp5: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2M8 2h8"/>',
  haste: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2M4 4l2 2M20 4l-2 2"/>',
  'weapon-speed': '<path d="m14 4 6-2 2 2-2 6-3-3-9 9-2-2 9-9-1-1Z"/><circle cx="6" cy="18" r="4"/><path d="M6 16v2l1 1"/>'
});

function renderWarriorStatSymbol(statId) {
  const paths = WARRIOR_STAT_SYMBOLS[statId];
  if (!paths) return `<span class="wow-stat-symbol is-missing" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><path d="M12 8v5m0 3h.01"/></svg></span>`;
  return `<span class="wow-stat-symbol is-${statId}" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths}</svg></span>`;
}

function renderStatsGuide(statsGuide, priority, escapeHtml) {
  if (!statsGuide || !priority) return '';
  const renderGroup = group => group.ranked === false
    ? `<section class="wow-stat-priority-group"><h4>${escapeHtml(group.label)}</h4><ul>${group.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>`
    : renderPriority(group.label, group.items);
  const renderPriority = (title, items) => `<section class="wow-stat-priority-group"><h4>${escapeHtml(title)}</h4><ol>${items.map((item, index) => {
    const orderFill = Math.round(((items.length - index) / items.length) * 100);
    return `<li><span class="wow-stat-priority-rank" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span><span class="wow-stat-priority-label">${escapeHtml(item)}</span><span class="wow-stat-order-bar" aria-hidden="true"><span style="width:${orderFill}%"></span></span></li>`;
  }).join('')}</ol></section>`;
  const priorities = priority.groups
    ? priority.groups.map(renderGroup).join('')
    : priority.items
      ? priority.ranked === false
        ? renderGroup({ label: priority.label, items: priority.items, ranked: false })
        : renderPriority(priority.label, priority.items)
    : `${renderPriority('Threat & damage', priority.offense || [])}${renderPriority('Survival', priority.defense || [])}`;
  const rows = (statsGuide.attributes || []).map(stat => {
    const when = stat.whenBySpecialization?.[priority.id] || stat.when;
    return `<li class="wow-stat-row" data-stat-id="${escapeHtml(stat.id)}">${renderWarriorStatSymbol(stat.id)}<strong>${escapeHtml(stat.name)}</strong><span><span>${escapeHtml(stat.summary)}</span>${when ? `<small><strong>When it matters:</strong> ${escapeHtml(when)}</small>` : ''}</span></li>`;
  }).join('');
  const explanations = (statsGuide.explanations || []).map(item => `<details class="wow-stat-explanation"><summary>${escapeHtml(item.title)}</summary><p>${escapeHtml(item.text)}</p></details>`).join('');
  const priorityLegend = priority.legend || (priority.ranked === false ? 'Leveling stat options · no verified ranking' : 'Bars show ordering, not numerical stat weights.');
  return `<div class="wow-stats-guide" data-stats-specialization="${escapeHtml(priority.id || '')}" data-stats-level="${Number(priority.level) || 60}"><section class="wow-stat-priority"><div class="wow-stat-section-heading"><h4>${escapeHtml(priority.label || 'Specialization priority')}</h4><span>Level ${Number(priority.level) || 60} · ${priorityLegend}</span></div>${priority.note ? `<p class="wow-stat-priority-note">${escapeHtml(priority.note)}</p>` : ''}${priority.thresholdNote ? `<p class="wow-stat-threshold-note">${escapeHtml(priority.thresholdNote)}</p>` : ''}<div class="wow-stat-priority-groups">${priorities}</div></section><section class="wow-stat-attributes"><h4>${escapeHtml(statsGuide.className || 'Warrior')} attributes</h4><ul class="wow-stat-rows">${rows}</ul></section><section class="wow-stat-explanations"><h4>Mechanics &amp; context</h4>${explanations}</section><section class="wow-stat-upgrade"><h4>What should I upgrade next?</h4><p>${escapeHtml(statsGuide.upgradeAdvice || 'No upgrade advice is recorded.')}</p></section></div>`;
}

// Small class-neutral templates keep equivalent class guides on the same HTML contract.
function renderGuideSectionHeading(title, meta = '', escapeHtml = value => String(value ?? ''), className = '') {
  return `<div class="wow-guide-section-heading${className ? ` ${className}` : ''}"><h4>${escapeHtml(title)}</h4>${meta ? `<span>${escapeHtml(meta)}</span>` : ''}</div>`;
}

function renderGuideMetadataRows(rows, escapeHtml, className = '') {
  return `<dl class="${className ? `${className} ` : ''}wow-guide-metadata">${rows.filter(([, value]) => value != null && value !== '').map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`;
}

function renderGuideExpandableDetails(label, content, className = '') {
  return content ? `<details class="wow-guide-details${className ? ` ${className}` : ''}"><summary>${label}</summary>${content}</details>` : '';
}

function renderGuideEmptyState(message, escapeHtml, className = '') {
  return `<p class="wow-guide-empty${className ? ` ${className}` : ''}" role="status">${escapeHtml(message)}</p>`;
}

function renderEquipmentRecommendationCard(item, context, escapeHtml) {
  const { classLabel, level, status, itemName, explanation, dungeonLink, questLinkRow } = context;
  const specializationNames = (item.specializations || []).map(id => ({
    elemental: 'Elemental', enhancement: 'Enhancement', restoration: 'Restoration',
    arcane: 'Arcane', fire: 'Fire', frost: 'Frost', arms: 'Arms', fury: 'Fury', protection: 'Protection',
    'beast-mastery': 'Beast Mastery', marksmanship: 'Marksmanship', survival: 'Survival'
  }[id] || id));
  const facts = [
    ['Slot', item.slot],
    ['Required level', Number.isFinite(item.requiredLevel) ? `Level ${item.requiredLevel}` : classLabel === 'Shaman' ? 'Not verified in item record' : 'Not listed in item record'],
    ['Guide timing', Number.isFinite(item.availabilityLevel) ? `Level ${item.availabilityLevel} (not an item requirement)` : ''],
    ['Class proficiency', item.proficiencyRequirement],
    ['Suitable for', specializationNames.join(' · ') || (item.specializations ? 'Not recorded' : '')],
    ['Faction', item.faction],
    ['Guide bracket', item.recommendationBracket],
    ['Item level', Number.isFinite(item.itemLevel) ? String(item.itemLevel) : '']
  ];
  const attributes = item.attributes?.length ? item.attributes.map(attribute => `<li>${escapeHtml(attribute)}</li>`).join('') : '<li>No item attributes are recorded.</li>';
  const advanced = [dungeonLink, questLinkRow, explanation].filter(Boolean).join('');
  const marker = classLabel === 'Shaman' ? ' wow-shaman-gear-item' : '';
  const slotMarker = classLabel === 'Shaman' ? ' wow-shaman-gear-slot-label' : '';
  const metadataClass = classLabel === 'Shaman' ? 'wow-shaman-gear-facts' : 'wow-warrior-gear-item-facts';
  return `<article class="wow-warrior-gear-item${marker}" data-gear-category="${escapeHtml(item.category)}" data-gear-slot="${escapeHtml(item.slot)}"><header><div class="wow-warrior-gear-item-title"><h5>${itemName}</h5><span class="wow-warrior-gear-slot${slotMarker}">${escapeHtml(item.slot)}</span></div><span class="wow-warrior-gear-status">${escapeHtml(status)}</span></header>${renderGuideMetadataRows(facts, escapeHtml, metadataClass)}<section class="wow-warrior-gear-attributes${classLabel === 'Shaman' ? ' wow-shaman-gear-attributes' : ''}"><h6>Important attributes</h6><ul>${attributes}</ul></section><section class="wow-warrior-gear-acquisition${classLabel === 'Shaman' ? ' wow-shaman-gear-acquisition' : ''}"><h6>Acquisition</h6><p>${escapeHtml(item.acquisition || 'Acquisition method not recorded.')}</p></section>${renderGuideExpandableDetails('Advanced details', advanced, `wow-warrior-gear-details${classLabel === 'Shaman' ? ' wow-shaman-gear-details' : ''}`)}</article>`;
}

export function renderWarriorGearGuide(gearGuide, level, selectedFilter, escapeHtml) {
  const items = gearGuide.items || [];
  const classLabel = gearGuide.classLabel || 'Warrior';
  const isShaman = classLabel === 'Shaman';
  const visibleItems = selectedFilter === 'all' ? items : items.filter(item => item.category === selectedFilter);
  const categories = [
    ['all', 'All'],
    ['weapon', 'Weapons'],
    ['armor', 'Armor'],
    ['accessory', 'Accessories']
  ];
  const categorized = items.reduce((result, item) => {
    (result[item.category] ||= []).push(item);
    return result;
  }, {});
  const adviceRows = [];
  if (gearGuide.weaponType) adviceRows.push(['Weapon type', gearGuide.weaponType]);
  else if (Number.isFinite(gearGuide.dualWieldLevel)) {
    adviceRows.push(['Weapon type', level < gearGuide.dualWieldLevel ? gearGuide.weaponBeforeDualWield : gearGuide.weaponAfterDualWield]);
  }
  if (gearGuide.weaponAdvice) adviceRows.push(['Damage & speed', gearGuide.weaponAdvice]);
  if (gearGuide.importantAttributes) adviceRows.push(['Important attributes', gearGuide.importantAttributes]);
  if (gearGuide.armorAdvice) adviceRows.push(['Armor type', gearGuide.armorAdvice]);
  if (gearGuide.survivabilityAdvice) adviceRows.push(['Survivability', gearGuide.survivabilityAdvice]);
  if (classLabel === 'Hunter' && gearGuide.ammunitionAdvice) adviceRows.push(['Ammunition', gearGuide.ammunitionAdvice]);
  if (gearGuide.levelAdvice) adviceRows.push(['For this level', gearGuide.levelAdvice]);
  const eligibleItemCount = items.filter(item => Number.isFinite(item.requiredLevel) && item.requiredLevel <= level).length;
  const shamanGearSummary = isShaman
    ? `<section class="wow-shaman-gear-summary"><div><p class="wow-companion-kicker">${escapeHtml(({ elemental: 'Elemental', enhancement: 'Enhancement', restoration: 'Restoration' })[gearGuide.specializationId] || 'Shaman')} · level ${level}</p><h4>Gear plan</h4></div><div class="wow-shaman-gear-summary-grid"><div><h5>Weapon approach</h5><p>${escapeHtml(gearGuide.weaponType || 'No verified weapon guidance is recorded.')}</p></div><div><h5>Primary attributes</h5><p>${escapeHtml(gearGuide.importantAttributes || 'No verified attribute guidance is recorded.')}</p></div><div><h5>Armor progression</h5><p>${escapeHtml(gearGuide.armorAdvice || 'No verified armor progression is recorded.')}</p></div><div><h5>What matters now</h5><p>${eligibleItemCount ? `${eligibleItemCount} listed item${eligibleItemCount === 1 ? '' : 's'} meet recorded equip requirements at this level. Compare same-slot stats and acquisition; no item is ranked as best.` : 'No listed item has a recorded equip requirement met at this level. Review unverified requirements and guide timing separately.'}</p></div></div></section>`
    : '';
  const advice = isShaman ? shamanGearSummary : adviceRows.length
    ? `<section class="wow-warrior-gear-advice"><h4>What should I equip?</h4><dl>${adviceRows.map(([label, text]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(text)}</dd></div>`).join('')}</dl></section>`
    : `<section class="wow-warrior-gear-advice"><h4>What should I equip?</h4><p>${escapeHtml(gearGuide.availabilityMessage || 'No verified equipment guidance is recorded for this specialization.')}</p></section>`;
  const renderItem = item => {
    const hasRequirement = Number.isFinite(item.requiredLevel);
    const requirement = hasRequirement ? `Level ${item.requiredLevel}` : 'Not listed in item record';
    const availabilityLevel = hasRequirement ? item.requiredLevel : Number.isFinite(item.availabilityLevel) ? item.availabilityLevel : null;
    const availabilityText = hasRequirement ? `Available at ${requirement}` : Number.isFinite(item.availabilityLevel)
      ? `Source available from level ${item.availabilityLevel}`
      : 'Source level not listed';
    const status = isShaman
      ? hasRequirement ? level >= item.requiredLevel ? 'Available · requirement met' : `Upcoming · requires level ${item.requiredLevel}`
        : Number.isFinite(item.availabilityLevel) ? level < item.availabilityLevel ? `Upcoming suggestion · from level ${item.availabilityLevel}; requirement unverified` : `Suggested from level ${item.availabilityLevel} · requirement unverified`
          : 'Item requirement unverified'
      : !hasRequirement ? availabilityLevel != null && level < availabilityLevel
        ? `Upcoming · ${availabilityText}; item requirement unverified` : 'Item requirement unverified'
        : level >= availabilityLevel ? `Available now · ${availabilityText}` : `Upcoming · ${availabilityText}`;
    const itemName = item.sourceUrl
      ? `<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name)}</a>`
      : escapeHtml(item.name);
    const bracket = item.recommendationBracket ? `<span><strong>Bracket</strong>Levels ${escapeHtml(item.recommendationBracket)}</span>` : '';
    const explanation = item.whyUseful ? `<p><strong>${escapeHtml(classLabel)} value</strong> ${escapeHtml(item.whyUseful)}</p>` : '';
    const dungeon = item.dungeonId ? gearGuide.dungeons?.find(record => record.id === item.dungeonId) : null;
    const dungeonName = isShaman ? dungeon?.name || dungeon?.full?.name || dungeon?.detail?.name || item.dungeonId : dungeon?.name;
    const dungeonLink = dungeon ? `<p><strong>Related dungeon</strong> <a href="#game/world-of-warcraft/dungeons/${escapeHtml(dungeon.id)}">${escapeHtml(dungeonName)}</a></p>` : '';
    const questLinks = item.questIds?.map(id => gearGuide.questReferences?.find(quest => quest.id === id && (!quest.faction || quest.faction === gearGuide.faction)))
      .filter(Boolean);
    const questLinkRow = questLinks?.length ? `<p><strong>Related quest</strong> ${questLinks.map(quest => `<a href="${escapeHtml(quest.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(quest.name)}</a>`).join(' · ')}</p>` : '';
    return renderEquipmentRecommendationCard(item, { classLabel, level, status, itemName, explanation, dungeonLink, questLinkRow }, escapeHtml);
  };
  const groupLevel = item => Number.isFinite(item.requiredLevel) ? item.requiredLevel
    : !isShaman && Number.isFinite(item.availabilityLevel) ? item.availabilityLevel : null;
  const groups = isShaman ? [
    ['available', 'Available · verified requirement met', visibleItems.filter(item => Number.isFinite(item.requiredLevel) && item.requiredLevel <= level)],
    ['upcoming', 'Upcoming · verified level requirement', visibleItems.filter(item => Number.isFinite(item.requiredLevel) && item.requiredLevel > level)],
    ['suggested', 'Upcoming · suggested guide timing', visibleItems.filter(item => !Number.isFinite(item.requiredLevel) && Number.isFinite(item.availabilityLevel) && item.availabilityLevel > level)],
    ['unknown', 'Equipment with unverified requirements', visibleItems.filter(item => !Number.isFinite(item.requiredLevel) && !(Number.isFinite(item.availabilityLevel) && item.availabilityLevel > level))]
  ] : [
    ['available', 'Available now', visibleItems.filter(item => Number.isFinite(item.requiredLevel) && item.requiredLevel <= level).sort((left, right) => left.requiredLevel - right.requiredLevel)],
    ['upcoming', 'Upcoming upgrades', visibleItems.filter(item => groupLevel(item) != null && groupLevel(item) > level).sort((left, right) => groupLevel(left) - groupLevel(right))],
    ['unknown', 'Item requirements unverified', visibleItems.filter(item => !Number.isFinite(item.requiredLevel) && !(Number.isFinite(item.availabilityLevel) && item.availabilityLevel > level))]
  ];
  const populatedGroups = groups.filter(([, , groupItems]) => groupItems.length);
  const renderGroupItems = groupItems => groupItems.map(renderItem).join('');
  const equipment = populatedGroups.map(([id, title, groupItems]) => `<section class="wow-warrior-gear-group" data-gear-group="${id}"><h5>${escapeHtml(title)}</h5>${renderGroupItems(groupItems)}</section>`).join('');
  const filterButtons = categories.map(([category, label]) => `<button type="button" data-companion-gear-filter="${category}" aria-pressed="${category === selectedFilter}">${label}</button>`).join('');
  const noItems = !items.length;
  const noVisibleItems = !visibleItems.length;
  const accessorySlots = ['Ring', 'Necklace', 'Trinket', 'Cloak'];
  const categorySlots = gearGuide.slotCoverage?.filter(slot => selectedFilter === 'all' ? true : selectedFilter === 'armor' ? !accessorySlots.includes(slot) : selectedFilter === 'accessory' ? accessorySlots.includes(slot) : false) || [];
  const unrecordedSlots = categorySlots.filter(slot => !items.some(item => item.slot === slot));
  const unrecordedSlotDetails = isShaman && unrecordedSlots.length
    ? `<details class="wow-shaman-gear-empty-slots"><summary>Slots without verified recommendations · ${unrecordedSlots.length}</summary><div>${unrecordedSlots.map(slot => `<div><strong>${escapeHtml(slot)}</strong><span>No verified Shaman item is recorded for this slot.</span></div>`).join('')}</div></details>`
    : '';
  const emptyMessage = noItems
    ? gearGuide.availabilityMessage || 'No verified item-by-item recommendations are recorded for this specialization.'
    : noVisibleItems && unrecordedSlots.length
      ? `${gearGuide.emptyState || `No verified ${classLabel} recommendation is recorded.`} Slots without records: ${unrecordedSlots.join(', ')}.`
      : 'No verified recommendations are recorded in this equipment category.';
  const rationale = gearGuide.upgradeRationale
    ? isShaman ? `<details class="wow-shaman-gear-rationale"><summary>How to read these recommendations</summary><p>${escapeHtml(gearGuide.upgradeRationale)}</p></details>`
      : `<p class="wow-warrior-gear-rationale"><strong>Why upgrades matter</strong> ${escapeHtml(gearGuide.upgradeRationale)}</p>`
    : '';
  return `<div class="wow-warrior-gear-guide${isShaman ? ' wow-shaman-gear-guide' : ''}" data-warrior-gear-guide>${advice}<section class="wow-warrior-gear-upgrades">${renderGuideSectionHeading(isShaman ? 'Equipment recommendations' : 'Equipment upgrades', `Level ${level} · verified records only`, escapeHtml, 'wow-warrior-gear-section-heading')}<div class="wow-warrior-gear-filter" role="group" aria-label="Filter equipment by type">${filterButtons}</div><p class="wow-warrior-gear-empty" data-gear-filter-empty role="status"${noVisibleItems ? '' : ' hidden'}>${escapeHtml(emptyMessage)}</p><div class="wow-warrior-gear-groups"${noVisibleItems ? ' hidden' : ''}>${equipment}</div>${unrecordedSlotDetails}${rationale}</section></div>`;
}

function renderOverviewHighlights(highlights, escapeHtml) {
  const renderPanel = (kind, title, sign, items) => `<section class="wow-warrior-overview-points is-${kind}"><h4><span aria-hidden="true">${sign}</span>${title}</h4><ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>`;
  return `<div class="wow-warrior-overview-panels">${renderPanel('strengths', 'Strengths', '+', highlights.strengths)}${renderPanel('weaknesses', 'Weaknesses', '−', highlights.weaknesses)}</div>`;
}

function renderWarriorCombatGuide(data, escapeHtml) {
  if (!data.specializationName) return `<div class="wow-warrior-combat"><p class="wow-warrior-combat-empty" role="status">${escapeHtml(data.availabilityMessage)}</p></div>`;
  const abilityByName = new Map(data.abilities.map(ability => [ability.name, ability]));
  const renderAbility = (name, index, reason) => {
    const ability = abilityByName.get(name) || { name, availability: 'unverified', unlockLevel: null, description: 'No verified ability description is available in the loaded project data.', icon: '' };
    const stateClass = ability.newAtLevel ? ' is-new' : ability.availability === 'available' ? ' is-available' : ability.availability === 'upcoming' ? ' is-upcoming is-locked' : ' is-unverified';
    const level = Number.isFinite(ability.unlockLevel) ? `Minimum level ${ability.unlockLevel}` : 'Minimum level unverified';
    const status = ability.newAtLevel ? 'New at this level · available now' : ability.availability === 'available' ? `Available now · ${level}` : ability.availability === 'upcoming' ? `Upcoming · ${level}` : 'Availability unverified';
    const usableReason = ability.availability === 'upcoming' ? `Upcoming: ${reason}` : ability.availability === 'unverified' ? `Confirm that this ability is trained and its requirements are met before use. ${reason}` : reason;
    const icon = ability.icon ? `<img src="${escapeHtml(ability.icon)}" alt="" loading="lazy">` : `<span aria-hidden="true">${escapeHtml(name.split(/\s+/).map(word => word[0]).join('').slice(0, 2))}</span>`;
    return `<li class="wow-warrior-combat-step${stateClass}" data-ability-availability="${ability.availability}"><span class="wow-warrior-combat-number" aria-hidden="true">${index + 1}</span><span class="wow-warrior-combat-icon">${icon}</span><div class="wow-warrior-combat-step-content"><div class="wow-warrior-combat-ability-line"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(status)}</span></div><p><strong>Does:</strong> ${escapeHtml(ability.description)}</p><p><strong>When to use:</strong> ${escapeHtml(usableReason)}</p><p class="wow-warrior-combat-minimum-level">${escapeHtml(level)}</p></div></li>`;
  };
  const section = (title, steps) => `<section class="wow-warrior-combat-section"><h4>${title}</h4>${steps.length ? `<ol>${steps.map((step, index) => renderAbility(step.ability, index, step.when)).join('')}</ol>` : '<p class="wow-warrior-combat-empty">No verified priorities are recorded for this situation.</p>'}</section>`;
  const opening = data.opening.length ? `<section class="wow-warrior-combat-opening"><h4>Opening a Fight</h4><ol>${data.opening.map((step, index) => renderAbility(step.ability, index, step.when)).join('')}</ol><p>Use this as a practical opener when conditions fit, not a fixed rotation.</p></section>` : '';
  return `<div class="wow-warrior-combat" data-warrior-combat data-combat-level="${data.level}" data-combat-specialization="${escapeHtml(data.specializationId)}"><p class="wow-warrior-combat-disclosure">Level ${data.level} · ${escapeHtml(data.specializationName)} · Context-based priority list, not a fixed rotation. Use the highest available action that fits the situation; this is not a fixed sequence that must be repeated.</p><h4 class="wow-warrior-combat-priority-title">Combat Priority</h4><div class="wow-warrior-combat-grid">${section('Single target', data.singleTarget)}${section('Multiple enemies', data.multipleEnemies)}${section('Defensive situations', data.defensive)}</div>${opening}<section class="wow-warrior-combat-rage"><h4>Rage Management</h4><p>${escapeHtml(data.rageManagement)}</p></section></div>`;
}

function renderShamanCombatGuide(data, escapeHtml, checklistProgress = []) {
  if (!data.specializationName) return `<div class="wow-warrior-combat"><p class="wow-warrior-combat-empty" role="status">${escapeHtml(data.availabilityMessage)}</p></div>`;
  const abilities = new Map(data.abilities.map(ability => [ability.name, ability]));
  const statusFor = ability => ability.availability === 'available'
    ? 'Available'
    : ability.availability === 'quest-required'
      ? 'Quest required'
      : ability.availability === 'upcoming'
        ? `Upcoming · level ${ability.unlockLevel}`
        : 'Unlock data not verified';
  const renderStep = (step, index) => {
    const ability = abilities.get(step.ability);
    if (!ability) return '';
    const stateClass = ability.availability === 'available' ? ' is-available' : ability.availability === 'quest-required' ? ' is-upcoming' : ' is-unverified';
    const requirements = ability.abilityRecord
      ? `${ability.abilityRecord.quest ? `Complete ${ability.abilityRecord.quest}` : `Requires ${ability.abilityRecord.totemItem || 'the relevant totem item'}`}; level ${ability.unlockLevel} requirement met.`
      : ability.unlockLevel ? `Spell or talent unlocks at level ${ability.unlockLevel}.` : 'Unlock requirement is not recorded.';
    const icon = ability.icon ? `<img data-shaman-combat-icon src="${escapeHtml(ability.icon)}" alt="" loading="lazy">` : '';
    return `<li class="wow-warrior-combat-step${stateClass}" data-ability-name="${escapeHtml(step.ability)}" data-ability-availability="${ability.availability}"><span class="wow-warrior-combat-number" aria-label="Priority ${index + 1}">${index + 1}</span><span class="wow-warrior-combat-icon">${icon}</span><div class="wow-warrior-combat-step-content"><div class="wow-warrior-combat-ability-line"><strong>${escapeHtml(step.ability)}</strong> <span class="wow-shaman-combat-status">${escapeHtml(statusFor(ability))}</span> ${ability.rank > 0 ? `<span class="wow-shaman-combat-rank">Rank ${ability.rank}</span>` : ''}</div><p class="wow-shaman-combat-when"><strong>When to use:</strong> ${escapeHtml(step.when)}</p><details><summary>Ability details</summary><p>${escapeHtml(ability.description || 'No verified tooltip description is available.')}</p><p>${escapeHtml([ability.mana, requirements].filter(Boolean).join(' · '))}</p></details></div></li>`;
  };
  const section = (title, steps, wide = false) => `<section class="wow-warrior-combat-section wow-shaman-combat-section${wide ? ' is-wide' : ''}"><h4>${escapeHtml(title)}</h4>${steps.length ? `<ol>${steps.map(renderStep).join('')}</ol>` : '<p class="wow-warrior-combat-empty">No matching priorities are available at this level.</p>'}</section>`;
  const opening = data.opening.length
    ? `<section class="wow-warrior-combat-opening wow-shaman-combat-opening"><h4>Before a Fight</h4><ol>${data.opening.map(renderStep).join('')}</ol></section>`
    : '<section class="wow-warrior-combat-opening wow-shaman-combat-opening"><h4>Before a Fight</h4><p>No documented opener is available for this level and specialization.</p></section>';
  const upcoming = data.upcoming.length ? `<section class="wow-warrior-combat-opening wow-shaman-combat-upcoming"><h4>Upcoming Abilities &amp; Quest Locks</h4><ul class="wow-shaman-upcoming-list">${data.upcoming.map(ability => `<li data-ability-name="${escapeHtml(ability.name)}" data-ability-availability="${ability.availability}"><strong>${escapeHtml(ability.name)}</strong><span class="wow-shaman-combat-status">${escapeHtml(statusFor(ability))}</span>${ability.rank > 0 ? `<span class="wow-shaman-combat-rank">Rank ${ability.rank}</span>` : ''}</li>`).join('')}</ul></section>` : '';
  const totemCards = data.totems.map(totem => {
    const ability = totem.ability;
    const specNames = totem.specializations.map(id => ({ elemental: 'Elemental', enhancement: 'Enhancement', restoration: 'Restoration' })[id]).join(', ');
    const iconSource = totem.icon || ability.icon;
    const icon = iconSource ? `<img data-shaman-combat-icon src="${escapeHtml(iconSource)}" alt="" loading="lazy">` : '';
    const questRecord = Object.values(data.totemQuests || {}).find(record => record.name === totem.quest);
    const questCompleted = Boolean(questRecord && checklistProgress.includes(questRecord.checklistId));
    const questLevel = questRecord?.requiredLevel ?? questRecord?.level;
    const questEligible = questLevel != null && data.level >= questLevel;
    const levelStatus = questLevel == null ? 'Quest level not verified'
      : questEligible ? `Level ${questLevel} eligibility met` : `Requires level ${questLevel}`;
    const questStatus = totem.quest ? questCompleted ? 'Quest completion marked complete' : 'Quest not marked complete' : `Spell level ${ability.unlockLevel} requirement met`;
    return `<article class="wow-shaman-totem-card" data-totem-id="${escapeHtml(totem.id)}" data-totem-element="${escapeHtml(totem.element)}" data-totem-level="${ability.unlockLevel}" data-quest-completed="${questCompleted}" data-ability-availability="${totem.quest ? 'quest-required' : 'available'}"><div class="wow-shaman-totem-heading"><span class="wow-warrior-combat-icon">${icon}</span><div><p class="wow-shaman-totem-meta">${escapeHtml(totem.element)} Totem · Level ${ability.unlockLevel}${ability.rank > 1 ? ` · Rank ${ability.rank}` : ''}</p><h5>${escapeHtml(totem.name)}</h5></div></div><div class="wow-shaman-totem-status"><span class="wow-shaman-totem-quest-status">${escapeHtml(questStatus)}</span>${totem.quest ? ` <span class="wow-shaman-totem-level-status">${escapeHtml(levelStatus)}</span>` : ''}</div>${totem.quest ? '<a class="wow-shaman-totem-quest-link" href="#game/world-of-warcraft/classes/shaman" data-companion-tab="leveling">Open Shaman quest checklist</a>' : ''}<p class="wow-shaman-totem-effect"><strong>Effect:</strong> ${escapeHtml(ability.description || 'Tooltip details are not recorded.')}</p><p class="wow-shaman-totem-for"><strong>Mana:</strong> ${escapeHtml(ability.mana || 'Cost not verified')} <span aria-hidden="true">·</span> <strong>For:</strong> ${escapeHtml(specNames)}</p><details><summary>Usage, alternatives and requirements</summary><p><strong>When to use:</strong> ${escapeHtml(totem.use)}</p><p><strong>Prefer another totem when:</strong> ${escapeHtml(totem.alternative)}</p><p><strong>Requirement:</strong> ${escapeHtml(totem.totemItem)}${totem.quest ? ` · ${escapeHtml(totem.quest)} quest` : ''}${ability.talentId ? ' · talent allocated in the selected route' : ''}</p></details></article>`;
  }).join('');
  const upcomingTotems = data.upcomingTotems.length ? `<ul class="wow-shaman-upcoming-list">${data.upcomingTotems.slice(0, 5).map(totem => `<li data-totem-id="${escapeHtml(totem.id)}" data-totem-level="${totem.ability?.unlockLevel ?? ''}"><strong>${escapeHtml(totem.name)}</strong><span>Upcoming · level ${totem.ability?.unlockLevel ?? 'unverified'}${totem.quest ? ` · ${escapeHtml(totem.quest)} quest` : ''}</span></li>`).join('')}</ul>` : '';
  return `<div class="wow-warrior-combat wow-shaman-combat" data-shaman-combat data-combat-level="${data.level}" data-combat-specialization="${escapeHtml(data.specializationId)}"><p class="wow-warrior-combat-disclosure">Level ${data.level} · ${escapeHtml(data.specializationName)} · Level eligibility and manually marked quest completion are shown separately.</p><h4 class="wow-warrior-combat-priority-title">Combat Priorities</h4><div class="wow-warrior-combat-grid wow-shaman-combat-grid">${section('Single Target', data.singleTarget)}${section('Multiple Targets', data.multipleEnemies)}${section('Defensive & Utility', data.defensive, true)}</div>${opening}<section class="wow-warrior-combat-rage wow-shaman-mana"><h4>Mana Management</h4><p>${escapeHtml(data.resource)}</p><p>${escapeHtml(data.extraAdvice)}</p></section><section class="wow-shaman-totems"><h4>Totem Guide</h4><p>Totem spell levels show eligibility. Quest completion is tracked separately in the Shaman leveling checklist.</p>${data.totems.length ? `<div class="wow-shaman-totem-grid">${totemCards}</div>` : '<p class="wow-warrior-combat-empty">No documented totems meet this level and specialization yet.</p>'}${upcomingTotems ? `<details class="wow-shaman-totem-upcoming"><summary>Upcoming Totems</summary>${upcomingTotems}</details>` : ''}</section>${upcoming}</div>`;
}

function renderUpcomingCombatAbilities(abilities, escapeHtml, showUnknownIcon = false) {
  if (!abilities?.length) return '';
  const rows = abilities.map(ability => {
    const icon = ability.icon ? `<img src="${escapeHtml(ability.icon)}" alt="" loading="lazy">` : showUnknownIcon ? '<span role="img" aria-label="Spell icon not verified">?</span>' : '';
    const unlock = ability.availability === 'not-in-build'
      ? 'Talent-gated · not selected in the recommended route'
      : ability.unlockType === 'class-quest'
        ? ability.availability === 'quest-required'
          ? `Quest unlock · level met`
          : `Class quest · level ${ability.unlockLevel}`
        : ability.unlockType === 'talent'
          ? `Talent route · level ${ability.unlockLevel}`
          : `Trainer spell · level ${ability.unlockLevel}`;
    const explanation = ability.description || (ability.availability === 'not-in-build'
      ? 'This ability requires a talent that is not selected in the recommended route.'
      : 'Available at the recorded unlock level.');
    return `<li data-ability-name="${escapeHtml(ability.name)}" data-ability-availability="${ability.availability}"><span class="wow-warrior-combat-icon">${icon}</span><div><strong>${escapeHtml(ability.name)}</strong><span>${escapeHtml(unlock)}</span><small>${escapeHtml(explanation)}</small></div>${ability.talentMaxRank ? `<span class="wow-shaman-combat-rank">${ability.talentRank || 0}/${ability.talentMaxRank}</span>` : ''}</li>`;
  }).join('');
  return `<details class="wow-shaman-totem-upcoming"><summary>Upcoming abilities</summary><ul class="wow-shaman-upcoming-list">${rows}</ul></details>`;
}

function renderMageCombatGuide(data, escapeHtml) {
  const marker = data.classId === 'hunter' ? 'hunter' : data.classId === 'rogue' ? 'rogue' : 'mage';
  if (data.availabilityMessage) return `<div class="wow-warrior-combat wow-shaman-combat" data-${marker}-combat data-combat-level="${data.level}" data-combat-specialization="${escapeHtml(data.specializationId)}"><p class="wow-warrior-combat-empty" role="status">${escapeHtml(data.availabilityMessage)}</p></div>`;
  const section = record => {
    const steps = record.steps || [];
    const wide = ['defensiveUtility', 'beforeFight', 'manaManagement'].includes(record.id) ? ' is-wide' : '';
    const cards = steps.length ? `<ol>${steps.map((step, index) => {
      const ability = step.abilityData;
      const status = ability.availability === 'available'
        ? data.classId === 'rogue'
          ? ability.unlockType === 'talent' ? `Talent route · ${ability.talentRank}/${ability.talentMaxRank}` : `Trainer spell · level ${ability.unlockLevel}`
          : 'Available'
        : ability.availability === 'quest-required' ? `Class quest unlock · level ${ability.unlockLevel}`
          : `Upcoming · level ${ability.unlockLevel}`;
      const stateClass = ability.availability === 'available' ? ' is-available' : ' is-upcoming';
      const rankText = ability.talentMaxRank ? `Talent ${ability.talentRank}/${ability.talentMaxRank}${ability.spellRank ? ` · Spell rank ${ability.spellRank}` : ''}` : ability.spellRank ? `Rank ${ability.spellRank}` : '';
      const icon = ability.icon ? `<img data-${marker}-combat-icon src="${escapeHtml(ability.icon)}" alt="" loading="lazy">` : ['hunter', 'rogue'].includes(data.classId) ? '<span role="img" aria-label="Spell icon not verified">?</span>' : '';
      const details = [ability.description, ability.talentEffect && ability.talentEffect !== ability.description ? `Selected talent effect: ${ability.talentEffect}` : '', ability.mana,
        ability.unlockType === 'class-quest' ? `Unlock: complete the level ${ability.unlockLevel} Rogue class quest; character level alone does not grant Poisons.` : ''].filter(Boolean).join(' · ');
      return `<li class="wow-warrior-combat-step${stateClass}" data-ability-name="${escapeHtml(ability.name)}" data-ability-availability="${ability.availability}"><span class="wow-warrior-combat-number" aria-label="Priority ${index + 1}">${index + 1}</span><span class="wow-warrior-combat-icon">${icon}</span><div class="wow-warrior-combat-step-content"><div class="wow-warrior-combat-ability-line"><strong>${escapeHtml(ability.name)}</strong><span class="wow-shaman-combat-status">${escapeHtml(status)}</span>${rankText ? `<span class="wow-shaman-combat-rank">${escapeHtml(rankText)}</span>` : ''}</div><p class="wow-shaman-combat-when"><strong>When to use:</strong> ${escapeHtml(step.when)}</p><details><summary>Spell details</summary><p>${escapeHtml(details || 'No verified spell tooltip is recorded.')}</p>${ability.unlockLevel ? `<p>Available by level ${ability.unlockLevel}${ability.talentMaxRank ? ' with the selected talent route.' : '.'}</p>` : ''}</details></div></li>`;
    }).join('')}</ol>` : '<p class="wow-warrior-combat-empty">No matching priorities are available at this level.</p>';
    const advice = record.id === 'manaManagement' && data.manaAdvice ? `<p>${escapeHtml(data.manaAdvice)}</p>` : '';
    return `<section class="wow-warrior-combat-section wow-shaman-combat-section${wide}"><h4>${escapeHtml(record.title)}</h4>${advice}${cards}</section>`;
  };
  const upcoming = renderUpcomingCombatAbilities(data.upcoming, escapeHtml, ['hunter', 'rogue'].includes(data.classId));
  const petFundamentals = data.petFundamentals ? `<section class="wow-warrior-combat-section wow-shaman-combat-section is-wide" data-hunter-pet-fundamentals><h4>Pet Fundamentals</h4>${data.petFocus ? `<p><strong>${escapeHtml(data.specializationName)}:</strong> ${escapeHtml(data.petFocus)}</p>` : ''}${(data.petFundamentals.topics || []).map(topic => `<details><summary>${escapeHtml(topic.title)}</summary><p>${escapeHtml(topic.text)}</p></details>`).join('')}</section>` : '';
  return `<div class="wow-warrior-combat wow-shaman-combat" data-${marker}-combat data-combat-level="${data.level}" data-combat-specialization="${escapeHtml(data.specializationId)}"><p class="wow-warrior-combat-disclosure">Level ${data.level} · ${escapeHtml(data.specializationName)} · Spell ranks and talent access follow the local Forever client records and selected leveling route. Priorities adapt to abilities available at this level.</p>${data.mechanics ? `<p class="wow-shaman-combat-when">${escapeHtml(data.mechanics)}</p>` : ''}${data.note ? `<p class="wow-shaman-combat-when">${escapeHtml(data.note)}</p>` : ''}<h4 class="wow-warrior-combat-priority-title">Combat Priorities</h4><div class="wow-warrior-combat-grid wow-shaman-combat-grid">${data.sections.filter(record => !['beforeFight', 'manaManagement'].includes(record.id)).map(section).join('')}${data.sections.filter(record => ['beforeFight', 'manaManagement'].includes(record.id)).map(section).join('')}</div>${upcoming}${petFundamentals}</div>`;
}

function renderPaladinCombatGuide(data, escapeHtml) {
  if (data.availabilityMessage) return `<div class="wow-warrior-combat wow-shaman-combat" data-paladin-combat data-combat-level="${data.level}" data-combat-specialization="${escapeHtml(data.specializationId)}"><p class="wow-warrior-combat-empty" role="status">${escapeHtml(data.availabilityMessage)}</p></div>`;
  const sections = data.sections.map(section => {
    const wide = ['defensiveUtility','beforeFight','manaManagement'].includes(section.id) ? ' is-wide' : '';
    const cards = section.steps.length ? `<ol>${section.steps.map((step,index) => {
      const ability=step.abilityData, status=`Level ${ability.unlockLevel}${ability.spellRank ? ` · Rank ${ability.spellRank}` : ''}`;
      const details=[ability.description,ability.mana].filter(Boolean).join(' · ');
      const icon=ability.icon ? `<img src="${escapeHtml(ability.icon)}" alt="" loading="lazy">` : '<span role="img" aria-label="Spell icon not verified">?</span>';
      return `<li class="wow-warrior-combat-step is-available" data-ability-name="${escapeHtml(ability.name)}" data-ability-availability="available"><span class="wow-warrior-combat-number" aria-label="Priority ${index+1}">${index+1}</span><span class="wow-warrior-combat-icon">${icon}</span><div class="wow-warrior-combat-step-content"><div class="wow-warrior-combat-ability-line"><strong>${escapeHtml(ability.name)}</strong><span class="wow-shaman-combat-status">${escapeHtml(status)}</span></div><p class="wow-shaman-combat-when"><strong>When to use:</strong> ${escapeHtml(step.when)}</p><details><summary>Spell details</summary><p>${escapeHtml(details || 'No verified spell tooltip is recorded.')}</p></details></div></li>`;
    }).join('')}</ol>` : '<p class="wow-warrior-combat-empty">No verified priorities available at this level.</p>';
    return `<section class="wow-warrior-combat-section wow-shaman-combat-section${wide}"><h4>${escapeHtml(section.title)}</h4>${section.id==='manaManagement' ? `<p>${escapeHtml(data.manaAdvice || '')}</p>` : ''}${cards}</section>`;
  }).join('');
  return `<div class="wow-warrior-combat wow-shaman-combat" data-paladin-combat data-combat-level="${data.level}" data-combat-specialization="${escapeHtml(data.specializationId)}"><p class="wow-warrior-combat-disclosure">Level ${data.level} · ${escapeHtml(data.specializationName)} · Spell ranks and learned levels use the local WoW: Forever client snapshot.</p><p class="wow-shaman-combat-when">An outlined ? marks an ability whose matching local spell icon is not verified.</p>${data.note ? `<p class="wow-shaman-combat-when">${escapeHtml(data.note)}</p>` : ''}<h4 class="wow-warrior-combat-priority-title">Combat Priorities</h4><div class="wow-warrior-combat-grid wow-shaman-combat-grid">${sections}</div>${renderUpcomingCombatAbilities(data.upcoming, escapeHtml)}</div>`;
}

function renderPanel(state, guideData, escapeHtml, progressionEngine = {}, storage, gearFilter = 'all', professionChoice = 'mining-blacksmithing', checklistProgress = [], checklistFilter = 'all', dungeonProgress = {}) {
  const panel = getCompanionPanel(state, guideData, progressionEngine);
  const sections = panel.sections.map(section => `<section class="wow-companion-result"><h4>${escapeHtml(section.title)}</h4>${section.text ? `<p>${escapeHtml(section.text)}</p>` : ''}${section.items?.length ? `<ul>${section.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}</section>`).join('');
  const notices = (panel.notices || []).map(notice => `<p class="wow-companion-missing" role="status">${escapeHtml(notice)}</p>`).join('');
  const treeData = panel.treeData;
  const statsPanel = panel.statsGuide ? renderStatsGuide(panel.statsGuide, panel.priority, escapeHtml) : '';
  const combatPanel = panel.warriorCombatGuide ? renderWarriorCombatGuide(panel.warriorCombatGuide, escapeHtml) : '';
  const shamanCombatPanel = panel.shamanCombatGuide ? renderShamanCombatGuide(panel.shamanCombatGuide, escapeHtml, checklistProgress) : '';
  const mageCombatPanel = panel.mageCombatGuide ? renderMageCombatGuide(panel.mageCombatGuide, escapeHtml) : '';
  const hunterCombatPanel = panel.hunterCombatGuide ? renderMageCombatGuide(panel.hunterCombatGuide, escapeHtml) : '';
  const rogueCombatPanel = panel.rogueCombatGuide ? renderMageCombatGuide(panel.rogueCombatGuide, escapeHtml) : '';
  const paladinCombatPanel = panel.paladinCombatGuide ? renderPaladinCombatGuide(panel.paladinCombatGuide, escapeHtml) : '';
  const gearPanel = panel.gearGuide ? renderWarriorGearGuide(panel.gearGuide, panel.level, gearFilter, escapeHtml) : '';
  const levelingPanel = panel.warriorLeveling ? renderWarriorLevelingGuide(panel.warriorLeveling, escapeHtml, checklistProgress, checklistFilter) : '';
  const dungeonsPanel = panel.warriorDungeons ? renderWarriorDungeonPreparation(panel.warriorDungeons, dungeonProgress, escapeHtml) : '';
  const professionsPanel = panel.warriorProfessionGuide ? renderWarriorProfessionGuide(panel.warriorProfessionGuide, professionChoice, escapeHtml, checklistProgress) : '';
  const goldFarmingPanel = panel.goldFarming ? renderGoldFarmingGuide(panel.goldFarming, escapeHtml, checklistProgress) : '';
  const shamanOverviewPanel = panel.shamanOverview ? renderShamanOverview(panel.shamanOverview, escapeHtml) : '';
  const overviewContent = panel.overviewHighlights
    ? `<div class="wow-warrior-overview"><div class="wow-warrior-overview-context">${sections}</div>${renderOverviewHighlights(panel.overviewHighlights, escapeHtml)}</div>`
    : sections;
  const nextRecommended = treeData?.recommended?.valid && treeData.recommended.nextChange
    ? `<p class="wow-companion-next-talent">Next recommended talent · Unlocks at level ${treeData.recommended.nextChange.level} · ${escapeHtml(treeData.tree.talents.find(talent => talent.id === treeData.recommended.nextChange.talentId)?.name || 'Talent')}</p>`
    : '';
  const partialBuild = treeData?.build?.coverage?.status === 'partial' ? treeData.build : null;
  const partialTarget = partialBuild?.publishedLevel60Target;
  const respecEvent = treeData?.recommended?.respecAtRequestedLevel;
  const respecNotice = respecEvent
    ? `<p class="wow-companion-note" role="status">Level ${escapeHtml(respecEvent.level)} respec: this route resets earlier talent ranks before applying its new allocation.</p>`
    : '';
  const partialCoverageNote = partialBuild
    ? state.level > partialBuild.coverage.highestDocumentedLevel
      ? `<p class="wow-companion-missing" role="status">The source-backed ${escapeHtml(partialBuild.specializationId)} order ends at level ${escapeHtml(partialBuild.coverage.highestDocumentedLevel)}. Showing its ${treeData.validation.total}-point allocation; later points are not auto-assigned.${partialTarget ? ` The source separately reports a level-60 ${escapeHtml(Object.entries(partialTarget.treePoints).map(([treeId, points]) => `${treeData.allTrees.find(tree => tree.id === treeId)?.name || treeId} ${points}`).join(' / '))} target, but does not publish an order for those points; it is not applied here.` : ''}</p>`
      : `<p class="wow-companion-missing" role="status">The source-backed ${escapeHtml(partialBuild.specializationId)} point order is documented through level ${escapeHtml(partialBuild.coverage.highestDocumentedLevel)}. Later points are left unallocated unless a complete order is verified.</p>`
    : '';
  const talentPanel = treeData ? `${treeData.tree ? renderTalentTree(state, treeData, escapeHtml) : ''}${treeData.recommended?.valid ? nextRecommended : ''}${respecNotice}${partialCoverageNote}${treeData.validation.issues.length ? `<p class="wow-companion-missing" role="status">Progression data needs review: ${escapeHtml(treeData.validation.issues.join(' '))}</p>` : ''}` : '';
  return `<h3 data-companion-heading>${escapeHtml(panel.heading)}</h3>${overviewContent || ''}${shamanOverviewPanel}${statsPanel}${combatPanel}${shamanCombatPanel}${mageCombatPanel}${hunterCombatPanel}${rogueCombatPanel}${paladinCombatPanel}${gearPanel}${levelingPanel}${dungeonsPanel}${professionsPanel}${goldFarmingPanel}${treeData ? talentPanel : ''}${panel.note ? `<p class="wow-companion-note">${escapeHtml(panel.note)}</p>` : ''}${notices}`;
}

function renderShamanOverview(data, escapeHtml) {
  const { specialization, races } = data;
  const factions = races.map(group => `<div><dt>${escapeHtml(group.faction)}</dt><dd>${escapeHtml(group.names.join(', '))}</dd></div>`).join('');
  return `<section class="wow-shaman-overview"><div class="wow-shaman-overview-card"><p class="wow-companion-kicker">${escapeHtml(specialization.role)} · Level ${data.level}</p><h4>${escapeHtml(specialization.name)}</h4><p>${escapeHtml(specialization.focus)}</p><p><strong>Talent points available:</strong> ${data.availableTalentPoints}. This is a point budget, not a recommended allocation.</p></div><div class="wow-shaman-overview-card"><h4>Totems, Mana and group play</h4><p>${escapeHtml(data.classMechanics || 'Shaman class mechanics are not yet documented.')}</p></div><div class="wow-shaman-overview-card"><h4>Playable races by faction</h4><dl>${factions || '<div><dd>Faction combinations are not yet documented.</dd></div>'}</dl></div></section>`;
}

function renderGoldFarmingGuide(selection, escapeHtml, checklistProgress = []) {
  const { level, faction, specializationId, classId, rogueGuide } = selection;
  const isHunter = classId === 'hunter';
  const isRogue = classId === 'rogue';
  const usesClassGuideSections = ['shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(classId);
  const categorySections = usesClassGuideSections
    ? [
      { title: 'Recommended for your current level', categories: ['Farming Spots', 'Class-Specific Strategies'] },
      { title: classId === 'mage' ? 'Profession-based farming' : 'Gathering professions', categories: ['Gathering Professions'] },
      { title: 'Dungeon farming', categories: ['Dungeon Farming'] },
      { title: 'Crafting and Auction House', categories: ['Crafting for Profit', 'Auction House Tips'] }
    ]
    : ['Farming Spots', 'Gathering Professions', 'Crafting for Profit', 'Dungeon Farming', 'Auction House Tips', 'Class-Specific Strategies'].map(title => ({ title, categories: [title] }));
  const matchesSelection = method => method.classes?.includes(classId)
    && (method.faction === 'Both' || method.faction === faction)
    && (!method.specializations?.length || method.specializations.includes(specializationId));
  const records = [...WOW_GOLD_FARMING_METHODS, ...(isRogue ? rogueGuide?.methods || [] : [])].filter(method => matchesSelection(method)
    && (!Number.isFinite(method.minLevel) || method.minLevel <= level)
    && (!Number.isFinite(method.maxLevel) || method.maxLevel >= level));
  const upcomingRecords = usesClassGuideSections ? [...WOW_GOLD_FARMING_METHODS, ...(isRogue ? rogueGuide?.methods || [] : [])].filter(method => matchesSelection(method)
    && (classId !== 'mage' || method.classes.length === 1)
    && Number.isFinite(method.minLevel) && method.minLevel > level).sort((left, right) => left.minLevel - right.minLevel).slice(0, 4) : [];
  const shamanGuidance = classId === 'shaman' ? WOW_GOLD_SHAMAN_GUIDANCE[specializationId] : null;
  const mageGuidance = classId === 'mage' ? WOW_GOLD_MAGE_GUIDANCE[specializationId] : null;
  const paladinGuidance = classId === 'paladin' ? WOW_GOLD_PALADIN_GUIDANCE[specializationId] : null;
  const hunterGuidance = isHunter ? WOW_GOLD_HUNTER_GUIDANCE[specializationId] : null;
  const rogueGuidance = isRogue ? rogueGuide?.specializationGuidance?.[specializationId] : null;
  const cards = categorySections.map(section => {
    const categoryRecords = records.filter(method => section.categories.includes(method.category));
    if (usesClassGuideSections && !categoryRecords.length) return '';
    return `<section class="wow-gold-category${classId === 'shaman' ? ' wow-shaman-gold-category' : ''}"><h4>${section.title}</h4>${categoryRecords.length ? `<div class="wow-gold-grid">${categoryRecords.map(method => {
      const rate = method.goldPerHour && !isHunter && !isRogue ? `<p class="wow-gold-rate"><strong>${classId === 'shaman' ? 'Creator-reported result (not verified as typical):' : 'Observed haul:'}</strong> ${escapeHtml(method.goldPerHour.amount)} · ${escapeHtml(method.goldPerHour.context)}. ${classId === 'shaman' ? 'Actual returns vary; this is not guaranteed income.' : 'Creator-reported; not a promise or typical result.'}</p>` : '';
      const specNames = method.specializations?.length ? method.specializations.map(id => ({ arms: 'Arms', fury: 'Fury', protection: 'Protection', holy: 'Holy', retribution: 'Retribution', elemental: 'Elemental', enhancement: 'Enhancement', restoration: 'Restoration', arcane: 'Arcane', fire: 'Fire', frost: 'Frost', 'beast-mastery': 'Beast Mastery', marksmanship: 'Marksmanship', survival: 'Survival' })[id] || id).join(', ') : 'All specializations';
      const levelLabel = method.levelLabel || `Levels ${method.minLevel}–${method.maxLevel}`;
      const specAdvice = method.specializationAdvice?.[specializationId];
      const containsReportedRate = method.goldPerHour || /\d+(?:\.\d+)?\s*(?:gold|g)\s*(?:\/|per )\s*(?:hour|hr)|\d+(?:\.\d+)?\s*(?:gold|g).{0,35}\d+\s*(?:minutes?|mins?)/i.test(method.instructions || '');
      const instructions = (isHunter || isRogue) && containsReportedRate
        ? `The source records a reported return for this route, but this guide omits the amount because it is not a dependable expectation${isRogue ? ' for a Rogue in the current Forever economy' : ''}. Follow the verified location and target notes, then judge your own materials and current market.`
        : method.instructions;
      const adviceLabel = ({ holy: 'Holy', protection: 'Protection', retribution: 'Retribution', elemental: 'Elemental', enhancement: 'Enhancement', restoration: 'Restoration', arcane: 'Arcane', fire: 'Fire', frost: 'Frost', 'beast-mastery': 'Beast Mastery', marksmanship: 'Marksmanship', survival: 'Survival' })[specializationId] || specNames;
      const lootValue = method.groupLoot ? `<p class="wow-gold-rate"><strong>Recorded group loot:</strong> ${escapeHtml(method.groupLoot.value)}. ${escapeHtml(method.groupLoot.context)}</p>` : '';
      const professionLink = method.professionGuideLink ? `<p><a href="#game/world-of-warcraft/classes/${isHunter ? 'hunter' : 'shaman'}" data-companion-tab="professions">Compare ${isHunter ? 'Hunter' : 'Shaman'} profession pairings →</a></p>` : '';
      const sourceLink = isRogue && method.sourceUrl ? `<p class="wow-gold-source"><a href="${escapeHtml(method.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source ↗</a></p>` : '';
      const goldChecklist = classId === 'paladin' || isHunter || isRogue ? `<fieldset class="wow-gold-checklist"><legend>Farming checklist</legend>${[['prepare', 'Clear bag space and check repairs'], ['route', 'Check route, requirements and safe pulls'], ['sell', 'Sort loot and check current sale value']].map(([task, label]) => { const taskId = `gold:${method.id}:${task}`; return `<label><input type="checkbox" data-warrior-checklist-task data-leveling-checklist-task="${escapeHtml(taskId)}"${checklistProgress.includes(taskId) ? ' checked' : ''}> ${label}</label>`; }).join('')}</fieldset>` : '';
      return `<article class="wow-gold-card${(classId === 'shaman' || classId === 'paladin' || isHunter) && method.goldPerHour ? ' is-creator-reported' : ''}"${usesClassGuideSections ? ` data-gold-method="${escapeHtml(method.id)}" data-gold-reliability="${escapeHtml(method.status || 'unverified')}"` : ''}><header><h5>${escapeHtml(method.name)}</h5><span class="wow-gold-level">${escapeHtml(levelLabel)}</span></header><dl><div class="wow-gold-location"><dt>Location</dt><dd>${escapeHtml(method.zone || 'No verified zone')}${method.location ? ` · ${escapeHtml(method.location)}` : ''}</dd></div>${method.target ? `<div><dt>Enemies / resources</dt><dd>${escapeHtml(method.target)}</dd></div>` : ''}<div><dt>Collect</dt><dd>${escapeHtml(method.collect)}</dd></div><div><dt>Requirements</dt><dd>${escapeHtml(method.requirement || 'None recorded')}</dd></div><div><dt>How it earns</dt><dd>${escapeHtml(method.earn)}</dd></div><div><dt>Group / specs</dt><dd>${escapeHtml(method.suitability)} · ${escapeHtml(specNames)}</dd></div></dl>${rate}${lootValue}<details><summary>Practical instructions and risks</summary>${method.route ? `<p><strong>Reach it:</strong> ${escapeHtml(method.route)}</p>` : ''}<p>${escapeHtml(instructions)}</p>${specAdvice ? `<p><strong>${escapeHtml(adviceLabel)} approach:</strong> ${escapeHtml(specAdvice)}</p>` : ''}${method.risks ? `<p><strong>Risks:</strong> ${escapeHtml(method.risks)}</p>` : ''}${goldChecklist}</details>${sourceLink}${professionLink}</article>`;
    }).join('')}</div>` : `<p class="wow-gold-empty">${classId === 'shaman' ? 'Not yet documented for Shaman with these selections.' : 'No matching methods for this level, faction, and specialization.'}</p>`}</section>`;
  }).join('');
  const suggestions = isRogue ? rogueGuide?.levelSuggestions || WOW_GOLD_LEVEL_SUGGESTIONS
    : classId === 'paladin' ? WOW_GOLD_PALADIN_LEVEL_SUGGESTIONS
      : isHunter ? WOW_GOLD_HUNTER_LEVEL_SUGGESTIONS : WOW_GOLD_LEVEL_SUGGESTIONS;
  const suggestion = suggestions.find(item => level >= item.min && level <= item.max);
  const otherTips = WOW_GOLD_OTHER_TIPS.map(item => `<li>${escapeHtml(item)}</li>`).join('');
  const bandLabel = suggestion.min === 60 ? 'Level 60' : `Levels ${suggestion.min}–${suggestion.max}`;
  const upcoming = upcomingRecords.length ? `<section class="wow-gold-upcoming"><h4>Coming up</h4><ul>${upcomingRecords.map(method => `<li><strong>Level ${escapeHtml(method.minLevel)} · ${escapeHtml(method.name)}</strong> — ${escapeHtml(method.zone)}. ${escapeHtml(method.levelLabel || `Available through level ${method.maxLevel ?? 60}`)}</li>`).join('')}</ul></section>` : '';
  const specializationPanel = shamanGuidance
    ? `<section class="wow-gold-shaman-focus"><h4>${escapeHtml(shamanGuidance.title)}</h4><p>${escapeHtml(shamanGuidance.text)}</p><a href="#game/world-of-warcraft/classes/shaman" data-companion-tab="professions">Open Shaman profession pairings →</a></section>`
    : mageGuidance ? `<section class="wow-gold-shaman-focus wow-gold-mage-focus"><h4>${escapeHtml(mageGuidance.title)}</h4><p>${escapeHtml(mageGuidance.text)}</p></section>`
      : paladinGuidance ? `<section class="wow-gold-shaman-focus"><h4>${escapeHtml(paladinGuidance.title)}</h4><p>${escapeHtml(paladinGuidance.text)}</p><a href="#game/world-of-warcraft/classes/paladin" data-companion-tab="professions">Review Paladin profession pairings →</a> · <a href="${escapeHtml(paladinGuidance.sourceUrl)}" target="_blank" rel="noopener">Source ↗</a></section>`
        : hunterGuidance ? `<section class="wow-gold-shaman-focus wow-gold-mage-focus"><h4>${escapeHtml(hunterGuidance.title)}</h4><p>${escapeHtml(hunterGuidance.text)}</p><a href="#game/world-of-warcraft/classes/hunter" data-companion-tab="professions">Review Hunter profession pairings →</a> · <a href="${escapeHtml(hunterGuidance.sourceUrl)}" target="_blank" rel="noopener">Source ↗</a></section>`
          : rogueGuidance ? `<section class="wow-gold-shaman-focus wow-gold-mage-focus"><h4>${escapeHtml(rogueGuidance.title)}</h4><p>${escapeHtml(rogueGuidance.text)}</p><a href="#game/world-of-warcraft/classes/rogue" data-companion-tab="professions">Review Rogue profession pairings →</a> · <a href="https://mobalytics.gg/wow-forever/guides/rogue-gold-farming-guide" target="_blank" rel="noopener noreferrer">Mobalytics source ↗</a> · <a href="https://ahledger.com/guides/gold/rogue" target="_blank" rel="noopener noreferrer">AHledger source ↗</a></section>` : '';
  const visibleCards = usesClassGuideSections && !records.length
    ? `<p class="wow-gold-empty" role="status">No documented farming methods match this level, faction and specialization.</p>`
    : cards;
  const lockpickingDisclosure = isRogue && rogueGuide?.lockpickingDisclosure ? `<section class="wow-gold-shaman-focus wow-gold-mage-focus"><h4>Lockpicking source conflict</h4><p>${escapeHtml(rogueGuide.lockpickingDisclosure)}</p></section>` : '';
  return `<div class="wow-gold-farming${classId === 'shaman' ? ' wow-shaman-gold-farming' : ''}" data-gold-level="${level}" data-gold-spec="${escapeHtml(specializationId)}" data-gold-faction="${escapeHtml(faction)}"><p class="wow-gold-disclosure">Suggestions use the guide’s current level, specialization and faction. Market prices and demand vary by ruleset, faction and date. Rates appear only when a source reports a measured result.</p><section class="wow-gold-band"><h4>${bandLabel} suggestions</h4><p>${escapeHtml(suggestion.text)}</p></section>${visibleCards}${specializationPanel}${lockpickingDisclosure}${upcoming}<section class="wow-gold-other"><h4>Other Ways to Make Gold</h4><ul>${otherTips}</ul></section></div>`;
}

function renderProfessionComparisonCard(pair, activeChoice, recommendedChoice, isShaman, isMage, isPaladin, isHunter, isRogue, escapeHtml) {
  const selected = pair.id === activeChoice;
  const details = isMage || isPaladin || isHunter || isRogue
    ? pair.details || [['Trade-off', pair.tradeoff]]
    : isShaman
      ? [['Leveling fit', pair.levelingBenefit], ['Dungeon and healing fit', pair.healingBenefit], ['Gathering and gold', pair.goldPotential], ['Trade-off', pair.tradeoff]]
      : [['Trade-off', pair.tradeoff]];
  const detailRows = details.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value || 'Not recorded')}</dd></div>`).join('');
  const isRecommended = (isShaman || isMage || isPaladin || isHunter || isRogue) && pair.id === recommendedChoice;
  const detailsLabel = isMage ? 'Leveling, crafting and trade-off details' : isShaman ? 'Leveling, dungeon and trade-off details' : isPaladin ? 'Gathering, crafting, specialization and gold details' : isHunter ? 'Hunter leveling, supplies and trade-off details' : isRogue ? 'Rogue leveling, supplies and trade-off details' : 'Trade-off details';
  return `<article class="wow-warrior-profession-card${selected ? ' is-selected' : ''}"${isShaman || isMage || isPaladin || isHunter || isRogue ? ` data-profession-pair="${escapeHtml(pair.id)}"` : ''}><button type="button" class="wow-warrior-profession-choice" data-profession-choice="${escapeHtml(pair.id)}" aria-pressed="${selected}" aria-label="Select ${escapeHtml(pair.name)} as the pairing to compare"><span class="wow-warrior-profession-symbol" aria-hidden="true">${escapeHtml(pair.symbol)}</span><span><strong>${escapeHtml(pair.name)}</strong><small>${escapeHtml(pair.label)}${isRecommended ? ' · Recommended now' : ''}</small></span><span class="wow-warrior-profession-selected">${selected ? (isRecommended ? 'Recommended now' : 'Comparing') : 'Compare'}</span></button><p>${escapeHtml(pair.benefit)}</p>${renderGuideExpandableDetails(detailsLabel, `<dl>${detailRows}</dl>`, `wow-warrior-profession-details${isShaman ? ' wow-shaman-profession-details' : ''}`)}</article>`;
}

function renderWarriorProfessionGuide(data, selectedChoice, escapeHtml, checklistProgress = []) {
  const guide = data.reference;
  if (!guide) {
    const className = data.className || 'Warrior';
    const message = data.status === 'loading' ? `${className} profession data is loading.`
      : data.status === 'error' ? `${className} profession data could not be loaded.`
        : className === 'Warrior' ? 'Verified Warrior profession data is not loaded. No profession pairs, recipe requirements or leveling milestones are available.'
          : `No ${className} profession records are available.`;
    return `<div class="wow-warrior-professions">${renderGuideEmptyState(message, escapeHtml, 'wow-companion-missing')}</div>`;
  }
  const className = data.className || 'Warrior';
  if (!guide.combinations?.length) return `<div class="wow-warrior-professions">${renderGuideEmptyState(data.status === 'loading' ? `${className} profession data is loading.` : data.status === 'error' ? `${className} profession data could not be loaded.` : `No verified ${className} profession pairings are recorded.`, escapeHtml, 'wow-companion-missing')}</div>`;
  const isShaman = className === 'Shaman' || Boolean(guide.combinations[0]?.healingBenefit);
  const isMage = className === 'Mage';
  const isPaladin = className === 'Paladin';
  const isHunter = className === 'Hunter';
  const isRogue = className === 'Rogue';
  const recommendedChoice = isShaman || isMage || isPaladin || isHunter || isRogue ? data.recommendation : selectedChoice;
  const activeChoice = guide.combinations.some(pair => pair.id === selectedChoice) ? selectedChoice : recommendedChoice;
  const combinations = guide.combinations.map(pair => renderProfessionComparisonCard(pair, activeChoice, recommendedChoice, isShaman, isMage, isPaladin, isHunter, isRogue, escapeHtml)).join('');
  const gates = guide.rankGates.map(rank => {
    const requiredSkill = rank.skillRequired == null ? '—' : rank.skillRequired;
    const gateLabel = requiredLevel => requiredLevel == null
      ? 'No level gate'
      : `Level ${requiredLevel} · ${data.level >= requiredLevel ? 'met' : 'upcoming'}`;
    const craftingLevel = gateLabel(rank.craftingCharacterLevel);
    const gatheringLevel = gateLabel(rank.gatheringCharacterLevel);
    const current = rank.craftingCharacterLevel == null || rank.gatheringCharacterLevel == null
      || data.level >= rank.craftingCharacterLevel || data.level >= rank.gatheringCharacterLevel;
    return `<tr class="${current ? 'is-level-ready' : ''}"><th scope="row">${escapeHtml(rank.rank)}<small>Cap ${escapeHtml(rank.skillCap)}</small></th><td>${escapeHtml(requiredSkill)}</td><td>${escapeHtml(craftingLevel)}</td><td>${escapeHtml(gatheringLevel)}</td></tr>`;
  }).join('');
  const examples = data.recipes.map(recipe => {
    const hasCharacterLevel = isHunter || isRogue ? Number.isFinite(recipe.characterLevelRequired) : true;
    const levelStatus = (isHunter || isRogue) && !hasCharacterLevel ? 'Character-level requirement not verified'
      : data.level >= recipe.characterLevelRequired ? 'Available now · character level met' : `Upcoming · character level ${recipe.characterLevelRequired}`;
    const professionRequirement = recipe.professionSkillRequired == null
      ? `Minimum ${escapeHtml(recipe.profession)} skill is unverified${recipe.skillUpThreshold ? `; skill-up chance turns yellow at ${escapeHtml(recipe.skillUpThreshold)}` : ''}.`
      : `${escapeHtml(recipe.profession)} skill ${escapeHtml(recipe.professionSkillRequired)} required.`;
    const materials = Array.isArray(recipe.materials) && recipe.materials.length
      ? `<ul class="wow-warrior-profession-materials">${recipe.materials.map(material => `<li><strong>${Number.isFinite(material.quantity) ? `${escapeHtml(material.quantity)} × ` : ''}${escapeHtml(material.name)}</strong> · ${escapeHtml(material.source || 'Material source not recorded.')}</li>`).join('')}</ul>`
      : '<p class="wow-warrior-profession-unverified">Recipe materials are not recorded.</p>';
    const relatedAcquisition = recipe.relatedEquipment?.acquisition?.replace(/\s*\(skill 80\)/i, ' (yellow skill-up point 80; minimum skill unverified)');
    const related = recipe.relatedEquipment
      ? `<p><strong>Existing equipment recommendation:</strong> ${escapeHtml(recipe.relatedEquipment.slot || 'Slot not recorded')} · ${escapeHtml((recipe.relatedEquipment.attributes || []).join(' · ') || 'Stats not recorded')} · ${escapeHtml(relatedAcquisition || 'Acquisition not recorded.')}</p>`
      : '';
    const availability = hasCharacterLevel ? data.level >= recipe.characterLevelRequired ? 'is-available' : 'is-upcoming' : '';
    const characterGate = (isHunter || isRogue) && !hasCharacterLevel ? 'A separate character-level gate is not recorded.' : `Character level ${escapeHtml(recipe.characterLevelRequired)} is a separate gate.`;
    return `<article class="wow-warrior-profession-recipe ${availability}" data-profession-recipe="${escapeHtml(recipe.id || recipe.name)}"><div><h5>${escapeHtml(recipe.name)}</h5><span>${escapeHtml(levelStatus)}</span></div><p><strong>Profession:</strong> ${escapeHtml(recipe.profession)} · ${professionRequirement} ${characterGate}</p><p><strong>Acquisition:</strong> ${escapeHtml(recipe.acquisition)} Recipe: ${escapeHtml(recipe.recipeAcquisition || 'source unavailable')}.</p>${materials}${related}<p class="wow-warrior-profession-unverified">${escapeHtml(recipe.verificationStatus?.includes('unavailable') || recipe.professionSkillRequired == null ? 'Exact minimum profession skill is unavailable in the verified record.' : '')}</p></article>`;
  }).join('');
  const shamanProgression = isShaman ? `<section class="wow-warrior-profession-section"><h4>Profession rank requirements</h4><p>Character level and profession skill are separate gates. Skill-up ranges vary by recipe and node color.</p><div class="wow-shaman-profession-ranks">${guide.rankGates.map(rank => `<article class="wow-shaman-profession-rank"><div><strong>${escapeHtml(rank.rank)}</strong><span>Skill cap ${escapeHtml(rank.skillCap)} · skill ${rank.skillRequired ?? 'not recorded'}</span></div><p><strong>Crafting:</strong> ${rank.craftingCharacterLevel == null ? 'No level gate' : `Level ${rank.craftingCharacterLevel} · ${data.level >= rank.craftingCharacterLevel ? 'met' : 'upcoming'}`}</p><p><strong>Gathering:</strong> ${rank.gatheringCharacterLevel == null ? 'No level gate' : `Level ${rank.gatheringCharacterLevel} · ${data.level >= rank.gatheringCharacterLevel ? 'met' : 'upcoming'}`}</p></article>`).join('')}</div></section><section class="wow-warrior-profession-section"><h4>Shaman craft and equipment records</h4><p class="wow-warrior-profession-empty">${escapeHtml(guide.craftStatus)}</p></section>` : '';
  const campBenefits = (guide.campBenefits || []).map(item => `<li><span class="wow-warrior-profession-symbol" aria-hidden="true">${escapeHtml(item.symbol)}</span><div><strong>${escapeHtml(item.profession)} · ${escapeHtml(item.name)}</strong><p>Profession skill ${escapeHtml(item.skillRequired)} · ${escapeHtml(item.benefit)}</p></div></li>`).join('');
  const secondary = (guide.secondaryProfessions || []).map(item => `<article><span class="wow-warrior-profession-symbol" aria-hidden="true">${escapeHtml(item.symbol)}</span><div><h5>${escapeHtml(item.name)}</h5><p>${escapeHtml(item.benefit)}</p></div></article>`).join('');
  const classSpecificCraftSection = isShaman
    ? ''
    : `<section class="wow-warrior-profession-section"><h4>${escapeHtml(className)} craft and equipment records</h4>${examples || `<p class="wow-warrior-profession-empty">${escapeHtml(guide.craftStatus || 'No exact profession recipe requirements are verified here; useful craft categories are listed in the pairing details.')}</p>`}</section>`;
  const rankDisclosure = guide.rankGateDisclosure ? `<p class="wow-warrior-profession-disclosure">${escapeHtml(guide.rankGateDisclosure)}</p>` : '';
  const campSection = campBenefits.length ? `<section class="wow-warrior-profession-section"><h4>${escapeHtml(className)} camp benefits</h4><ul class="wow-warrior-camp-benefits">${campBenefits}</ul><p class="wow-warrior-profession-empty">${isPaladin ? 'The reviewed Forever overview confirms these camp effects but does not state their profession skill requirements.' : 'Each listed camp feature requires profession skill 20. Profession skill is not character level.'}</p></section>` : '';
  const secondarySection = secondary.length ? `<section class="wow-warrior-profession-section"><h4>Useful secondary skills</h4><div class="wow-warrior-secondary-grid">${secondary}</div><p class="wow-warrior-profession-empty">Secondary skills do not use either primary profession slot.</p></section>` : '';
  const checklistSummary = data.checklistTasks?.length ? (() => {
    const progress = calculateWarriorChecklistProgress(data.checklistTasks, checklistProgress);
    const tasks = data.checklistTasks.map(task => {
      const checked = checklistProgress.includes(task.id);
      return `<li class="wow-warrior-checklist-item${checked ? ' is-complete' : ''}" data-task-category="equipment"><label><input type="checkbox" data-warrior-checklist-task="${escapeHtml(task.id)}" data-leveling-checklist-task="${escapeHtml(task.id)}"${checked ? ' checked' : ''}><span class="wow-warrior-checklist-icon" aria-hidden="true"></span><span class="wow-warrior-checklist-copy"><strong>${escapeHtml(task.label)}</strong><small>${escapeHtml(task.text)}</small></span></label></li>`;
    }).join('');
    return `<section class="wow-warrior-profession-section" data-${className.toLowerCase()}-profession-checklist><h4>${escapeHtml(className)} preparation checklist</h4><p>${progress.completed} of ${progress.total} tasks complete · Saved with your ${escapeHtml(className)} leveling checklist.</p><details class="wow-warrior-checklist-group wow-shaman-checklist-group" data-checklist-section="${className.toLowerCase()}-professions" open><summary><span class="wow-checklist-group-title">Plan and supplies</span><span class="wow-warrior-checklist-count">${progress.completed}/${progress.total}</span></summary><div class="wow-warrior-checklist-content"><ul>${tasks}</ul></div></details></section>`;
  })() : '';
  return `<div class="wow-warrior-professions" data-warrior-professions data-specialization="${escapeHtml(data.specializationId)}"><div class="wow-warrior-professions-intro"><div><p class="wow-eyebrow">Selected path · ${escapeHtml(data.specialization)}</p><h4>Choose a profession direction</h4></div><span>Character level ${data.level}</span></div>${data.specializationGuidance ? `<section class="wow-warrior-profession-section wow-warrior-profession-focus"><h4>${escapeHtml(data.specializationGuidance.title)}</h4><p>${escapeHtml(data.specializationGuidance.text)}</p></section>` : ''}<p class="wow-warrior-profession-disclosure">${escapeHtml(guide.recommendationDisclosure)}</p><div class="wow-warrior-profession-combinations" role="group" aria-label="Compare profession combinations">${combinations}</div><section class="wow-warrior-profession-section"><h4>What should I work on now?</h4><p>${escapeHtml(data.activity)}</p><p>Profession skill and character level are separate gates. Being high enough level does not mean your profession skill requirement is met.</p></section>${isShaman ? shamanProgression : `<section class="wow-warrior-profession-section"><h4>Profession rank requirements</h4><div class="wow-warrior-profession-table-wrap"><table><thead><tr><th scope="col">Rank</th><th scope="col">Profession skill</th><th scope="col">Crafting character level</th><th scope="col">Gathering character level</th></tr></thead><tbody>${gates}</tbody></table></div></section>`}${rankDisclosure}${classSpecificCraftSection}${checklistSummary}${isHunter ? `${campSection}${secondarySection}` : isRogue ? secondarySection : !isMage && !isPaladin ? `<section class="wow-warrior-profession-section"><h4>${escapeHtml(className)} camp benefits</h4><ul class="wow-warrior-camp-benefits">${campBenefits}</ul><p class="wow-warrior-profession-empty">Each listed camp feature requires profession skill 20. Profession skill is not character level.</p></section><section class="wow-warrior-profession-section"><h4>Useful secondary skills</h4><div class="wow-warrior-secondary-grid">${secondary}</div><p class="wow-warrior-profession-empty">Secondary skills do not use either primary profession slot.</p></section>` : `${campSection}${secondarySection}`}</div>`;
}

function renderLevelingZoneCard(zone, upcoming, className, escapeHtml) {
  const names = zone.zones?.length ? zone.zones : [zone.name];
  const range = `${escapeHtml(zone.minLevel)}–${escapeHtml(zone.maxLevel)}`;
  const description = zone.description || (upcoming ? `Source-recommended range begins at level ${zone.minLevel}.` : `Your level is within this source-recommended range (${zone.minLevel}–${zone.maxLevel}).`);
  const options = names.length > 1 ? `<ul class="wow-warrior-level-zone-options${className === 'Shaman' ? ' wow-shaman-zone-options' : ''}" aria-label="Zone options in this level band">${names.map(name => `<li>${escapeHtml(name)}</li>`).join('')}</ul>` : '';
  const marker = className === 'Shaman' ? ' wow-shaman-zone-card' : '';
  return `<article class="wow-warrior-level-zone${upcoming ? ' is-upcoming' : ' is-current'}${marker}"><header><div><h5>${names.length > 1 ? 'Zones in this level band' : escapeHtml(names[0])}</h5><span>${['Shaman', 'Mage'].includes(className) ? 'Suggested ' : ''}${range}</span></div><small>${zone.faction === 'Contested' ? 'Contested zone' : `${escapeHtml(zone.faction)}${className === 'Shaman' ? ' route' : ' access'}`}</small></header>${options}<p>${escapeHtml(description)}</p></article>`;
}

function renderWarriorLevelingGuide(data, escapeHtml, checklistProgress = [], checklistFilter = 'all') {
  const className = data.className || 'Warrior';
  const isShaman = className === 'Shaman';
  const isMage = className === 'Mage';
  const isPaladin = className === 'Paladin';
  const isHunter = className === 'Hunter';
  const isRogue = className === 'Rogue';
  const isDetailedChecklist = isShaman || isMage || isPaladin || isHunter || isRogue;
  const guidanceBullets = text => String(text || '').split(/(?<=[.!?])\s+|;\s+/).map(item => item.trim()).filter(Boolean);
  const renderGuidanceList = text => {
    const items = guidanceBullets(text);
    return items.length ? `<ul class="wow-shaman-guidance-list">${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '<p class="wow-warrior-leveling-empty">No verified guidance is recorded for this section.</p>';
  };
  const zoneCard = (zone, upcoming = false) => renderLevelingZoneCard(zone, upcoming, className, escapeHtml);
  const dungeonRows = data.dungeons.map(dungeon => `<li>${dungeon.href ? `<a href="${escapeHtml(dungeon.href)}">${escapeHtml(dungeon.name)}</a>` : `<strong>${escapeHtml(dungeon.name)}</strong>`}<span>Suggested levels ${escapeHtml(dungeon.minLevel)}–${escapeHtml(dungeon.maxLevel)}</span></li>`).join('');
  const checklistGroups = groupWarriorChecklistTasks(data.checklistTasks, data.level, checklistProgress, checklistFilter);
  const checklistProgressSummary = calculateWarriorChecklistProgress(data.checklistTasks, checklistProgress);
  const checklistItem = task => {
    const isComplete = checklistProgress.includes(task.id);
    const eligible = data.level >= task.level;
    const status = isComplete ? 'Completed' : ['Shaman', 'Paladin', 'Hunter'].includes(className) && task.category === 'class-quest'
      ? eligible ? task.classQuestStep ? 'Quest level eligible · step not checked' : 'Quest level eligible · completion not marked' : `Quest level ${task.level} · not eligible yet`
      : task.level > data.level ? 'Upcoming' : task.level === data.level || (task.category === 'dungeon' && task.maxLevel >= data.level) ? 'Recommended now' : 'Earlier level · not checked off';
    const quest = task.classQuest;
    const isTotemQuest = Boolean(task.totemQuest || quest?.combatIds?.length);
    const displayTitle = isShaman && quest && !task.classQuestStep ? `Complete ${quest.title}` : isShaman ? task.title.replace(/^Level \d+ · /, '') : task.title;
    const taskCopy = isDetailedChecklist
      ? `<span class="wow-shaman-checklist-status">${escapeHtml(status)}</span><small>${escapeHtml(task.text)}</small>`
      : `<small>${escapeHtml(status)} · ${escapeHtml(task.text)}</small>`;
    const questDetails = quest ? `<details class="wow-warrior-class-quest-details"><summary>Quest route, objectives and rewards</summary><dl><div><dt>Required level</dt><dd>${escapeHtml(quest.requiredLevel)}${quest.recommendedCompletionLevel != null && quest.recommendedCompletionLevel !== quest.requiredLevel ? ` · suggested completion around ${escapeHtml(quest.recommendedCompletionLevel)}` : ''}</dd></div>${quest.recommendedCompletionNote ? `<div><dt>Completion timing</dt><dd>${escapeHtml(quest.recommendedCompletionNote)}</dd></div>` : ''}${quest.startingNpc || quest.location ? `<div><dt>Starting NPC and area</dt><dd>${escapeHtml(quest.startingNpc || 'Not recorded')} · ${escapeHtml(quest.location || 'Not recorded')}</dd></div>` : ''}${quest.prerequisites?.length ? `<div><dt>Prerequisites</dt><dd>${escapeHtml(quest.prerequisites.join('; '))}</dd></div>` : ''}<div><dt>Objectives</dt><dd>${escapeHtml(quest.objectives)}</dd></div>${quest.routeOptions?.length ? `<div><dt>Race and faction routes</dt><dd><ul>${quest.routeOptions.map(route => `<li><strong>${escapeHtml(route.npc)}</strong> · ${escapeHtml(route.location)} — ${escapeHtml(route.objective)}</li>`).join('')}</ul></dd></div>` : ''}${quest.steps?.length ? `<div><dt>Individual checklist steps</dt><dd>Mark each step separately in the checklist. The quest completion checkbox above remains independent.</dd></div>` : ''}<div><dt>Rewards</dt><dd>${escapeHtml(quest.rewards.join('; '))}</dd></div>${quest.url ? `<div><dt>Quest guide</dt><dd><a href="${escapeHtml(quest.url)}" target="_blank" rel="noopener noreferrer">Open verified ${escapeHtml(className)} class quest guide</a></dd></div>` : ''}${quest.combatIds?.length ? `<div><dt>Combat &amp; Totems</dt><dd><a href="#game/world-of-warcraft/classes/shaman" data-companion-tab="combat">Open linked Shaman totem record (${quest.combatIds.map(escapeHtml).join(', ')})</a></dd></div>` : ''}${quest.rewardsEquipmentIds?.length ? `<div><dt>Equipment links</dt><dd><a href="#game/world-of-warcraft/classes/shaman" data-companion-tab="gear">Open linked Shaman equipment in Weapons &amp; Gear (${quest.rewardsEquipmentIds.map(escapeHtml).join(', ')})</a></dd></div>` : ''}${quest.dungeonIds?.length ? `<div><dt>Dungeon links</dt><dd>${quest.dungeonIds.map(id => `<a href="#game/world-of-warcraft/dungeons/${escapeHtml(id)}">${escapeHtml(id.replaceAll('-', ' '))}</a>`).join(' · ')}</dd></div>` : ''}${quest.dungeonNames?.length ? `<div><dt>Dungeon objective</dt><dd>${escapeHtml(quest.dungeonNames.join(', '))} is named in the quest route; this wiki has no matching dungeon preparation record to link yet.</dd></div>` : ''}${quest.groupRequirement ? `<div><dt>Group / risk</dt><dd>${escapeHtml(quest.groupRequirement)}</dd></div>` : ''}</dl></details>` : '';
    const genericTaskAttribute = isDetailedChecklist ? ` data-leveling-checklist-task="${escapeHtml(task.id)}"` : '';
    const questKind = isShaman && isTotemQuest ? ' data-quest-kind="totem"' : '';
    const questBadge = isShaman && task.category === 'class-quest' ? `<span class="wow-shaman-quest-kind${isTotemQuest ? ' is-totem' : ''}">${isTotemQuest ? 'Totem quest' : 'Shaman quest'}</span>` : '';
    return `<li class="wow-warrior-checklist-item${isComplete ? ' is-complete' : ''}${isDetailedChecklist ? ' wow-shaman-checklist-item' : ''}" data-task-category="${escapeHtml(task.category)}"${questKind}><label><input type="checkbox" data-warrior-checklist-task="${escapeHtml(task.id)}"${genericTaskAttribute}${isComplete ? ' checked' : ''}>${isDetailedChecklist ? '' : '<span class="wow-warrior-checklist-icon" aria-hidden="true"></span>'}<span class="wow-warrior-checklist-copy"><strong>${escapeHtml(displayTitle)}${questBadge}</strong>${taskCopy}</span></label>${questDetails}</li>`;
  };
  const checklistSection = (id, heading, tasks, isOpen = false) => `<details class="wow-warrior-checklist-group is-${id}${isDetailedChecklist ? ' wow-shaman-checklist-group' : ''}" data-checklist-section="${id}"${isOpen ? ' open' : ''}><summary><span class="wow-checklist-group-title">${escapeHtml(heading)}</span><span class="wow-checklist-group-count">${isDetailedChecklist ? `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}` : tasks.length}</span></summary><div class="wow-warrior-checklist-content">${tasks.length ? `<ul>${tasks.map(checklistItem).join('')}</ul>` : '<p class="wow-warrior-leveling-empty">No milestones in this section.</p>'}</div></details>`;
  const talentAvailable = data.checklistTasks.some(task => task.category === 'talent');
  const current = data.currentZones.map(zone => zoneCard(zone)).join('');
  const upcoming = data.upcomingZones.map(zone => zoneCard(zone, true)).join('');
  const specializationTitle = data.specializationGuidance?.title || ({ arms: 'Arms · solo and two-handed weapon focus', fury: 'Fury · damage and Rage focus', protection: 'Protection · defense and dungeon tanking' })[data.specializationId] || 'Specialization focus';
  const specializationSection = isShaman
    ? `<section class="wow-warrior-leveling-section wow-warrior-leveling-focus"><h4>${escapeHtml(specializationTitle)}</h4>${renderGuidanceList(data.specializationGuidance?.text || '')}</section>`
    : `<section class="wow-warrior-leveling-section wow-warrior-leveling-focus"><h4>${escapeHtml(specializationTitle)}</h4><p>${escapeHtml(data.specializationGuidance?.text || 'No verified specialization-specific leveling advice is recorded.')}</p></section>`;
  const levelBandHeading = data.levelBand && data.levelBand.minLevel === data.levelBand.maxLevel
    ? `Level ${data.levelBand.minLevel}`
    : data.levelBand ? `Levels ${data.levelBand.minLevel}–${data.levelBand.maxLevel}` : '';
  const levelBandSection = isPaladin || isHunter || isRogue ? data.levelBandGuidance ? `<section class="wow-warrior-leveling-section wow-warrior-leveling-focus"><h4>${escapeHtml(data.specializationName)} · ${escapeHtml(levelBandHeading)}</h4><div class="wow-shaman-guidance-grid"><section><h5>Focus for this band</h5>${renderGuidanceList(data.levelBandGuidance.focus)}</section><section><h5>${isHunter ? 'Pet, Mana and preparation' : isRogue ? 'Rogue tools and preparation' : 'Equipment, mana and preparation'}</h5>${renderGuidanceList(data.levelBandGuidance.preparation)}</section></div></section>` : '<section class="wow-warrior-leveling-section"><h4>Level-band recommendations</h4><p class="wow-warrior-leveling-empty">No verified recommendations are recorded for this level and specialization.</p></section>' : isShaman ? data.levelBandGuidance ? (() => {
    const recommendation = data.levelBandGuidance;
    const questCards = recommendation.quests.length
      ? `<div class="wow-shaman-leveling-linked-list">${recommendation.quests.map(quest => `<article><strong>${escapeHtml(quest.name)}</strong><span>Quest level ${escapeHtml(quest.requiredLevel)}</span></article>`).join('')}</div>`
      : '<p class="wow-warrior-leveling-empty">No verified class quest is linked for this band and faction.</p>';
    const equipmentCards = recommendation.equipment.length
      ? `<ul class="wow-shaman-leveling-linked-list">${recommendation.equipment.map(item => {
        const timing = item.requiredLevel != null ? `Required level ${item.requiredLevel}` : item.recommendationBracket ? `Suggested bracket ${item.recommendationBracket}; item requirement unverified` : 'Item requirement unverified';
        return `<li><a href="#game/world-of-warcraft/classes/shaman" data-companion-tab="gear">${escapeHtml(item.name)}</a><span>${escapeHtml(item.slot)} · ${escapeHtml(timing)}</span></li>`;
      }).join('')}</ul>`
      : '<p class="wow-warrior-leveling-empty">No verified equipment recommendation is linked for this band, specialization and faction.</p>';
    const dungeonCards = recommendation.dungeons.length
      ? `<ul class="wow-shaman-leveling-linked-list">${recommendation.dungeons.map(dungeon => `<li><a href="#game/world-of-warcraft/classes/shaman" data-companion-tab="dungeons">${escapeHtml(dungeon.name)}</a><span>Suggested ${escapeHtml(dungeon.minLevel)}–${escapeHtml(dungeon.maxLevel)}</span></li>`).join('')}</ul>`
      : '<p class="wow-warrior-leveling-empty">No verified dungeon opportunity is linked for this band, specialization and faction.</p>';
    return `<section class="wow-warrior-leveling-section wow-warrior-leveling-focus wow-shaman-band-plan"><h4>${escapeHtml(data.specializationName)} · Levels ${data.levelBand.minLevel}–${data.levelBand.maxLevel}</h4><div class="wow-shaman-guidance-grid"><section><h5>Focus for this band</h5>${renderGuidanceList(recommendation.text)}</section><section><h5>Before moving on</h5>${renderGuidanceList(recommendation.preparation)}</section></div><details class="wow-shaman-leveling-linked-details"><summary>Linked quests, gear and dungeons</summary><div class="wow-shaman-leveling-linked-grid"><section><h5>Class quests</h5>${questCards}</section><section><h5>Equipment</h5>${equipmentCards}</section><section><h5>Dungeons</h5>${dungeonCards}</section></div></details></section>`;
  })() : '<section class="wow-warrior-leveling-section"><h4>Level-band recommendations</h4><p class="wow-warrior-leveling-empty">No verified recommendations are recorded for this level and specialization.</p></section>' : '';
  const routeStopCard = (stop, upcoming = false) => {
    const classQuests = stop.classQuests || [];
    const relatedQuests = stop.quests || [];
    const equipment = stop.equipment || [];
    const dungeons = stop.dungeons || [];
    const routeNoteParts = guidanceBullets(stop.questNote);
    const routeSummary = classQuests.length
      ? `<strong>Class quests:</strong> ${classQuests.map(quest => `${escapeHtml(quest.name)} (level ${quest.requiredLevel})`).join(' · ')}`
      : `<strong>Route focus:</strong> ${escapeHtml(routeNoteParts[0] || 'No route focus is recorded.')}`;
    const additionalRouteNotes = classQuests.length ? routeNoteParts : routeNoteParts.slice(1);
    const routeDetails = classQuests.length
      ? `<details><summary>Shaman class quest objectives</summary><ul>${classQuests.map(quest => `<li><strong>${escapeHtml(quest.name)} · available at level ${quest.requiredLevel}:</strong> ${escapeHtml(quest.objectives)}${quest.routeOptions?.filter(route => route.faction ? route.faction === data.faction : route.location?.includes(data.faction) || route.location?.includes('Alliance / Horde')).map(route => `<p><strong>${escapeHtml(route.npc)} · ${escapeHtml(route.location)}:</strong> ${escapeHtml(route.objective)}</p>`).join('') || ''}${quest.steps?.length ? `<ol>${quest.steps.map(step => `<li><strong>${escapeHtml(step.label)}:</strong> ${escapeHtml(step.objective)}</li>`).join('')}</ol>` : ''}${quest.rewards?.length ? ` Rewards: ${escapeHtml(quest.rewards.join(', '))}.` : ''}</li>`).join('')}</ul></details>` : '';
    const links = relatedQuests.length || equipment.length || dungeons.length
      ? `<div class="wow-shaman-route-links">${relatedQuests.length ? `<section><strong>Nearby quests</strong><ul>${relatedQuests.map(quest => `<li>${quest.url ? `<a href="${escapeHtml(quest.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(quest.name)}</a>` : escapeHtml(quest.name)}</li>`).join('')}</ul></section>` : ''}${equipment.length ? `<section><strong>Related equipment</strong><ul>${equipment.map(item => `<li><a href="#game/world-of-warcraft/classes/shaman" data-companion-tab="gear">${escapeHtml(item.name)}</a><span>${escapeHtml(item.slot)}${item.requiredLevel != null ? ` · requires level ${escapeHtml(item.requiredLevel)}` : item.recommendationBracket ? ` · suggested ${escapeHtml(item.recommendationBracket)}` : ' · requirement unverified'}</span></li>`).join('')}</ul></section>` : ''}${dungeons.length ? `<section><strong>Dungeon options</strong><ul>${dungeons.map(dungeon => `<li><a href="#game/world-of-warcraft/classes/shaman" data-companion-tab="dungeons">${escapeHtml(dungeon.name || dungeon.id)}</a><span>${dungeon.minLevel != null && dungeon.maxLevel != null ? `Suggested ${escapeHtml(dungeon.minLevel)}–${escapeHtml(dungeon.maxLevel)}` : 'Level range not recorded'}</span></li>`).join('')}</ul></section>` : ''}</div>` : '';
    return `<article class="wow-warrior-level-zone wow-shaman-route-card${upcoming ? ' is-upcoming' : ' is-current'}"><div><h5>${escapeHtml(stop.name)}</h5><span>${upcoming ? 'Next · ' : 'Suggested '}${escapeHtml(stop.minLevel)}–${escapeHtml(stop.maxLevel)}</span></div><p><strong>Begin at:</strong> ${escapeHtml(stop.hub)}</p><p class="wow-shaman-route-quest-summary">${routeSummary}</p><details class="wow-shaman-route-details"><summary>Travel and progression details</summary>${additionalRouteNotes.length ? `<p><strong>Quest notes:</strong> ${escapeHtml(additionalRouteNotes.join(' '))}</p>` : ''}<p><strong>Travel:</strong> ${escapeHtml(stop.travelAdvice)}</p>${stop.races?.length ? `<p><strong>Race:</strong> ${escapeHtml(stop.races.join(', '))}</p>` : ''}<p><strong>Move on when:</strong> ${escapeHtml(stop.moveOnWhen)}</p>${routeDetails}${links}</details></article>`;
  };
  const routeDetailsSection = className === 'Shaman' ? `<section class="wow-warrior-leveling-section wow-shaman-route-section"><h4>Zone route details <span>${escapeHtml(data.faction)} · level ${data.level}</span></h4><p>Suggested options, not a required route. Expand a zone for travel, quest objectives and progression details.</p>${data.routeStops.length ? `<div class="wow-warrior-level-zones">${data.routeStops.map(stop => routeStopCard(stop)).join('')}</div>` : '<p class="wow-warrior-leveling-empty">No verified zone stop is recorded for this faction and level.</p>'}${data.upcomingRouteStops.length ? `<h5>Next level-fit options</h5><div class="wow-warrior-level-zones">${data.upcomingRouteStops.map(stop => routeStopCard(stop, true)).join('')}</div>` : ''}</section>` : '';
  const preparationSection = data.preparationTips?.text
    ? isShaman ? `<section class="wow-warrior-leveling-section wow-warrior-leveling-preparation"><h4>Before moving on</h4>${renderGuidanceList(data.preparationTips.text)}</section>`
      : `<section class="wow-warrior-leveling-section wow-warrior-leveling-preparation"><h4>Before moving on</h4><p>${escapeHtml(data.preparationTips.text)}</p></section>`
    : '<p class="wow-warrior-leveling-empty">No verified zone-transition preparation advice is recorded.</p>';
  const checklistTitle = 'Leveling Checklist';
  const checklistIntro = className === 'Warrior' ? 'Track milestones manually; changing level never completes a task.' : 'Track milestones manually; level eligibility does not mean a quest is complete.';
  const checklistFilterAttribute = isShaman ? ' data-leveling-checklist-filter' : '';
  const classDataAttribute = isShaman ? ' data-leveling-class="shaman"' : isMage ? ' data-leveling-class="mage"' : isPaladin ? ' data-leveling-class="paladin"' : isHunter ? ' data-leveling-class="hunter"' : isRogue ? ' data-leveling-class="rogue"' : '';
  const milestones = data.milestones?.length ? `<section class="wow-warrior-leveling-section"><h4>Progression milestones</h4><ul>${data.milestones.map(item => `<li><strong>Level ${item.level} · ${escapeHtml(item.title)}:</strong> ${escapeHtml(item.text)}</li>`).join('')}</ul></section>` : '';
  const coverage = data.questCoverageNote ? `<p class="wow-warrior-leveling-empty">${escapeHtml(data.questCoverageNote)}</p>` : '';
  const currentTaskHeading = isDetailedChecklist ? 'Available now' : 'Available Now';
  const upcomingTaskHeading = isDetailedChecklist ? 'Coming up' : 'Coming Up';
  const completedTaskHeading = isDetailedChecklist ? 'Completed / earlier levels' : 'Completed / Earlier Levels';
  const checklistProgressText = isDetailedChecklist
    ? `${checklistProgressSummary.completed} of ${checklistProgressSummary.total} tasks complete · ${checklistProgressSummary.percent}%`
    : `${checklistProgressSummary.completed} / ${checklistProgressSummary.total} tasks complete`;
  const checklist = `<section class="wow-warrior-checklist${isDetailedChecklist ? ' wow-shaman-checklist' : ''}" aria-labelledby="warrior-checklist-title"><div class="wow-warrior-checklist-heading"><div><h4 id="warrior-checklist-title">${escapeHtml(className)} ${escapeHtml(checklistTitle)}</h4><p>${escapeHtml(checklistIntro)}</p></div><label for="warrior-checklist-filter">${isDetailedChecklist ? 'Show tasks' : 'Filter'}<select id="warrior-checklist-filter" data-warrior-checklist-filter${checklistFilterAttribute}><option value="all"${checklistFilter === 'all' ? ' selected' : ''}>All tasks</option><option value="class-quest"${checklistFilter === 'class-quest' ? ' selected' : ''}>Class quests</option><option value="ability"${checklistFilter === 'ability' ? ' selected' : ''}>Abilities</option><option value="talent"${checklistFilter === 'talent' ? ' selected' : ''}>Talents</option><option value="equipment"${checklistFilter === 'equipment' ? ' selected' : ''}>Equipment</option><option value="dungeon"${checklistFilter === 'dungeon' ? ' selected' : ''}>Dungeons</option></select></label></div><div class="wow-warrior-checklist-progress"><span>${checklistProgressText}</span><progress max="${checklistProgressSummary.total || 1}" value="${checklistProgressSummary.completed}" aria-label="${escapeHtml(className)} leveling checklist completion">${checklistProgressSummary.percent}%</progress></div>${checklistSection('available', currentTaskHeading, checklistGroups.available, true)}${checklistSection('upcoming', upcomingTaskHeading, checklistGroups.upcoming)}${checklistSection('completed', completedTaskHeading, checklistGroups.completed)}${!talentAvailable && className === 'Warrior' ? '<p class="wow-warrior-leveling-empty">No exact talent milestone is recorded in the verified Warrior leveling data.</p>' : ''}</section>`;
  const shamanZoneBand = data.currentZones.length
    ? [...new Set(data.currentZones.map(zone => `${zone.minLevel}–${zone.maxLevel}`))].map(range => `Levels ${range}`).join(' · ')
    : 'No current faction-matched zone range is recorded.';
  const travelStop = isShaman ? data.routeStops?.[0] : null;
  const shamanPlanSummary = isShaman
    ? `<div class="wow-shaman-plan-facts"><div><strong>Current zone band</strong><span>${escapeHtml(shamanZoneBand)}</span></div><div><strong>Specialization focus</strong><span>${escapeHtml(data.specializationGuidance?.title || data.specializationName)}</span></div><div><strong>Travel note${travelStop ? ` · ${escapeHtml(travelStop.name)}` : ''}</strong><span>${escapeHtml(travelStop?.travelAdvice || 'Open a route card below for recorded hub and travel details.')}</span></div></div>`
    : '';
  const factionSelect = `<label for="warrior-leveling-faction">${isShaman ? 'Route faction' : 'Faction'}<select id="warrior-leveling-faction" data-companion-faction aria-label="Choose faction"><option value="Alliance"${data.faction === 'Alliance' ? ' selected' : ''}>Alliance</option><option value="Horde"${data.faction === 'Horde' ? ' selected' : ''}>Horde</option></select></label>`;
  const toolbar = isShaman
    ? `<section class="wow-warrior-leveling-toolbar wow-shaman-plan-summary"><div><p class="wow-companion-kicker">Shaman leveling planner · ${escapeHtml(data.faction)}</p><h4>Level ${data.level} · ${escapeHtml(data.specializationName)}</h4></div>${shamanPlanSummary}${factionSelect}</section>`
    : `<div class="wow-warrior-leveling-toolbar"><div><h4>Where should I go now?</h4><p>Level-fit zone options, not a ranked route.</p></div>${factionSelect}</div>`;
  const note = `<p class="wow-warrior-leveling-note">${className === 'Warrior' ? 'Zone ranges are source-recommended ranges; faction filtering shows faction-specific and contested zones.' : 'Zone bands are suggestions; quest eligibility can differ from the suggested character-level range.'}</p>`;
  const currentSection = `<section class="wow-warrior-leveling-section${isShaman ? ' wow-shaman-current-zones' : ''}"><h4>Recommended now <span>Level ${data.level}</span></h4>${current ? `<div class="wow-warrior-level-zones">${current}</div>` : '<p class="wow-warrior-leveling-empty">No faction-matched zone with a verified level range is recorded for this level.</p>'}</section>`;
  const upcomingSection = `<section class="wow-warrior-leveling-section${isShaman ? ' wow-shaman-upcoming-zones' : ''} is-upcoming"><h4>Upcoming zones <span>Coming up</span></h4>${upcoming ? `<div class="wow-warrior-level-zones">${upcoming}</div>` : '<p class="wow-warrior-leveling-empty">No upcoming faction-matched zone range is recorded for this level.</p>'}</section>`;
  const dungeonSection = `<section class="wow-warrior-leveling-section"><h4>Dungeons for this level</h4>${dungeonRows ? `<ul class="wow-warrior-dungeon-list">${dungeonRows}</ul>` : '<p class="wow-warrior-leveling-empty">No verified dungeon range is recorded for this level.</p>'}</section>`;
  const unknownOptions = data.unknownNames.length ? `<p class="wow-warrior-leveling-empty">Additional faction guide options have no level range in the source data: ${data.unknownNames.map(escapeHtml).join(', ')}.</p>` : '';
  const zoneSourceNote = (isMage || isPaladin || isHunter) && data.zoneRecommendationNote ? `<p class="wow-warrior-leveling-note">${escapeHtml(data.zoneRecommendationNote)}</p>` : '';
  const gearUpgradeSection = isMage ? `<section class="wow-warrior-leveling-section"><h4>Equipment upgrades to compare <span>${escapeHtml(data.specializationName)} · ${escapeHtml(data.faction)}</span></h4><div class="wow-warrior-leveling-upgrades">${data.gearUpgrades.length ? data.gearUpgrades.map(item => `<article><div><a href="#game/world-of-warcraft/classes/mage" data-companion-tab="gear">${escapeHtml(item.name)}</a><span>${escapeHtml(item.slot)} · ${escapeHtml(item.recommendationBracket || `from level ${item.availabilityLevel}`)}</span></div><p>${escapeHtml(item.whyUseful || 'Compare this sourced item with your current slot.')}</p><details><summary>Acquisition details</summary><p>${escapeHtml(item.acquisition || 'Acquisition details not recorded.')}${item.requiredLevel != null ? ` Required level ${escapeHtml(item.requiredLevel)}.` : ' Item requirement not listed.'}</p></details></article>`).join('') : '<p class="wow-warrior-leveling-empty">No equipment recommendation is recorded for this level, faction and specialization.</p>'}</div></section>` : '';
  return `<div class="wow-warrior-leveling-guide${isShaman || isMage || isPaladin || isHunter ? ' wow-shaman-leveling' : ''}" data-warrior-leveling-guide ${classDataAttribute}>${toolbar}${note}${zoneSourceNote}${specializationSection}${currentSection}${upcomingSection}${gearUpgradeSection}${levelBandSection}${checklist}${routeDetailsSection}${milestones}${coverage}${preparationSection}${dungeonSection}${unknownOptions}</div>`;
}

function renderDungeonRecommendationCard(dungeon, state, runCompleted, content, checklist, escapeHtml) {
  return `<article class="wow-warrior-dungeon-card${state === 'available' ? ' is-recommended' : ' is-upcoming'}${runCompleted ? ' is-run-complete' : ''}"><details class="wow-warrior-dungeon-details"><summary><span><small>${state === 'available' ? 'Recommended at your level' : 'Coming up'}</small><strong>${escapeHtml(dungeon.name)}</strong></span><span class="wow-warrior-dungeon-range">Levels ${escapeHtml(dungeon.levelRange)}</span></summary><div class="wow-warrior-dungeon-detail-content">${content}</div></details><section class="wow-warrior-dungeon-checklist" aria-label="${escapeHtml(dungeon.name)} preparation checklist"><h6>Preparation checklist</h6>${checklist}</section></article>`;
}

function renderWarriorDungeonPreparation(data, progress, escapeHtml) {
  const renderDungeon = (dungeon, state) => {
    const runCompleted = Boolean(progress[`${dungeon.id}:run`]);
    const checks = [
      { key: 'run', label: 'Dungeon completed', enabled: true },
      { key: 'quests', label: 'Documented quests completed', enabled: dungeon.quests.length > 0 },
      { key: 'gear', label: 'Desired equipment obtained', enabled: dungeon.equipment.length > 0 }
    ];
    const itemRows = dungeon.equipment.map(item => {
      const name = item.sourceUrl
        ? `<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name)}</a>`
        : escapeHtml(item.name);
      const stats = item.stats?.length ? item.stats.join(' · ') : 'Stats not verified in the current record.';
      const acquisition = item.acquisition || (item.boss ? `Dropped by ${item.boss}.` : 'Acquisition method not recorded.');
      const specializations = (item.specializations || []).map(spec => ({ arms: 'Arms', fury: 'Fury', protection: 'Protection', elemental: 'Elemental', enhancement: 'Enhancement', restoration: 'Restoration', holy: 'Holy', retribution: 'Retribution', assassination: 'Assassination', combat: 'Combat', subtlety: 'Subtlety' })[spec] || spec).join(', ');
      const requirement = Number.isFinite(item.requiredLevel)
        ? data.level >= item.requiredLevel ? `Level ${item.requiredLevel} · eligible now` : `Level ${item.requiredLevel} · upcoming`
        : Number.isFinite(item.availabilityLevel) ? `Item minimum unlisted · source level ${item.availabilityLevel}` : 'Item minimum not listed';
      const factionRestriction = item.faction ? ` · <b>Faction:</b> ${escapeHtml(item.faction)} only` : '';
      const questGate = Number.isFinite(item.questRequiredLevel) ? ` · <b>Quest unlock requirement:</b> Level ${item.questRequiredLevel}${data.level < item.questRequiredLevel ? ' · not available yet' : ' · level eligible'}` : '';
      const linkedId = item.equipmentId || item.id;
      const requirementLabel = data.className === 'Shaman' ? 'Equip requirement' : 'Required level';
      const acquisitionKind = ['Shaman', 'Mage', 'Paladin', 'Hunter', 'Rogue'].includes(data.className)
        ? ({ 'boss-drop': 'Boss drop', 'dungeon-quest-reward': 'Quest reward', 'quest-reward': 'Quest reward', 'reputation-vendor': 'Vendor' })[item.acquisitionType] || ''
        : '';
      return `<li data-equipment-id="${escapeHtml(linkedId || '')}"><strong>${name}</strong><small><b>Slot:</b> ${escapeHtml(item.slot || 'Not recorded')} · <b>Stats:</b> ${escapeHtml(stats)} · <b>Acquisition:</b> ${escapeHtml(acquisition)}${acquisitionKind ? ` · <b>Acquisition type:</b> ${escapeHtml(acquisitionKind)}` : ''} · <b>Spec:</b> ${escapeHtml(specializations || 'Not recorded')} · <b>${requirementLabel}:</b> ${escapeHtml(requirement)}${questGate}${factionRestriction}. Compare with your current gear; a drop is not a guaranteed upgrade.</small></li>`;
    }).join('');
    const bossNames = dungeon.bosses || [];
    const quests = dungeon.quests.map(quest => {
      const questName = quest.sourceUrl ? `<a href="${escapeHtml(quest.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(quest.name)}</a>` : escapeHtml(quest.name);
      if (['Shaman', 'Hunter', 'Rogue'].includes(data.className)) return `<li><strong>${questName}</strong><small>${escapeHtml(data.faction)} · minimum level ${escapeHtml(String(quest.min ?? 'not listed'))} · Quest giver: ${escapeHtml(quest.npc || 'Not recorded')}${quest.where ? ` · ${escapeHtml(quest.where)}` : ''} · Stage: ${escapeHtml(quest.stage || 'Not recorded')} · Rewards: ${escapeHtml(quest.rewards || 'Not listed')}${quest.unlock || quest.outside ? ` · How to complete: ${escapeHtml(quest.unlock || quest.outside)}` : ''}</small></li>`;
      return `<li><strong>${questName}</strong><small>${escapeHtml(data.faction)} · minimum level ${escapeHtml(String(quest.min ?? 'not listed'))} · ${escapeHtml(quest.npc || 'Quest giver not recorded')} · ${escapeHtml(quest.where || 'Quest giver location not recorded')} · ${escapeHtml(quest.stage || 'Quest stage not recorded')} · Rewards: ${escapeHtml(quest.rewards || 'Not listed')}. ${escapeHtml(quest.unlock || quest.outside || '')}</small></li>`;
    }).join('');
    const questList = dungeon.quests.length
      ? `<details class="wow-warrior-dungeon-quests"><summary>${['Shaman', 'Mage', 'Paladin', 'Hunter', 'Rogue'].includes(data.className) ? `${escapeHtml(data.faction)} quest records` : 'Faction quest records'} (${dungeon.quests.length})</summary><ul>${quests}</ul></details>`
      : `<p class="wow-warrior-dungeon-missing">No verified quest records for ${escapeHtml(data.faction)} are available here; this does not establish that no quests exist.</p>`;
    const checklist = checks.map(check => check.enabled
      ? `<label class="wow-warrior-dungeon-check${progress[`${dungeon.id}:${check.key}`] ? ' is-complete' : ''}"><input type="checkbox" data-dungeon-task="${escapeHtml(`${dungeon.id}:${check.key}`)}"${progress[`${dungeon.id}:${check.key}`] ? ' checked' : ''}><span>${escapeHtml(['Shaman', 'Mage', 'Paladin', 'Hunter', 'Rogue'].includes(data.className) && check.key === 'quests' ? `${data.faction} dungeon quests completed` : data.className === 'Shaman' && check.key === 'gear' ? 'Target Shaman equipment obtained' : data.className === 'Mage' && check.key === 'gear' ? 'Target Mage equipment obtained' : data.className === 'Paladin' && check.key === 'gear' ? 'Target Paladin equipment obtained' : data.className === 'Hunter' && check.key === 'gear' ? 'Target Hunter equipment obtained' : data.className === 'Rogue' && check.key === 'gear' ? 'Target Rogue equipment obtained' : check.label)}</span></label>`
      : `<p class="wow-warrior-dungeon-missing">${escapeHtml(check.label)}: no related records to track.</p>`).join('');
    const bossSummary = bossNames.length
      ? `<p><strong>Important bosses:</strong> ${bossNames.map(escapeHtml).join(' · ')}</p>`
      : `<p class="wow-warrior-dungeon-missing">${data.className === 'Shaman' || data.className === 'Rogue' ? 'No verified boss relationships are recorded for this dungeon.' : 'Important bosses are unavailable in the verified records for this dungeon.'}</p>`;
    const dropSection = itemRows
      ? `<h6>${data.className === 'Shaman' ? 'Relevant Shaman equipment' : data.className === 'Mage' ? 'Relevant Mage equipment · <a href="#game/world-of-warcraft/classes/mage" data-companion-tab="gear">Compare in Weapons &amp; Gear</a>' : data.className === 'Paladin' ? 'Relevant Paladin equipment · <a href="#game/world-of-warcraft/classes/paladin" data-companion-tab="gear">Compare in Weapons &amp; Gear</a>' : data.className === 'Hunter' ? 'Relevant Hunter equipment · <a href="#game/world-of-warcraft/classes/hunter" data-companion-tab="gear">Compare in Weapons &amp; Gear</a>' : data.className === 'Rogue' ? 'Relevant Rogue equipment · <a href="#game/world-of-warcraft/classes/rogue" data-companion-tab="gear">Compare in Weapons &amp; Gear</a>' : 'Warrior Loot'}</h6><ul class="wow-warrior-dungeon-items">${itemRows}</ul>`
      : `<p class="wow-warrior-dungeon-missing">${data.className === 'Shaman' ? 'No verified Shaman-relevant equipment is recorded for this dungeon and specialization.' : data.className === 'Mage' ? 'No verified Mage-relevant equipment is recorded for this dungeon and specialization.' : data.className === 'Paladin' ? 'No verified Paladin-relevant equipment is recorded for this dungeon and specialization.' : data.className === 'Hunter' ? 'No verified Hunter-relevant equipment is linked to this dungeon and specialization in the current records.' : data.className === 'Rogue' ? 'No verified Rogue-relevant equipment is linked to this dungeon and specialization in the current records.' : 'No Warrior-relevant drops are verified for this dungeon and specialization.'}</p>`;
    const entrance = `<div><dt>Entrance</dt><dd>${escapeHtml(dungeon.entrance || 'No verified entrance directions are recorded.')}</dd></div>`;
    const encounterSummary = dungeon.encounters?.length ? `<p><strong>Documented encounter links:</strong> ${dungeon.encounters.map(encounter => `${escapeHtml(encounter.name)} — ${escapeHtml(encounter.context)}`).join(' · ')}</p>` : '';
    const shamanAdvice = ['Shaman', 'Mage', 'Paladin', 'Hunter', 'Rogue'].includes(data.className)
      ? `<p><strong>${escapeHtml(data.specializationName)} preparation:</strong> ${escapeHtml(data.preparation.advice)}</p>`
      : '';
    const accessNote = data.className === 'Shaman'
      ? 'Suggested range is not an instance entry requirement. Entry gates are not recorded here.'
      : '';
    const accessMarkup = ['Shaman', 'Mage', 'Paladin', 'Hunter', 'Rogue'].includes(data.className)
      ? escapeHtml(data.className === 'Mage' || data.className === 'Paladin' || data.className === 'Hunter'
        ? 'Suggested range is not an entry requirement. Faction affects linked records where specified; instance entry restrictions are not recorded.'
        : accessNote)
      : `<strong>${escapeHtml(data.faction)}:</strong> Quest list availability only; instance entry restrictions are not recorded.`;
    const content = `<dl><div><dt>Location</dt><dd>${escapeHtml(dungeon.location || 'No verified location is recorded.')}</dd></div>${entrance}</dl><p class="wow-warrior-dungeon-access">${accessMarkup}</p>${dungeon.note ? `<p class="wow-warrior-dungeon-note">${escapeHtml(dungeon.note)}</p>` : ''}${dungeon.relevance && data.className === 'Mage' ? `<p class="wow-warrior-dungeon-note">${escapeHtml(dungeon.relevance)}</p>` : ''}<section class="wow-warrior-dungeon-why">${bossSummary}${encounterSummary}${dropSection}${questList}${shamanAdvice}</section>`;
    return renderDungeonRecommendationCard(dungeon, state, runCompleted, content, checklist, escapeHtml);
  };
  const cardGrid = (dungeons, state) => dungeons.length
    ? `<div class="wow-warrior-dungeon-grid">${dungeons.map(dungeon => renderDungeon(dungeon, state)).join('')}</div>`
    : renderGuideEmptyState(state === 'available' ? `No verified dungeon range includes level ${data.level}.` : 'No upcoming verified dungeon range is recorded.', escapeHtml, 'wow-warrior-dungeon-empty');
  const preparation = data.preparation
    ? `<section class="wow-warrior-dungeon-preparation"><h4>${data.className === 'Shaman' ? `Before You Enter · ${escapeHtml(data.specializationName)}` : `Before You Enter · ${escapeHtml(data.specializationName)} · ${escapeHtml(data.preparation.label)}`}</h4><p>${escapeHtml(data.preparation.advice)}</p></section>`
    : '<p class="wow-warrior-dungeon-empty">No verified preparation advice is recorded for this specialization.</p>';
  const otherItems = data.elsewhere?.length ? `<section class="wow-warrior-dungeon-section${data.className === 'Shaman' ? ' wow-shaman-acquisition-paths' : ''}"><h4>Other verified acquisition paths</h4><ul class="wow-warrior-dungeon-items">${data.elsewhere.map(item => {
    const req = Number.isFinite(item.requiredLevel) ? `Level ${item.requiredLevel}${data.level < item.requiredLevel ? ' · not equippable yet' : ' · equip eligible'}` : 'Item level requirement not listed';
    const questGate = Number.isFinite(item.questRequiredLevel) ? ` · Quest unlock requirement: Level ${item.questRequiredLevel}${data.level < item.questRequiredLevel ? ' · not available yet' : ' · level eligible'}` : '';
    const name = item.sourceUrl ? `<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name)}</a>` : escapeHtml(item.name);
    const questLinks = (item.questRecords || []).map(quest => `<a href="${escapeHtml(quest.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(quest.name)}</a>`).join(', ');
    const specializations = ['Shaman', 'Mage', 'Paladin', 'Hunter'].includes(data.className)
      ? ` · <b>Specializations:</b> ${escapeHtml((item.specializations || []).map(spec => ({ elemental: 'Elemental', enhancement: 'Enhancement', restoration: 'Restoration', arcane: 'Arcane', fire: 'Fire', frost: 'Frost', holy: 'Holy', protection: 'Protection', retribution: 'Retribution', 'beast-mastery': 'Beast Mastery', marksmanship: 'Marksmanship', survival: 'Survival' })[spec] || spec).join(', ') || 'Not recorded')}`
      : '';
    const acquisitionKind = ['Shaman', 'Mage', 'Paladin', 'Hunter'].includes(data.className)
      ? ({ 'boss-drop': 'Boss drop', 'dungeon-quest-reward': 'Quest reward', 'quest-reward': 'Quest reward', 'reputation-vendor': 'Vendor' })[item.acquisitionType] || ''
      : '';
    const faction = item.faction ? ` · <b>Faction:</b> ${escapeHtml(item.faction)}${data.className === 'Shaman' ? ' only' : ''}` : '';
    return `<li data-equipment-id="${escapeHtml(item.id)}"><strong>${name}</strong><small><b>Slot:</b> ${escapeHtml(item.slot || 'Not recorded')} · <b>Stats:</b> ${escapeHtml((item.attributes || []).join(' · ') || 'Not recorded')} · <b>Acquisition:</b> ${escapeHtml(item.acquisition || 'Not recorded')}${acquisitionKind ? ` · <b>Acquisition type:</b> ${escapeHtml(acquisitionKind)}` : ''}${questLinks ? ` · <b>Quest:</b> ${questLinks}` : ''} · <b>${data.className === 'Shaman' ? 'Equip requirement' : 'Required level'}:</b> ${escapeHtml(req)}${questGate}${specializations}${faction}</small></li>`;
  }).join('')}</ul></section>` : '';
  const intro = data.className === 'Shaman'
    ? 'Suggested ranges help you plan a run; check quest and item requirements before traveling.'
    : data.className === 'Mage'
      ? 'Suggested level ranges help plan dungeon runs; they are not entry requirements. Rewards and faction quests appear only where a verified relationship is recorded.'
    : 'Dungeon suggestions update with your level and specialization. Recommended ranges are guide ranges, not an entry-level guarantee.';
  const dungeonSummary = data.className === 'Shaman' ? (() => {
    const equipmentCount = data.available.reduce((count, dungeon) => count + dungeon.equipment.length, 0);
    const questCount = data.available.reduce((count, dungeon) => count + dungeon.quests.length, 0);
    const reasons = [equipmentCount ? `recorded ${data.specializationId} gear to compare` : '', questCount ? `${data.faction} dungeon quests to explore` : ''].filter(Boolean);
    const summary = data.available.length
      ? reasons.length ? `Use the cards below to find ${reasons.join(' and ')}. Check each item and quest for its own level gates.`
        : `${data.available.length} dungeons are in the suggested range, but no linked ${data.specializationId} equipment or ${data.faction} quest records are recorded here.`
      : 'No dungeon has a verified range for this level; upcoming options remain listed below.';
    return `<section class="wow-shaman-dungeon-plan"><h4>Why run dungeons now?</h4><p>${escapeHtml(summary)}</p></section>`;
  })() : '';
  return `<div class="wow-warrior-dungeons" data-warrior-dungeons><p class="wow-warrior-dungeon-intro">${intro}</p>${dungeonSummary}${preparation}<section class="wow-warrior-dungeon-section"><h4>Recommended now <span>Level ${data.level}</span></h4>${cardGrid(data.available, 'available')}</section><section class="wow-warrior-dungeon-section is-upcoming"><h4>Coming up</h4>${cardGrid(data.comingUp, 'upcoming')}</section>${otherItems}<p class="wow-warrior-dungeon-disclosure">Quest availability is filtered by faction when quest records exist. A missing location, quest, boss, or item record is a data gap, not evidence that none exists.</p></div>`;
}

export function renderLevelingCompanion({ classId, currentLevel = 1, selectedSpecialization = '', guideData = {}, progressionEngine = {}, escapeHtml = escapeText, storage } = {}) {
  progressionEngine = { ...progressionEngine, storage };
  const classRecord = guideData.classRecord || {};
  const specializations = classRecord.specializations || guideData.specializations || [];
  const state = loadCompanionState(classId, { level: currentLevel, specializationId: selectedSpecialization, tab: 'overview' }, specializations, storage);
  const prefix = String(classId || 'class').replace(/[^a-z0-9-]/gi, '-');
  const options = specializations.map(spec => `<option value="${escapeHtml(spec.id)}"${spec.id === state.specializationId ? ' selected' : ''}>${escapeHtml(spec.name)} · ${escapeHtml(spec.role)}</option>`).join('');
  const tabs = tabsForClass(classId).map(tab => `<button type="button" role="tab" id="${prefix}-companion-tab-${tab}" aria-controls="${prefix}-companion-panel" aria-selected="${state.tab === tab}" tabindex="${state.tab === tab ? '0' : '-1'}" data-companion-tab="${tab}">${COMPANION_TAB_LABELS[tab]}</button>`).join('');
  const title = `${classRecord.name || classId} Guide`;
  const specializationControl = ['warrior', 'shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(classId)
    ? `<select id="${prefix}-companion-spec" data-companion-spec hidden aria-hidden="true" tabindex="-1">${options}</select>`
    : `<label for="${prefix}-companion-spec">Specialization</label><select id="${prefix}-companion-spec" data-companion-spec>${options}</select>`;
  const levelSlider = `<input id="${prefix}-companion-level" type="range" min="1" max="60" step="1" value="${state.level}" aria-label="Current level" aria-valuetext="Level ${state.level}" data-companion-level-input>`;
  const levelControl = ['warrior', 'shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(classId)
    ? `<div class="wow-companion-level-stepper"><button type="button" data-companion-level-step="-1"${state.level <= 1 ? ' disabled' : ''}>← Previous</button>${levelSlider}<button type="button" data-companion-level-step="1"${state.level >= 60 ? ' disabled' : ''}>Next →</button></div>`
    : levelSlider;
  const checklistProgress = ['warrior', 'shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(classId) ? loadWarriorChecklistProgress(storage, classId) : [];
  const dungeonProgress = classId === 'warrior' ? loadWarriorDungeonProgress(storage) : classId === 'shaman' ? loadShamanDungeonProgress(storage) : classId === 'mage' ? loadMageDungeonProgress(storage) : classId === 'paladin' ? loadPaladinDungeonProgress(storage) : classId === 'hunter' ? loadHunterDungeonProgress(storage) : classId === 'rogue' ? loadRogueDungeonProgress(storage) : {};
  return `<section class="wow-leveling-companion${classId === 'shaman' ? ' wow-shaman-companion' : classId === 'mage' ? ' wow-mage-companion' : ''}" data-guide-design-standard="universal" data-leveling-companion data-class-id="${escapeHtml(classId)}" style="--class-accent:${escapeHtml(classRecord.color || '#c79c6e')}" aria-labelledby="${prefix}-companion-title"><header><div><p class="wow-companion-kicker">Field guide · ${escapeHtml(classRecord.name || classId)}</p><h2 id="${prefix}-companion-title">${title}</h2></div><span data-companion-level-badge>Level ${state.level}</span></header><div class="wow-companion-controls"><label for="${prefix}-companion-level">Current level <output data-companion-level>${state.level}</output></label>${levelControl}${specializationControl}</div><div class="wow-companion-tabs" role="tablist" aria-label="${escapeHtml(classRecord.name || classId)} companion guide">${tabs}</div><div class="wow-companion-panel" id="${prefix}-companion-panel" role="tabpanel" tabindex="0" aria-labelledby="${prefix}-companion-tab-${state.tab}" data-companion-panel>${renderPanel(state, guideData, escapeHtml, progressionEngine, storage, 'all', classId === 'rogue' ? 'skinning-leatherworking' : 'mining-blacksmithing', checklistProgress, 'all', dungeonProgress)}</div><span class="visually-hidden" data-companion-status role="status" aria-live="polite"></span></section>`;
}

export function initializeLevelingCompanion(root, { classId, currentLevel = 1, selectedSpecialization = '', guideData = {}, progressionEngine = {}, storage } = {}) {
  const companion = root.querySelector('[data-leveling-companion]');
  if (!companion || companion.dataset.companionInitialized) return;
  companion.dataset.companionInitialized = 'true';
  const classRecord = guideData.classRecord || {};
  const specializations = classRecord.specializations || guideData.specializations || [];
  const escapeHtml = escapeText;
  let state = loadCompanionState(classId, { level: currentLevel, specializationId: selectedSpecialization, tab: 'overview' }, specializations, storage);
  let gearFilter = 'all';
  let professionChoice = classId === 'rogue' ? 'skinning-leatherworking' : 'mining-blacksmithing';
  let checklistProgress = ['warrior', 'shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(classId) ? loadWarriorChecklistProgress(storage, classId) : [];
  let checklistFilter = 'all';
  let dungeonProgress = classId === 'warrior' ? loadWarriorDungeonProgress(storage) : classId === 'shaman' ? loadShamanDungeonProgress(storage) : classId === 'mage' ? loadMageDungeonProgress(storage) : classId === 'paladin' ? loadPaladinDungeonProgress(storage) : classId === 'hunter' ? loadHunterDungeonProgress(storage) : classId === 'rogue' ? loadRogueDungeonProgress(storage) : {};
  const levelInput = companion.querySelector('[data-companion-level-input]');
  const levelOutput = companion.querySelector('[data-companion-level]');
  const levelBadge = companion.querySelector('[data-companion-level-badge]');
  const previousLevelButton = companion.querySelector('[data-companion-level-step="-1"]');
  const nextLevelButton = companion.querySelector('[data-companion-level-step="1"]');
  const specializationSelect = companion.querySelector('[data-companion-spec]');
  const panelElement = companion.querySelector('[data-companion-panel]');
  const status = companion.querySelector('[data-companion-status]');
  const tabs = [...companion.querySelectorAll('[data-companion-tab]')];
  let activeTalentId = '';
  let talentTooltipPinned = false;
  let outsideClickListener = null;
  let escapeKeyListener = null;

  const findTalentButton = talentId => [...(panelElement.querySelectorAll?.('[data-companion-talent]') || [])]
    .find(button => button.dataset.companionTalent === talentId);
  const closeTalentTooltip = (restoreFocus = false) => {
    if (!activeTalentId) return;
    if (outsideClickListener) {
      companion.ownerDocument?.removeEventListener('click', outsideClickListener, true);
      outsideClickListener = null;
    }
    if (escapeKeyListener) {
      companion.ownerDocument?.removeEventListener('keydown', escapeKeyListener, true);
      escapeKeyListener = null;
    }
    findTalentButton(activeTalentId)?.setAttribute('aria-expanded', 'false');
    const tooltip = panelElement.querySelector?.('[data-companion-talent-tooltip]');
    if (tooltip) tooltip.hidden = true;
    const previousId = activeTalentId;
    activeTalentId = '';
    talentTooltipPinned = false;
    if (restoreFocus) findTalentButton(previousId)?.focus?.({ preventScroll: true });
  };
  const showTalentTooltip = (button, pinned = false) => {
    let data;
    try { data = JSON.parse(button.dataset.talentTooltip || '{}'); } catch { return; }
    if (activeTalentId && activeTalentId !== button.dataset.companionTalent) {
      findTalentButton(activeTalentId)?.setAttribute('aria-expanded', 'false');
    }
    activeTalentId = button.dataset.companionTalent;
    talentTooltipPinned = pinned;
    button.setAttribute('aria-expanded', 'true');
    const tooltip = panelElement.querySelector?.('[data-companion-talent-tooltip]');
    if (!tooltip) return;
    tooltip.innerHTML = renderTalentTooltipContent(data, escapeHtml);
    tooltip.hidden = false;
    if (!outsideClickListener && companion.ownerDocument?.addEventListener) {
      outsideClickListener = outsideEvent => {
        if (!companion.contains(outsideEvent.target)) closeTalentTooltip();
      };
      companion.ownerDocument.addEventListener('click', outsideClickListener, true);
    }
    if (!escapeKeyListener && companion.ownerDocument?.addEventListener) {
      escapeKeyListener = keyEvent => {
        if (keyEvent.key !== 'Escape') return;
        keyEvent.preventDefault();
        closeTalentTooltip(true);
      };
      companion.ownerDocument.addEventListener('keydown', escapeKeyListener, true);
    }
    const layout = tooltip.closest?.('[data-companion-tree-layout]');
    const boundary = layout || panelElement;
    const anchorRect = button.getBoundingClientRect?.();
    const tooltipRect = tooltip.getBoundingClientRect?.();
    const boundaryRect = boundary.getBoundingClientRect?.();
    if (anchorRect && tooltipRect && boundaryRect && globalThis.innerWidth && globalThis.innerHeight) {
      const position = calculateTalentTooltipPosition(anchorRect, tooltipRect, { width: globalThis.innerWidth, height: globalThis.innerHeight }, boundaryRect);
      tooltip.style.left = `${position.left}px`;
      tooltip.style.top = `${position.top}px`;
    }
  };

  const update = change => {
    state = classId === 'shaman' && change.specializationId && change.specializationId !== state.specializationId
      ? changeCompanionSpecialization(state, change.specializationId, specializations, storage)
      : updateCompanionState(classId, state, change, specializations);
    levelInput.value = String(state.level);
    levelInput.setAttribute('aria-valuetext', `Level ${state.level}`);
    levelOutput.value = String(state.level);
    levelOutput.textContent = String(state.level);
    levelBadge.textContent = `Level ${state.level}`;
    if (previousLevelButton) previousLevelButton.disabled = state.level <= 1;
    if (nextLevelButton) nextLevelButton.disabled = state.level >= 60;
    specializationSelect.value = state.specializationId;
    for (const tab of tabs) {
      const selected = tab.dataset.companionTab === state.tab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    panelElement.setAttribute('aria-labelledby', `${classId}-companion-tab-${state.tab}`);
    panelElement.innerHTML = renderPanel(state, guideData, escapeHtml, progressionEngine, storage, gearFilter, professionChoice, checklistProgress, checklistFilter, dungeonProgress);
    if (!saveCompanionState(state, storage) && status) status.textContent = 'This browser could not save companion preferences.';
    else if (status) status.textContent = '';
    if (activeTalentId) {
      const activeTalent = findTalentButton(activeTalentId);
      if (activeTalent) showTalentTooltip(activeTalent, talentTooltipPinned);
      else closeTalentTooltip();
    }
  };

  companion.addEventListener('input', event => {
    if (event.target.matches('[data-companion-level-input]')) update({ level: event.target.value });
  });
  companion.addEventListener('error', event => {
    const image = event.target;
    if (!image.matches?.('[data-shaman-combat-icon]')) return;
    image.hidden = true;
  }, true);
  companion.addEventListener('change', event => {
    if (event.target.matches('[data-companion-spec]')) update({ specializationId: event.target.value });
    if (event.target.matches('[data-companion-faction]')) update({ faction: event.target.value });
    if (event.target.matches('[data-dungeon-task]')) {
      const taskId = event.target.dataset.dungeonTask;
      dungeonProgress = { ...dungeonProgress, [taskId]: event.target.checked };
      const saved = classId === 'paladin' ? savePaladinDungeonProgress(dungeonProgress, storage)
        : classId === 'shaman'
        ? saveShamanDungeonProgress(dungeonProgress, storage)
        : classId === 'mage' ? saveMageDungeonProgress(dungeonProgress, storage)
          : classId === 'hunter' ? saveHunterDungeonProgress(dungeonProgress, storage)
            : classId === 'rogue' ? saveRogueDungeonProgress(dungeonProgress, storage)
          : saveWarriorDungeonProgress(dungeonProgress, storage);
      panelElement.innerHTML = renderPanel(state, guideData, escapeHtml, progressionEngine, storage, gearFilter, professionChoice, checklistProgress, checklistFilter, dungeonProgress);
      [...panelElement.querySelectorAll('[data-dungeon-task]')].find(input => input.dataset.dungeonTask === taskId)?.focus();
      if (!saved && status) status.textContent = `This browser could not save ${{ paladin: 'Paladin', shaman: 'Shaman', mage: 'Mage', hunter: 'Hunter', rogue: 'Rogue', warrior: 'Warrior' }[classId] || 'class'} dungeon preparation progress.`;
    }
    if (event.target.matches('[data-warrior-checklist-filter]')) {
      checklistFilter = WARRIOR_CHECKLIST_CATEGORIES.includes(event.target.value) ? event.target.value : 'all';
      panelElement.innerHTML = renderPanel(state, guideData, escapeHtml, progressionEngine, storage, gearFilter, professionChoice, checklistProgress, checklistFilter, dungeonProgress);
    }
    if (event.target.matches('[data-warrior-checklist-task]')) {
      const taskId = event.target.dataset.levelingChecklistTask || event.target.dataset.warriorChecklistTask;
      const openSections = [...panelElement.querySelectorAll('[data-checklist-section]')]
        .filter(section => section.open).map(section => section.dataset.checklistSection);
      checklistProgress = event.target.checked ? [...checklistProgress, taskId] : checklistProgress.filter(id => id !== taskId);
      const saved = saveWarriorChecklistProgress(checklistProgress, storage, classId);
      panelElement.innerHTML = renderPanel(state, guideData, escapeHtml, progressionEngine, storage, gearFilter, professionChoice, checklistProgress, checklistFilter, dungeonProgress);
      for (const section of panelElement.querySelectorAll('[data-checklist-section]')) section.open = openSections.includes(section.dataset.checklistSection);
      const changedTask = [...panelElement.querySelectorAll('[data-warrior-checklist-task]')]
        .find(input => (input.dataset.levelingChecklistTask || input.dataset.warriorChecklistTask) === taskId);
      changedTask?.closest('[data-checklist-section]')?.setAttribute('open', '');
      changedTask?.focus();
      if (!saved && status) status.textContent = 'This browser could not save checklist progress.';
    }
  });
  companion.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const talentButton = event.target.closest?.('[data-companion-talent]');
    if (talentButton && companion.contains(talentButton)) showTalentTooltip(talentButton);
  });
  companion.addEventListener('pointerout', event => {
    if (talentTooltipPinned || !activeTalentId) return;
    const tooltip = panelElement.querySelector?.('[data-companion-talent-tooltip]');
    if (tooltip?.contains?.(event.relatedTarget)) return;
    const activeButton = findTalentButton(activeTalentId);
    if (activeButton?.contains?.(event.relatedTarget)) return;
    if (event.target.closest?.('[data-companion-talent]') || event.target.closest?.('[data-companion-talent-tooltip]')) closeTalentTooltip();
  });
  companion.addEventListener('focusin', event => {
    const talentButton = event.target.closest?.('[data-companion-talent]');
    if (talentButton && companion.contains(talentButton)) showTalentTooltip(talentButton);
  });
  companion.addEventListener('focusout', event => {
    if (talentTooltipPinned || !activeTalentId) return;
    const tooltip = panelElement.querySelector?.('[data-companion-talent-tooltip]');
    if (tooltip?.contains?.(event.relatedTarget)) return;
    if (!event.relatedTarget?.closest?.('[data-companion-talent]')) closeTalentTooltip();
  });
  companion.addEventListener('click', event => {
    const closeButton = event.target.closest?.('[data-talent-tooltip-close]');
    if (closeButton) {
      event.preventDefault?.();
      closeTalentTooltip(true);
      return;
    }
    const talentButton = event.target.closest?.('[data-companion-talent]');
    if (talentButton && (!companion.contains || companion.contains(talentButton))) {
      if (activeTalentId === talentButton.dataset.companionTalent && talentTooltipPinned) {
        closeTalentTooltip();
        return;
      }
      activeTalentId = talentButton.dataset.companionTalent;
      update({ selectedTalentId: activeTalentId });
      const currentButton = findTalentButton(activeTalentId);
      currentButton?.focus?.({ preventScroll: true });
      if (currentButton) showTalentTooltip(currentButton, true);
      return;
    }
    const activeTooltip = panelElement.querySelector?.('[data-companion-talent-tooltip]');
    if (activeTalentId && !activeTooltip?.contains?.(event.target)) closeTalentTooltip();
    const gearFilterButton = event.target.closest?.('[data-companion-gear-filter]');
    if (gearFilterButton) {
      gearFilter = gearFilterButton.dataset.companionGearFilter;
      panelElement.innerHTML = renderPanel(state, guideData, escapeHtml, progressionEngine, storage, gearFilter, professionChoice, checklistProgress, checklistFilter, dungeonProgress);
      return;
    }
    const professionButton = event.target.closest?.('[data-profession-choice]');
    if (professionButton) {
      professionChoice = professionButton.dataset.professionChoice;
      panelElement.innerHTML = renderPanel(state, guideData, escapeHtml, progressionEngine, storage, gearFilter, professionChoice, checklistProgress, checklistFilter, dungeonProgress);
      return;
    }
    const levelStep = event.target.closest?.('[data-companion-level-step]');
    if (levelStep) {
      update({ level: state.level + Number(levelStep.dataset.companionLevelStep) });
      return;
    }
    const tab = event.target.closest?.('[data-companion-tab]');
    if (tab) update({ tab: tab.dataset.companionTab });
  });
  companion.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeTalentId) {
      event.preventDefault();
      closeTalentTooltip(true);
      return;
    }
    const currentIndex = tabs.indexOf(event.target.closest?.('[data-companion-tab]'));
    if (currentIndex < 0) return;
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[nextIndex].focus();
    update({ tab: tabs[nextIndex].dataset.companionTab });
  });
}
