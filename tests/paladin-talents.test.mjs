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
import { availableWowTalentPoints, resolveWowGuidedBuild, validateWowGuidedBuild, validateWowTalentAllocation } from '../dist/js/wow-forever.js';

const paladin = wowData.classes.find(record => record.id === 'paladin');
const talentClass = clientData.classes.find(record => record.id === 'paladin');
const builds = guidedData.builds.filter(build => build.classId === 'paladin');
const progressionEngine = {
  builds: guidedData.builds,
  catalog: clientData,
  resolve: resolveWowGuidedBuild,
  availablePoints: availableWowTalentPoints,
  validate: validateWowTalentAllocation
};
const guideData = { classRecord: paladin, talentClass };
const levels = [10, 25, 40, 60];

function renderState(level, specializationId, selectedTalentId = '') {
  const saved = { level, specializationId, tab: 'talents', selectedTalentId };
  const storage = { getItem: () => JSON.stringify(saved) };
  return renderLevelingCompanion({
    classId: 'paladin',
    currentLevel: level,
    selectedSpecialization: specializationId,
    guideData,
    progressionEngine,
    storage
  });
}

function decodeAttribute(value) {
  return value.replaceAll('&quot;', '"').replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

test('Paladin has one source-supported, full-level build for each matching talent tree', () => {
  assert.deepEqual(builds.map(build => build.specializationId).sort(), ['holy', 'protection', 'retribution']);
  const sourceIds = new Set(guidedData.sources.map(source => source.id));
  for (const build of builds) {
    assert.equal(build.verificationStatus, 'source-supported');
    assert.equal(build.coverage.highestDocumentedLevel, 60);
    assert.equal(build.talentOrder.length, 51);
    assert.ok(build.sourceIds.every(id => sourceIds.has(id)), `${build.specializationId} source attribution`);
    assert.equal(validateWowGuidedBuild(build, clientData).valid, true, build.specializationId);
    assert.match(build.confidence, /not tested in game/i);
  }
});

test('Paladin talent budget follows Forever levels 10, 25, 40 and 60', () => {
  assert.deepEqual(levels.map(level => availableWowTalentPoints(level, 0)), [1, 16, 31, 51]);
});

for (const build of builds) {
  test(`${build.specializationId} automatically allocates and renders at requested levels`, () => {
    const tree = talentClass.trees.find(item => item.id === build.specializationId);
    assert.ok(tree);
    for (let level = 10; level <= 60; level += 1) {
      const snapshot = resolveWowGuidedBuild(build, clientData, level);
      assert.equal(snapshot.valid, true, `${build.specializationId} level ${level}`);
      assert.equal(snapshot.total, level - 9);
      assert.deepEqual(talentClass.trees.flatMap(item => validateCompanionTalentTiers(item, snapshot.allocation)), []);
    }
    for (const level of levels) {
      const state = { classId: 'paladin', level, specializationId: build.specializationId, tab: 'talents' };
      const panel = getCompanionPanel(state, guideData, progressionEngine);
      const talentData = panel.treeData;
      assert.equal(talentData.tree.id, build.specializationId);
      assert.equal(talentData.recommended.valid, true);
      assert.equal(talentData.recommended.total, level - 9);
      assert.equal(talentData.validation.total, level - 9);
      assert.deepEqual(talentData.validation.issues, []);
      assert.deepEqual(tree && validateCompanionTalentTiers(tree, talentData.allocation), []);

      const html = renderState(level, build.specializationId);
      assert.match(html, new RegExp(`data-companion-tree-layout`));
      assert.match(html, new RegExp(`class="wow-companion-tree[^\"]* tree-${build.specializationId}[^"]*"`));
      assert.match(html, /data-companion-talent="[^"]+"[^>]*>.*?<strong>\d+\/\d+<\/strong>/s);
      assert.match(html, /class="wow-companion-tree-node is-spent/);
      assert.match(html, new RegExp(`${level - 9} / ${level - 9}`));
      assert.match(html, /source-supported proposed order/i);
    }
  });
}

test('Paladin talent tooltips carry current and next rank effects through rendered talent buttons', () => {
  for (const build of builds) {
    const panel = getCompanionPanel({ classId: 'paladin', level: 25, specializationId: build.specializationId, tab: 'talents' }, guideData, progressionEngine);
    const talent = panel.treeData.tree.talents.find(item => {
      const rank = Number(panel.treeData.allocation[item.id]) || 0;
      return rank > 0 && rank < item.maxRank && item.rankEffects?.[rank];
    });
    assert.ok(talent, `${build.specializationId} has a ranked talent with a next effect`);
    const rank = panel.treeData.allocation[talent.id];
    const html = renderState(25, build.specializationId, talent.id);
    const escaped = talent.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = html.match(new RegExp(`data-companion-talent="${escaped}" data-talent-tooltip="([^"]+)"`));
    assert.ok(match, `${talent.name} tooltip payload rendered`);
    const tooltip = JSON.parse(decodeAttribute(match[1]));
    assert.equal(tooltip.rank, rank);
    assert.equal(tooltip.currentEffect, talent.rankEffects[rank - 1]);
    assert.equal(tooltip.nextEffect, talent.rankEffects[rank]);
    const renderedTooltip = renderTalentTooltipContent(tooltip);
    assert.match(renderedTooltip, /Current effect/);
    assert.match(renderedTooltip, new RegExp(`Next rank \\(${rank + 1}\\)`));
    assert.ok(renderedTooltip.includes(escapeHtml(talent.rankEffects[rank])));
  }
});

test('switching Paladin specializations retains level and saved talent state', () => {
  const store = new Map();
  const storage = { getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value) };
  const first = { classId: 'paladin', level: 25, specializationId: 'holy', tab: 'talents' };
  assert.equal(saveCompanionState(first, storage), true);
  const switched = { ...first, specializationId: 'protection' };
  assert.equal(saveCompanionState(switched, storage), true);
  const restored = loadCompanionState('paladin', { ...first, specializationId: 'protection' }, paladin.specializations, storage);
  assert.equal(restored.level, 25);
  assert.equal(restored.specializationId, 'protection');
  const panel = getCompanionPanel({ ...restored, tab: 'talents' }, guideData, progressionEngine);
  assert.equal(panel.treeData.tree.id, 'protection');
  assert.equal(panel.treeData.recommended.total, 16);
});

test('level snapshots expose the documented level-60 distribution', () => {
  for (const build of builds) {
    const snapshot = resolveWowGuidedBuild(build, clientData, 60);
    const distribution = Object.fromEntries(talentClass.trees.map(tree => [tree.id,
      tree.talents.reduce((total, talent) => total + (Number(snapshot.allocation[talent.id]) || 0), 0)
    ]));
    assert.deepEqual(distribution, build.finalDistribution);
    assert.equal(Object.values(distribution).reduce((sum, points) => sum + points, 0), 51);
  }
});
