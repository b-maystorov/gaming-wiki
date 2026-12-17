import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import clientData from '../dist/data/games/world-of-warcraft-forever-client-data.json' with { type: 'json' };
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import guidedData from '../dist/data/games/world-of-warcraft-forever-guided-builds.json' with { type: 'json' };
import {
  getCompanionPanel,
  renderLevelingCompanion,
  renderTalentTooltipContent,
  validateCompanionTalentTiers
} from '../dist/js/wow-leveling-companion.js';
import {
  availableWowTalentPoints,
  resolveWowGuidedBuild,
  validateWowGuidedBuild,
  validateWowTalentAllocation
} from '../dist/js/wow-forever.js';

const root = new URL('../', import.meta.url).pathname;
const hunter = wowData.classes.find(record => record.id === 'hunter');
const talentClass = clientData.classes.find(record => record.id === 'hunter');
const builds = guidedData.builds.filter(build => build.classId === 'hunter');
const progressionEngine = {
  builds: guidedData.builds,
  catalog: clientData,
  resolve: resolveWowGuidedBuild,
  availablePoints: availableWowTalentPoints,
  validate: validateWowTalentAllocation
};
const guideData = { classRecord: hunter, talentClass };
const levels = [10, 25, 40, 60];

function renderState(level, specializationId, selectedTalentId = '') {
  const saved = { level, specializationId, tab: 'talents', selectedTalentId };
  return renderLevelingCompanion({
    classId: 'hunter',
    currentLevel: level,
    selectedSpecialization: specializationId,
    guideData,
    progressionEngine,
    storage: { getItem: () => JSON.stringify(saved) }
  });
}

function decodeAttribute(value) {
  return value.replaceAll('&quot;', '"').replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
}

test('Hunter has a sourced full-level automatic order for each specialization', () => {
  assert.deepEqual(builds.map(build => build.specializationId).sort(), ['beast-mastery', 'marksmanship', 'survival']);
  const sourceIds = new Set(guidedData.sources.map(source => source.id));
  for (const build of builds) {
    assert.equal(build.verificationStatus, 'source-supported');
    assert.equal(build.coverage.highestDocumentedLevel, 60);
    assert.equal(build.talentOrder.length, 51);
    assert.ok(build.sourceIds.every(id => sourceIds.has(id)), `${build.specializationId} source attribution`);
    assert.equal(validateWowGuidedBuild(build, clientData).valid, true, build.specializationId);
  }
  assert.match(builds.find(build => build.specializationId === 'beast-mastery').summary, /Summon Hawk.*review/i);
});

test('Hunter talent point budget is one per level from 10 through 60', () => {
  assert.deepEqual(levels.map(level => availableWowTalentPoints(level, 0)), [1, 16, 31, 51]);
});

for (const build of builds) {
  test(`Hunter ${build.specializationId} resolver and shared renderer allocate verified ranks`, async () => {
    const tree = talentClass.trees.find(item => item.id === build.specializationId);
    assert.ok(tree);

    for (let level = 10; level <= 60; level += 1) {
      const snapshot = resolveWowGuidedBuild(build, clientData, level);
      assert.equal(snapshot.valid, true, `${build.specializationId} level ${level}: ${snapshot.issues.join('; ')}`);
      assert.equal(snapshot.total, level - 9);
      assert.deepEqual(talentClass.trees.flatMap(item => validateCompanionTalentTiers(item, snapshot.allocation)), []);
    }

    for (const talentTree of talentClass.trees) {
      assert.ok(talentTree.icon, `${talentTree.name} has its local tree icon`);
      await readFile(resolve(root, 'dist', talentTree.icon));
      for (const talent of talentTree.talents) {
        assert.ok(talent.icon, `${talent.name} has its local talent icon`);
        assert.equal(talent.rankEffects.length, talent.maxRank, `${talent.name} has rank-specific client effects`);
        await readFile(resolve(root, 'dist', talent.icon));
      }
    }

    for (const level of levels) {
      const state = { classId: 'hunter', level, specializationId: build.specializationId, tab: 'talents' };
      const panel = getCompanionPanel(state, guideData, progressionEngine);
      const talentData = panel.treeData;
      assert.equal(talentData.tree.id, build.specializationId);
      assert.equal(talentData.recommended.valid, true);
      assert.equal(talentData.recommended.total, level - 9);
      assert.equal(talentData.validation.total, level - 9);
      assert.deepEqual(talentData.validation.issues, []);

      const html = renderState(level, build.specializationId);
      for (const talentTree of talentClass.trees) {
        assert.match(html, new RegExp(`class="wow-companion-tree[^\"]* tree-${talentTree.id}[^\"]*"`));
        assert.ok(html.includes(`src="${talentTree.icon}"`));
      }
      assert.match(html, /source-supported proposed order/i);
      assert.match(html, new RegExp(`${level - 9} \/ ${level - 9}`));

      const allocated = Object.entries(talentData.allocation).filter(([, rank]) => rank > 0);
      assert.equal(allocated.reduce((total, [, rank]) => total + rank, 0), level - 9);
      for (const [talentId, rank] of allocated) {
        const talent = talentClass.trees.flatMap(item => item.talents).find(item => item.id === talentId);
        assert.ok(talent && rank <= talent.maxRank, `${talentId} stays within its maximum rank`);
        assert.match(html, new RegExp(`<article class="wow-companion-tree-node is-spent[^\"]*"[^>]*><button[^>]*data-companion-talent="${talentId}"[\\s\\S]*?<strong>${rank}\\/${talent.maxRank}<\\/strong>`));
      }
    }
  });
}

test('Hunter shared talent tooltips show the allocated rank and next verified rank effect', () => {
  for (const build of builds) {
    const snapshot = resolveWowGuidedBuild(build, clientData, 25);
    const talent = talentClass.trees.flatMap(item => item.talents).find(item => {
      const rank = Number(snapshot.allocation[item.id]) || 0;
      return rank > 0 && rank < item.maxRank && item.rankEffects?.[rank];
    });
    assert.ok(talent, `${build.specializationId} has a current rank and next rank to show`);
    const rank = snapshot.allocation[talent.id];
    const html = renderState(25, build.specializationId, talent.id);
    const encoded = html.match(new RegExp(`data-companion-talent="${talent.id}" data-talent-tooltip="([^\"]+)"`))?.[1];
    assert.ok(encoded, `${talent.name} includes shared tooltip data`);
    const tooltip = JSON.parse(decodeAttribute(encoded));
    assert.equal(tooltip.rank, rank);
    assert.equal(tooltip.currentEffect, talent.rankEffects[rank - 1]);
    assert.equal(tooltip.nextEffect, talent.rankEffects[rank]);
    const content = renderTalentTooltipContent(tooltip);
    assert.ok(content.includes(talent.rankEffects[rank - 1]));
    assert.ok(content.includes(talent.rankEffects[rank]));
  }
});
