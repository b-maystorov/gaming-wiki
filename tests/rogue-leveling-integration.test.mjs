import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import clientData from '../dist/data/games/world-of-warcraft-forever-client-data.json' with { type: 'json' };
import { buildRogueGuideData } from '../dist/js/wow-forever.js';
import { getCompanionPanel, initializeLevelingCompanion, ROGUE_CHECKLIST_STORAGE_KEY, loadWarriorChecklistProgress } from '../dist/js/wow-leveling-companion.js';

const classRecord = wowData.classes.find(item => item.id === 'rogue');
const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'];
const guideData = buildRogueGuideData({ classRecord, wowData, clientData });

function initialize(level, specializationId, faction = 'Alliance', checked = []) {
  const handlers = {};
  const values = new Map([[ROGUE_CHECKLIST_STORAGE_KEY, JSON.stringify(checked)]]);
  const stateKey = `bm-wow-leveling-companion-v1:rogue`;
  values.set(stateKey, JSON.stringify({ level, specializationId, tab: 'overview', faction }));
  const panel = { innerHTML: '', setAttribute() {}, querySelectorAll: () => [] };
  const levelInput = { value: String(level), matches: selector => selector === '[data-companion-level-input]', setAttribute() {} };
  const specialization = { value: specializationId, matches: selector => selector === '[data-companion-spec]' };
  const buttons = tabs.map(tab => ({ dataset: { companionTab: tab }, setAttribute(name, value) { this[name] = value; } }));
  const companion = {
    dataset: {},
    querySelector(selector) {
      return ({ '[data-companion-level-input]': levelInput, '[data-companion-level]': { value: String(level), textContent: String(level) }, '[data-companion-level-badge]': { textContent: '' }, '[data-companion-level-step="-1"]': { disabled: false }, '[data-companion-level-step="1"]': { disabled: false }, '[data-companion-spec]': specialization, '[data-companion-panel]': panel, '[data-companion-status]': { textContent: '' } })[selector];
    },
    querySelectorAll: () => buttons,
    addEventListener(type, handler) { handlers[type] = handler; }
  };
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'rogue', currentLevel: level, selectedSpecialization: specializationId, guideData, storage });
  return { handlers, panel, buttons, values, storage };
}

test('real Rogue app guide data feeds all specializations, levels, faction zones, quest cards and Overview', async () => {
  const appSource = await readFile(new URL('../dist/js/app.js', import.meta.url), 'utf8');
  assert.match(appSource, /guideData:\s*buildRogueGuideData\(/);
  assert.ok(guideData.rogueLeveling);
  assert.equal(guideData.warriorLeveling, wowData.warriorLeveling, 'the shared Forever zone index is connected');

  for (const specializationId of ['assassination', 'combat', 'subtlety']) for (const level of [15, 35, 60]) {
    const state = { classId: 'rogue', level, specializationId, tab: 'overview', faction: 'Alliance' };
    const overview = getCompanionPanel(state, guideData);
    assert.ok(overview.sections.some(section => section.title === 'Leveling and class quests'), `${specializationId} ${level}: Overview summarizes Leveling`);
    assert.ok(overview.sourceIds.includes('icy-forever-zone-levels'));
    const leveling = getCompanionPanel({ ...state, tab: 'leveling' }, guideData);
    assert.equal(leveling.warriorLeveling.specializationId, specializationId);
    assert.equal(leveling.warriorLeveling.level, level);
    assert.ok(leveling.warriorLeveling.currentZones.length, `${specializationId} ${level}: current zones are filtered`);
    assert.ok(leveling.warriorLeveling.classQuests.length, `${specializationId} ${level}: faction Rogue quests are connected`);
    const { handlers, panel, buttons } = initialize(level, specializationId);
    const levelingTab = buttons.find(button => button.dataset.companionTab === 'leveling');
    handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? levelingTab : null } });
    assert.match(panel.innerHTML, /data-leveling-class="rogue"/);
    assert.match(panel.innerHTML, /data-leveling-checklist-task="rogue-poisons-alliance"/);
    assert.match(panel.innerHTML, /Quest route, objectives and rewards/);
    assert.match(panel.innerHTML, /Pick Lock/);
    assert.match(panel.innerHTML, /Energy/);
  }
  const horde = getCompanionPanel({ classId: 'rogue', level: 20, specializationId: 'combat', tab: 'leveling', faction: 'Horde' }, guideData);
  assert.ok(horde.warriorLeveling.classQuests.some(quest => quest.id === 'rogue-poisons-horde'));
  assert.ok(!horde.warriorLeveling.classQuests.some(quest => quest.id === 'rogue-poisons-alliance'));
});

test('Rogue checklist completion persists under a Rogue-only key and reloads', () => {
  const { handlers, panel, buttons, values, storage } = initialize(20, 'combat');
  const levelingTab = buttons.find(button => button.dataset.companionTab === 'leveling');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? levelingTab : null } });
  assert.match(panel.innerHTML, /data-warrior-checklist-task="rogue-poisons-alliance"/);
  const check = { dataset: { warriorChecklistTask: 'rogue-poisons-alliance', levelingChecklistTask: 'rogue-poisons-alliance' }, checked: true, matches: selector => selector === '[data-warrior-checklist-task]', focus() {}, closest: () => null };
  handlers.change({ target: check });
  assert.deepEqual(loadWarriorChecklistProgress(storage, 'rogue'), ['rogue-poisons-alliance']);
  assert.deepEqual(JSON.parse(values.get(ROGUE_CHECKLIST_STORAGE_KEY)), ['rogue-poisons-alliance']);
  assert.match(panel.innerHTML, /data-leveling-checklist-task="rogue-poisons-alliance" checked/);
});
