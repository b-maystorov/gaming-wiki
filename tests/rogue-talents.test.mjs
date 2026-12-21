import test from 'node:test';
import assert from 'node:assert/strict';
import clientData from '../dist/data/games/world-of-warcraft-forever-client-data.json' with { type: 'json' };
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import guidedData from '../dist/data/games/world-of-warcraft-forever-guided-builds.json' with { type: 'json' };
import {
  getCompanionPanel,
  renderLevelingCompanion,
  renderTalentTooltipContent,
  saveCompanionState,
  loadCompanionState,
  validateCompanionTalentTiers
} from '../dist/js/wow-leveling-companion.js';
import {
  availableWowTalentPoints,
  resolveWowGuidedBuild,
  validateWowGuidedBuild,
  validateWowTalentAllocation
} from '../dist/js/wow-forever.js';

const rogue = wowData.classes.find(record => record.id === 'rogue');
const talentClass = clientData.classes.find(record => record.id === 'rogue');
const builds = guidedData.builds.filter(build => build.classId === 'rogue');
const levels = [10, 25, 40, 60];
const progressionEngine = {
  builds: guidedData.builds,
  catalog: clientData,
  resolve: resolveWowGuidedBuild,
  availablePoints: availableWowTalentPoints,
  validate: validateWowTalentAllocation
};
const guideData = { classRecord: rogue, talentClass };

function renderState(level, specializationId, selectedTalentId = '') {
  const saved = { level, specializationId, tab: 'talents', selectedTalentId };
  const storage = { getItem: () => JSON.stringify(saved) };
  return renderLevelingCompanion({
    classId: 'rogue', currentLevel: level, selectedSpecialization: specializationId,
    guideData, progressionEngine, storage
  });
}

function decodeAttribute(value) {
  return value.replaceAll('&quot;', '"').replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
}

test('Rogue has a complete, attributed community progression for each specialization', () => {
  assert.deepEqual(builds.map(build => build.specializationId).sort(), ['assassination', 'combat', 'subtlety']);
  const sourceIds = new Set(guidedData.sources.map(source => source.id));
  for (const build of builds) {
    assert.equal(build.coverage.status, 'complete');
    assert.equal(build.coverage.highestDocumentedLevel, 60);
    assert.equal(build.talentOrder.length, 51);
    assert.ok(build.sourceIds.every(id => sourceIds.has(id)));
    assert.equal(validateWowGuidedBuild(build, clientData).valid, true, build.specializationId);
    assert.match(build.confidence, /community point order/i);
    assert.match(build.confidence, /not a Blizzard recommendation/i);
  }
});

test('Rogue resolver respects point budgets, ranks, prerequisites and tree tiers at requested levels', () => {
  assert.deepEqual(levels.map(level => availableWowTalentPoints(level, 0)), [1, 16, 31, 51]);
  for (const build of builds) {
    const tree = talentClass.trees.find(item => item.id === build.specializationId);
    assert.ok(tree);
    for (const level of levels) {
      const snapshot = resolveWowGuidedBuild(build, clientData, level);
      assert.equal(snapshot.valid, true, `${build.specializationId} level ${level}: ${snapshot.issues.join('; ')}`);
      assert.equal(snapshot.total, level - 9);
      assert.deepEqual(talentClass.trees.flatMap(item => validateCompanionTalentTiers(item, snapshot.allocation)), []);
      for (const [talentId, rank] of Object.entries(snapshot.allocation)) {
        const talent = talentClass.trees.flatMap(item => item.talents).find(item => item.id === talentId);
        assert.ok(talent && rank > 0 && rank <= talent.maxRank, `${talentId} stays within its rank cap`);
      }
    }
  }
});

test('Rogue renders matching tree highlights and rank-aware tooltip data for every specialization', () => {
  for (const build of builds) {
    for (const level of levels) {
      const panel = getCompanionPanel({ classId: 'rogue', level, specializationId: build.specializationId, tab: 'talents' }, guideData, progressionEngine);
      assert.equal(panel.treeData.tree.id, build.specializationId);
      assert.equal(panel.treeData.recommended.valid, true);
      assert.equal(panel.treeData.recommended.total, level - 9);
      const html = renderState(level, build.specializationId);
      assert.match(html, new RegExp(`tree-${build.specializationId}`));
      assert.match(html, /class="wow-companion-tree-node is-spent/);
      assert.match(html, new RegExp(`${level - 9} \/ ${level - 9}`));
      assert.match(html, /source-supported proposed order/i);
      assert.match(html, /community guidance, not an official or in-game-tested build/i);
      for (const [talentId, rank] of Object.entries(panel.treeData.allocation)) {
        const escapedId = talentId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        assert.match(html, new RegExp(`data-companion-talent="${escapedId}"[^>]*>.*?<strong>${rank}\\/`, 's'));
      }
    }
    const panel = getCompanionPanel({ classId: 'rogue', level: 10, specializationId: build.specializationId, tab: 'talents' }, guideData, progressionEngine);
    const talent = panel.treeData.tree.talents.find(item => {
      const rank = Number(panel.treeData.allocation[item.id]) || 0;
      return rank > 0 && rank < item.maxRank && item.rankEffects?.[rank];
    });
    assert.ok(talent, `${build.specializationId} has a current and next rank effect`);
    const html = renderState(10, build.specializationId, talent.id);
    const escapedId = talent.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const payload = html.match(new RegExp(`data-companion-talent="${escapedId}" data-talent-tooltip="([^"]+)"`))?.[1];
    assert.ok(payload, `${talent.name} tooltip is rendered`);
    const tooltip = JSON.parse(decodeAttribute(payload));
    assert.equal(tooltip.rank, panel.treeData.allocation[talent.id]);
    assert.equal(tooltip.currentEffect, talent.rankEffects[tooltip.rank - 1]);
    assert.equal(tooltip.nextEffect, talent.rankEffects[tooltip.rank]);
    assert.ok(renderTalentTooltipContent(tooltip).includes(tooltip.nextEffect));
  }
});

test('switching Rogue specialization retains the saved level and renders its matching progression', () => {
  const store = new Map();
  const storage = { getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value) };
  const initial = { classId: 'rogue', level: 40, specializationId: 'assassination', tab: 'talents' };
  assert.equal(saveCompanionState(initial, storage), true);
  assert.equal(saveCompanionState({ ...initial, specializationId: 'subtlety' }, storage), true);
  const restored = loadCompanionState('rogue', { ...initial, specializationId: 'subtlety' }, rogue.specializations, storage);
  assert.equal(restored.level, 40);
  assert.equal(restored.specializationId, 'subtlety');
  const panel = getCompanionPanel(restored, guideData, progressionEngine);
  assert.equal(panel.treeData.tree.id, 'subtlety');
  assert.equal(panel.treeData.recommended.total, 31);
});
