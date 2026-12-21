import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import clientData from '../dist/data/games/world-of-warcraft-forever-client-data.json' with { type: 'json' };
import guidedData from '../dist/data/games/world-of-warcraft-forever-guided-builds.json' with { type: 'json' };
import {
  availableWowTalentPoints,
  resolveWowGuidedBuild,
  validateWowTalentAllocation
} from '../dist/js/wow-forever.js';
import { getCompanionPanel, initializeLevelingCompanion } from '../dist/js/wow-leveling-companion.js';

const hunter = wowData.classes.find(item => item.id === 'hunter');
const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'];
const guideData = {
  classRecord: hunter,
  guide: hunter.starterGuide,
  sources: wowData.sources,
  talentClass: clientData.classes.find(item => item.id === 'hunter'),
  combatCatalog: clientData,
  hunterCombat: wowData.hunterCombat,
  hunterLeveling: wowData.hunterLeveling,
  hunterDungeonGuide: wowData.hunterDungeonGuide,
  hunterEquipment: wowData.hunterEquipment,
  hunterProfessions: wowData.hunterProfessions,
  warriorLeveling: wowData.warriorLeveling,
  dungeonIndex: wowData.warriorLeveling.dungeons,
  dungeons: wowData.dungeons
};
const progressionEngine = {
  builds: guidedData.builds,
  catalog: clientData,
  resolve: resolveWowGuidedBuild,
  availablePoints: availableWowTalentPoints,
  validate: validateWowTalentAllocation
};

function initialize(state) {
  const handlers = {};
  const stored = new Map([['bm-wow-leveling-companion-v1:hunter', JSON.stringify(state)]]);
  const level = { value: String(state.level), matches: selector => selector === '[data-companion-level-input]', setAttribute() {} };
  const output = { value: String(state.level), textContent: String(state.level) };
  const badge = { textContent: `Level ${state.level}` };
  const specialization = { value: state.specializationId, matches: selector => selector === '[data-companion-spec]' };
  const previous = { disabled: false, dataset: { companionLevelStep: '-1' } };
  const next = { disabled: false, dataset: { companionLevelStep: '1' } };
  const panel = { innerHTML: '', setAttribute() {}, querySelectorAll: () => [] };
  const status = { textContent: '' };
  const tabButtons = tabs.map(tab => ({ dataset: { companionTab: tab }, setAttribute(name, value) { this[name] = value; } }));
  const companion = {
    dataset: {},
    querySelector(selector) {
      return ({ '[data-companion-level-input]': level, '[data-companion-level]': output,
        '[data-companion-level-badge]': badge, '[data-companion-level-step="-1"]': previous,
        '[data-companion-level-step="1"]': next, '[data-companion-spec]': specialization,
        '[data-companion-panel]': panel, '[data-companion-status]': status })[selector];
    },
    querySelectorAll: () => tabButtons,
    addEventListener(type, handler) { handlers[type] = handler; }
  };
  initializeLevelingCompanion({ querySelector: () => companion }, {
    classId: 'hunter', currentLevel: state.level, selectedSpecialization: state.specializationId,
    guideData, progressionEngine,
    storage: { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) }
  });
  return { handlers, panel, tabButtons };
}

test('loaded Hunter guide records render on the first click for every spec and requested level', async () => {
  const appSource = await readFile(new URL('../dist/js/app.js', import.meta.url), 'utf8');
  const pageSource = await readFile(new URL('../dist/js/wow-forever.js', import.meta.url), 'utf8');
  assert.match(appSource, /fetch\('\.\/data\/games\/world-of-warcraft-forever\.json'\)/);
  assert.match(pageSource, /wowData:\s*data/);

  for (const specializationId of ['beast-mastery', 'marksmanship', 'survival']) {
    for (const level of [15, 33, 60]) {
      const { handlers, panel, tabButtons } = initialize({ classId: 'hunter', level, specializationId, tab: 'overview' });
      for (const tab of tabs) {
        const button = tabButtons.find(item => item.dataset.companionTab === tab);
        handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? button : null } });
        assert.ok(panel.innerHTML.includes('data-companion-heading'), `${specializationId} level ${level}: ${tab} has a rendered panel`);
        if (tab === 'overview') {
          assert.match(panel.innerHTML, /leveling guidance|Level 60 leveling guidance/i);
          assert.match(panel.innerHTML, /Combat and pet play/);
          assert.match(panel.innerHTML, /Weapons &amp; Gear/);
          assert.doesNotMatch(panel.innerHTML, /coming soon/i, `${specializationId} level ${level}: overview does not misreport loaded guide data`);
        }
        if (tab === 'stats') assert.match(panel.innerHTML, /Hunter attributes/);
        if (tab === 'talents') assert.match(panel.innerHTML, /data-companion-tree/);
        if (tab === 'combat') assert.match(panel.innerHTML, /data-hunter-combat/);
        if (tab === 'gear') assert.match(panel.innerHTML, /data-warrior-gear-guide/);
        if (tab === 'leveling') assert.match(panel.innerHTML, /data-leveling-class="hunter"/);
        if (tab === 'dungeons') assert.match(panel.innerHTML, /data-warrior-dungeons/);
        if (tab === 'professions') assert.match(panel.innerHTML, /data-warrior-professions/);
        if (tab === 'gold-farming') assert.match(panel.innerHTML, /data-gold-method/);
      }
    }
  }
});

test('Overview identifies a genuinely absent Hunter level-band record while retaining loaded sections', () => {
  const panel = getCompanionPanel({ classId: 'hunter', level: 33, specializationId: 'marksmanship', tab: 'overview', faction: 'Alliance' }, { ...guideData, hunterLeveling: { ...wowData.hunterLeveling, levelBands: [] } });
  assert.match(panel.notices.join(' '), /No specialization-specific leveling record is stored for Hunter Marksmanship at level 33/);
  assert.ok(panel.sections.some(section => section.title === 'Combat and pet play'));
  assert.ok(panel.sections.some(section => section.title === 'Weapons & Gear'));
  assert.ok(panel.sections.some(section => section.title === 'Dungeon preparation'));
});
