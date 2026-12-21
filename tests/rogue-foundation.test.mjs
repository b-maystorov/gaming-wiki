import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import clientData from '../dist/data/games/world-of-warcraft-forever-client-data.json' with { type: 'json' };
import artwork from '../dist/data/games/world-of-warcraft-forever-artwork.json' with { type: 'json' };
import guidedData from '../dist/data/games/world-of-warcraft-forever-guided-builds.json' with { type: 'json' };
import { renderWowPage } from '../dist/js/wow-forever.js';
import {
  changeCompanionSpecialization,
  initializeLevelingCompanion,
  renderLevelingCompanion
} from '../dist/js/wow-leveling-companion.js';

const root = new URL('../', import.meta.url).pathname;
const rogue = wowData.classes.find(item => item.id === 'rogue');
const talentClass = clientData.classes.find(item => item.id === 'rogue');
const specifications = ['assassination', 'combat', 'subtlety'];
const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'];
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function renderClass(level, specializationId) {
  return renderWowPage({ view: 'wow-class', classRecord: rogue }, wowData, escapeHtml, artwork,
    { currentLevel: level, classId: 'rogue', specializationId }, {}, clientData, guidedData);
}

test('Rogue class directory route uses the shared guide header, authentic icon, specialization tabs and level controls', async () => {
  const directory = renderWowPage({ view: 'wow-classes' }, wowData, escapeHtml, artwork, {}, {}, clientData, guidedData);
  assert.match(directory, /href="#game\/world-of-warcraft\/classes\/rogue"/);
  const appSource = await readFile(new URL('../dist/js/app.js', import.meta.url), 'utf8');
  assert.match(appSource, /initializeRogueGuide\(main\)/);
  assert.match(appSource, /route\.classRecord\?\.id === 'rogue'/);
  for (const specializationId of specifications) for (const level of [1, 15, 35, 60]) {
    const html = renderClass(level, specializationId);
    assert.match(html, /class="wow-class-guide wow-rogue-guide" data-rogue-guide/);
    assert.match(html, /class="wow-warrior-header" data-shared-class-hero/);
    assert.ok(html.includes(`src="${talentClass.icon}"`), 'Rogue uses the client-mapped local class icon');
    assert.ok(await readFile(resolve(root, 'dist', talentClass.icon)));
    assert.equal((html.match(/data-rogue-spec-tab=/g) || []).length, 3);
    assert.match(html, new RegExp(`data-rogue-spec-tab="${specializationId}"`));
    assert.match(html, new RegExp(`value="${level}"[^>]*data-companion-level-input`));
    assert.match(html, /data-companion-level-step="-1"/);
    assert.match(html, /data-companion-level-step="1"/);
    assert.equal((html.match(/data-companion-tab=/g) || []).length, 9);
  }
  assert.deepEqual(rogue.specializations.map(spec => spec.focus), [
    'Poisons, critical strikes and finishing moves.',
    'Sustained melee damage and weapon specialization.',
    'Stealth, openers and control.'
  ]);
});

test('Rogue companion restores saved state, preserves level on specialization changes, and renders every shared tab', () => {
  const saved = new Map();
  const state = { classId: 'rogue', level: 35, specializationId: 'subtlety', tab: 'overview' };
  const storage = { getItem: key => saved.get(key) || (key === 'bm-wow-leveling-companion-v1:rogue' ? JSON.stringify(state) : null), setItem: (key, value) => saved.set(key, value) };
  const guideData = { classRecord: rogue, guide: rogue.starterGuide, talentClass, sources: wowData.sources };
  const progressionEngine = { builds: guidedData.builds, catalog: clientData };
  const initial = renderLevelingCompanion({ classId: 'rogue', currentLevel: 1, selectedSpecialization: 'assassination', guideData, progressionEngine, storage });
  assert.match(initial, /value="35"[^>]*data-companion-level-input/);
  assert.match(initial, /value="subtlety" selected/);
  assert.doesNotMatch(initial, /data-warrior-checklist-task/, 'Rogue does not read or write another class checklist');
  const switched = changeCompanionSpecialization(state, 'combat', rogue.specializations, storage);
  assert.equal(switched.level, 35);
  assert.equal(switched.specializationId, 'combat');

  const handlers = {};
  const panel = { innerHTML: '', setAttribute() {}, querySelectorAll: () => [] };
  const tabButtons = tabs.map(tab => ({ dataset: { companionTab: tab }, setAttribute(name, value) { this[name] = value; } }));
  const level = { value: '35', matches: selector => selector === '[data-companion-level-input]', setAttribute() {} };
  const output = { value: '35', textContent: '35' };
  const badge = { textContent: 'Level 35' };
  const specialization = { value: 'subtlety', matches: selector => selector === '[data-companion-spec]' };
  const companion = {
    dataset: {},
    querySelector(selector) { return ({ '[data-companion-level-input]': level, '[data-companion-level]': output,
      '[data-companion-level-badge]': badge, '[data-companion-level-step="-1"]': null,
      '[data-companion-level-step="1"]': null, '[data-companion-spec]': specialization,
      '[data-companion-panel]': panel, '[data-companion-status]': { textContent: '' } })[selector]; },
    querySelectorAll: () => tabButtons,
    addEventListener(type, handler) { handlers[type] = handler; }
  };
  initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'rogue', currentLevel: 35,
    selectedSpecialization: 'subtlety', guideData, progressionEngine, storage });
  for (const tab of tabs) {
    const button = tabButtons.find(item => item.dataset.companionTab === tab);
    handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? button : null } });
    assert.equal(button['aria-selected'], 'true', `${tab} selected on first click`);
    assert.match(panel.innerHTML, /data-companion-heading/);
  }
});

test('Rogue talent trees and sources load with complete source-supported automatic builds', () => {
  assert.equal(talentClass.trees.length, 3);
  for (const tree of talentClass.trees) assert.ok(tree.icon && tree.talents.length);
  assert.ok(wowData.sources.some(source => source.id === rogue.sourceId));
  const builds = guidedData.builds.filter(build => build.classId === 'rogue');
  assert.deepEqual(builds.map(build => build.specializationId).sort(), specifications);
  for (const build of builds) {
    assert.equal(build.coverage.status, 'complete');
    assert.equal(build.coverage.highestDocumentedLevel, 60);
    assert.ok(build.sourceIds.every(id => guidedData.sources.some(source => source.id === id)));
  }
});
