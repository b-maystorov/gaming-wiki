import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import clientData from '../dist/data/games/world-of-warcraft-forever-client-data.json' with { type: 'json' };
import guidedData from '../dist/data/games/world-of-warcraft-forever-guided-builds.json' with { type: 'json' };
import {
  changeCompanionSpecialization,
  getCompanionPanel,
  renderLevelingCompanion
} from '../dist/js/wow-leveling-companion.js';
import { availableWowTalentPoints, buildRogueGuideData, resolveWowGuidedBuild, validateWowTalentAllocation } from '../dist/js/wow-forever.js';

const root = new URL('../', import.meta.url).pathname;
const rogue = wowData.classes.find(record => record.id === 'rogue');
const talentClass = clientData.classes.find(record => record.id === 'rogue');
const builds = guidedData.builds;
const progressionEngine = {
  builds,
  catalog: clientData,
  resolve: resolveWowGuidedBuild,
  availablePoints: availableWowTalentPoints,
  validate: validateWowTalentAllocation
};
const guideData = buildRogueGuideData({ classRecord: rogue, wowData, clientData });
const specs = ['assassination', 'combat', 'subtlety'];

function renderState(level, specializationId) {
  const saved = { level, specializationId, tab: 'combat' };
  return renderLevelingCompanion({
    classId: 'rogue', currentLevel: level, selectedSpecialization: specializationId,
    guideData, progressionEngine, storage: { getItem: () => JSON.stringify(saved) }
  });
}

function ability(panel, name) {
  return panel.sections.flatMap(section => section.steps).find(step => step.ability === name)?.abilityData
    || panel.upcoming.find(item => item.name === name);
}

test('App Rogue data loader feeds real panels at levels 15, 35 and 60 for all specializations', () => {
  assert.equal(guideData.rogueCombat, wowData.rogueCombat);
  assert.equal(guideData.talentClass, talentClass);
  for (const specializationId of specs) {
    for (const level of [15, 35, 60]) {
      const state = { classId: 'rogue', specializationId, level, tab: 'combat' };
      const panel = getCompanionPanel(state, guideData, progressionEngine);
      assert.equal(panel.rogueCombatGuide.specializationId, specializationId);
      assert.ok(panel.rogueCombatGuide.sections.some(section => section.steps.length));
      assert.match(renderState(level, specializationId), /data-rogue-combat/);

      const overview = getCompanionPanel({ ...state, tab: 'overview' }, guideData, progressionEngine);
      assert.ok(overview.sections.some(section => section.title === 'Combat, Stealth and poisons'));
      assert.doesNotMatch(JSON.stringify(overview.notices), /Guide data coming soon/);
      const overviewHtml = renderLevelingCompanion({
        classId: 'rogue', currentLevel: level, selectedSpecialization: specializationId,
        guideData, progressionEngine, storage: { getItem: () => null }
      });
      assert.match(overviewHtml, /Combat, Stealth and poisons/);
      assert.doesNotMatch(overviewHtml, /Guide data coming soon for this specialization and level/);

      for (const tab of ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming']) {
        const tabPanel = getCompanionPanel({ ...state, tab }, guideData, progressionEngine);
        assert.ok(tabPanel.heading, `${specializationId}, level ${level}, ${tab} has a rendered panel`);
      }
    }
  }
});

test('Rogue combat priorities and shared cards render for all three specializations and levels', async () => {
  const sourceIds = new Set(wowData.sources.map(source => source.id));
  for (const sourceId of wowData.rogueCombat.sourceIds) assert.ok(sourceIds.has(sourceId), `Rogue combat source ${sourceId} is attributed`);
  for (const specializationId of specs) {
    for (const sourceId of wowData.rogueCombat.specializations[specializationId].sourceIds) {
      assert.ok(sourceIds.has(sourceId), `${specializationId} source ${sourceId} is attributed`);
    }
    for (const level of [10, 19, 20, 24, 30, 32, 40, 60]) {
      const state = { classId: 'rogue', specializationId, level, tab: 'combat' };
      const panel = getCompanionPanel(state, guideData, progressionEngine);
      const combat = panel.rogueCombatGuide;
      assert.equal(combat.classId, 'rogue');
      assert.equal(combat.level, level);
      assert.equal(combat.specializationId, specializationId);
      assert.ok(combat.sections.some(section => section.steps.length), `${specializationId} has level ${level} priorities`);
      assert.match(combat.mechanics, /Energy per second/);
      assert.match(combat.mechanics, /Combo Points/);
      assert.ok(combat.sections.some(section => section.id === 'defensiveUtility'));
      assert.ok(combat.sections.some(section => section.id === 'beforeFight'));

      const html = renderState(level, specializationId);
      assert.match(html, new RegExp(`data-rogue-combat data-combat-level="${level}" data-combat-specialization="${specializationId}"`));
      assert.match(html, /wow-warrior-combat-step/);
      assert.match(html, /<details>/, 'shared expandable ability details render');
      assert.doesNotMatch(html, /data-mage-combat|data-hunter-combat|data-paladin-combat/);
      const iconPaths = [...html.matchAll(/data-rogue-combat-icon src="([^"]+)"/g)].map(match => match[1]);
      assert.ok(iconPaths.length, `${specializationId} level ${level} has Rogue icons`);
      for (const icon of iconPaths) await access(resolve(root, 'dist', icon));
    }
  }
});

test('Rogue Combat resolves every verified special ability icon from its Forever spell ID to a local asset', async () => {
  const expected = {
    Blind: { spellId: 2094, token: 'spell_shadow_mindsteal' },
    Evasion: { spellId: 5277, token: 'spell_shadow_shadowward' },
    Vanish: { spellId: 1856, token: 'ability_vanish' },
    Shank: { spellId: 1329283, token: 'ability_theblackarrow' },
    'Expose Armor': { spellId: 8647, token: 'ability_warrior_riposte' },
    Garrote: { spellId: 703, token: 'ability_rogue_garrote' },
    'Cheap Shot': { spellId: 1833, token: 'ability_cheapshot' }
  };
  const registeredSources = new Set(wowData.sources.map(source => source.id));
  assert.ok(registeredSources.has('wowhead-forever-rogue-combat-icons'));
  assert.ok(registeredSources.has('wowforever-client-icons'));

  for (const [name, record] of Object.entries(expected)) {
    const spellRecord = Object.values(clientData.spellDescriptions).find(item => item.id === record.spellId);
    assert.ok(spellRecord, `${name} is tied to a Forever spellbook ID`);
    const mapping = wowData.rogueCombat.abilityIcons[name];
    assert.equal(mapping.token, record.token, `${name} uses the verified game icon token`);
    assert.equal(mapping.url, `assets/images/wow-forever/icons/${record.token}.jpg`);
    assert.equal(mapping.sourceId, 'wowhead-forever-rogue-combat-icons');
    assert.equal(mapping.assetSourceId, 'wowforever-client-icons');
    await access(resolve(root, 'dist', mapping.url));
  }

  const renderedAbilityNames = new Set();
  for (const specializationId of specs) for (const level of [15, 35, 60]) {
    const html = renderState(level, specializationId);
    assert.doesNotMatch(html, /Spell icon not verified/, `${specializationId} level ${level} has no unresolved Combat icon`);
    for (const [, name] of html.matchAll(/data-ability-name="([^"]+)"/g)) renderedAbilityNames.add(name);
  }
  for (const name of Object.keys(expected)) assert.ok(renderedAbilityNames.has(name), `${name} appears in the shared Rogue Combat rendering path`);
});

test('Rogue trainer, talent and poison quest abilities filter by level and unlock type', () => {
  const assassination10 = getCompanionPanel({ classId: 'rogue', specializationId: 'assassination', level: 10, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(assassination10, 'Kick').availability, 'upcoming');
  assert.equal(ability(assassination10, 'Poisons').unlockType, 'class-quest');
  assert.equal(ability(assassination10, 'Poisons').availability, 'upcoming');

  const beforePoisonQuest = getCompanionPanel({ classId: 'rogue', specializationId: 'assassination', level: 19, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(beforePoisonQuest, 'Instant Poison').availability, 'upcoming');
  const poisonEligible = getCompanionPanel({ classId: 'rogue', specializationId: 'assassination', level: 20, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(poisonEligible, 'Instant Poison').availability, 'quest-required');
  assert.equal(ability(poisonEligible, 'Instant Poison').unlockType, 'class-quest');
  assert.equal(ability(poisonEligible, 'Deadly Poison').availability, 'upcoming');
  assert.equal(ability(poisonEligible, 'Poisons').availability, 'quest-required');

  const level30 = getCompanionPanel({ classId: 'rogue', specializationId: 'assassination', level: 30, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(level30, 'Deadly Poison').availability, 'quest-required');
  assert.equal(ability(level30, 'Wound Poison').availability, 'upcoming');
  const level32 = getCompanionPanel({ classId: 'rogue', specializationId: 'assassination', level: 32, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(level32, 'Wound Poison').availability, 'quest-required');

  const level39 = getCompanionPanel({ classId: 'rogue', specializationId: 'assassination', level: 39, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(level39, 'Mutilate').availability, 'upcoming');
  const level40 = getCompanionPanel({ classId: 'rogue', specializationId: 'assassination', level: 40, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(level40, 'Mutilate').availability, 'available');
  assert.equal(ability(level40, 'Mutilate').unlockType, 'talent');

  const subtlety30 = getCompanionPanel({ classId: 'rogue', specializationId: 'subtlety', level: 30, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(subtlety30, 'Hemorrhage').availability, 'upcoming');
  const subtlety32 = getCompanionPanel({ classId: 'rogue', specializationId: 'subtlety', level: 32, tab: 'combat' }, guideData, progressionEngine).rogueCombatGuide;
  assert.equal(ability(subtlety32, 'Hemorrhage').availability, 'available');
  assert.equal(ability(subtlety32, 'Hemorrhage').unlockType, 'talent');
});

test('Rogue combat priority sections and key tooltips stay specialization-specific', () => {
  const at = (specializationId, level) => getCompanionPanel({
    classId: 'rogue', specializationId, level, tab: 'combat'
  }, guideData, progressionEngine).rogueCombatGuide;
  const assassination = at('assassination', 40);
  const combat = at('combat', 40);
  const subtlety = at('subtlety', 40);
  assert.ok(assassination.sections.find(section => section.id === 'singleTarget').steps.some(step => step.ability === 'Mutilate'));
  assert.ok(combat.sections.find(section => section.id === 'singleTarget').steps.some(step => step.ability === 'Sinister Strike'));
  assert.ok(combat.sections.find(section => section.id === 'multipleTargets').steps.some(step => step.ability === 'Blade Flurry'));
  assert.ok(subtlety.sections.find(section => section.id === 'singleTarget').steps.some(step => step.ability === 'Hemorrhage'));
  assert.ok(subtlety.sections.find(section => section.id === 'singleTarget').steps.some(step => step.ability === 'Rupture'));
  assert.ok(combat.sections.find(section => section.id === 'defensiveUtility').steps.some(step => step.ability === 'Kick'));
  assert.match(renderState(20, 'combat'), /Class quest unlock · level 20/);
  assert.match(renderState(20, 'combat'), /Trainer spell · level 12/);
  assert.match(renderState(40, 'assassination'), /Talent route · 1\/1/);
});

test('Rogue specialization switching keeps the selected level and refreshes combat data', () => {
  const state = { classId: 'rogue', level: 35, specializationId: 'combat', tab: 'combat' };
  const switched = changeCompanionSpecialization(state, 'subtlety', rogue.specializations);
  assert.equal(switched.level, 35);
  assert.equal(switched.specializationId, 'subtlety');
  assert.equal(getCompanionPanel(switched, guideData, progressionEngine).rogueCombatGuide.specializationId, 'subtlety');
  assert.match(renderState(switched.level, switched.specializationId), /data-combat-level="35" data-combat-specialization="subtlety"/);
});

