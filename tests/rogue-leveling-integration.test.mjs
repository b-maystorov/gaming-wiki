import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import clientData from '../dist/data/games/world-of-warcraft-forever-client-data.json' with { type: 'json' };
import dungeonPreparation from '../dist/data/games/world-of-warcraft-forever-dungeon-prep.json' with { type: 'json' };
import guidedData from '../dist/data/games/world-of-warcraft-forever-guided-builds.json' with { type: 'json' };
import { availableWowTalentPoints, buildRogueGuideData, resolveWowGuidedBuild, validateWowTalentAllocation } from '../dist/js/wow-forever.js';
import { buildRogueDungeonPreparation, getCompanionPanel, initializeLevelingCompanion, renderLevelingCompanion, ROGUE_CHECKLIST_STORAGE_KEY, ROGUE_DUNGEON_PROGRESS_STORAGE_KEY, loadWarriorChecklistProgress } from '../dist/js/wow-leveling-companion.js';

const classRecord = wowData.classes.find(item => item.id === 'rogue');
const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'];
const guideData = buildRogueGuideData({ classRecord, wowData, clientData, dungeonPreparation });
const progressionEngine = {
  builds: guidedData.builds,
  catalog: clientData,
  resolve: resolveWowGuidedBuild,
  availablePoints: availableWowTalentPoints,
  validate: validateWowTalentAllocation
};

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
  initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'rogue', currentLevel: level, selectedSpecialization: specializationId, guideData, progressionEngine, storage });
  return { handlers, panel, buttons, values, storage, levelInput, specialization };
}

test('real Rogue app guide renders existing content on each tab first click for every spec and review level', () => {
  const expectedContent = {
    overview: ['Stats', 'Combat, Stealth and poisons', 'Gold farming'],
    stats: ['data-stats-specialization=', 'Rogue attributes'],
    talents: ['wow-companion-tree-node is-spent', 'data-talent-tooltip=', 'source-supported proposed order'],
    combat: ['data-rogue-combat', 'Energy', 'Combo Points', 'Stealth', 'poison'],
    gear: ['data-warrior-gear-guide', 'Advanced details'],
    leveling: ['data-leveling-class="rogue"', 'data-leveling-checklist-task='],
    dungeons: ['data-warrior-dungeons', 'data-dungeon-task='],
    professions: ['data-warrior-professions', 'data-profession-pair=', 'data-rogue-profession-checklist'],
    'gold-farming': ['data-gold-level=', 'data-leveling-checklist-task=', 'Pick Pocket']
  };

  for (const specializationId of ['assassination', 'combat', 'subtlety']) for (const level of [15, 35, 60]) {
    const { handlers, panel, buttons } = initialize(level, specializationId);
    for (const tab of tabs) {
      const button = buttons.find(item => item.dataset.companionTab === tab);
      handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? button : null } });
      assert.equal(button['aria-selected'], 'true', `${specializationId} ${level}: ${tab} selected on click`);
      assert.match(panel.innerHTML, /data-companion-heading/);
      for (const expected of expectedContent[tab]) {
        assert.ok(panel.innerHTML.includes(expected), `${specializationId} ${level}: first click on ${tab} renders ${expected}`);
      }
      assert.doesNotMatch(panel.innerHTML, /Guide data coming soon/, `${specializationId} ${level}: ${tab} does not hide connected guide data behind a placeholder`);
    }
  }
});

test('real Rogue app data renders level-aware Stats and Overview with ranked and unranked shared layouts', async () => {
  const appSource = await readFile(new URL('../dist/js/app.js', import.meta.url), 'utf8');
  const sharedCss = await readFile(new URL('../dist/css/portal.css', import.meta.url), 'utf8');
  assert.match(appSource, /guideData:\s*buildRogueGuideData\(/);
  assert.equal(guideData.classRecord.statsGuide, classRecord.statsGuide, 'the real Rogue builder carries Stats on the class record');
  assert.deepEqual(Object.keys(classRecord.statsGuide.priorities), ['assassination', 'combat', 'subtlety']);
  assert.match(sharedCss, /\.wow-stat-priority-group ol/);
  assert.match(sharedCss, /\.wow-stat-priority-group ul/);
  assert.match(sharedCss, /grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,12rem\),1fr\)\)/, 'unranked recommendation cards retain the readable shared grid');

  for (const specializationId of ['assassination', 'combat', 'subtlety']) for (const level of [15, 35, 50, 60]) {
    const state = { classId: 'rogue', level, specializationId, tab: 'stats', faction: 'Alliance' };
    const stats = getCompanionPanel(state, guideData);
    const profile = stats.priority;
    assert.equal(stats.statsGuide, classRecord.statsGuide);
    assert.equal(profile.id, specializationId);
    assert.equal(profile.level, level);
    assert.equal(profile.ranked, level === 60);
    assert.match(profile.label, level === 15 ? /1–20/ : level === 35 ? /21–40/ : level === 60 ? /Level 60/ : /41–59/);
    assert.ok(stats.sourceIds.includes(profile.sourceIds[0]));

    const overview = getCompanionPanel({ ...state, tab: 'overview' }, guideData);
    const summary = overview.sections.find(section => section.title === 'Stats');
    assert.ok(summary, `${specializationId} ${level}: Overview includes available stat data`);
    assert.ok(summary.items.length >= 5);
    assert.ok(overview.sourceIds.includes(profile.sourceIds[0]));

    const { handlers, panel, buttons, levelInput, specialization } = initialize(level, specializationId);
    const statsTab = buttons.find(button => button.dataset.companionTab === 'stats');
    handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? statsTab : null } });
    assert.match(panel.innerHTML, new RegExp(`data-stats-specialization="${specializationId}"`));
    assert.match(panel.innerHTML, new RegExp(`data-stats-level="${level}"`));
    assert.match(panel.innerHTML, /Rogue attributes/);
    assert.match(panel.innerHTML, /data-stat-id="agility"/);
    assert.match(panel.innerHTML, /data-stat-id="weapon-damage"/);
    assert.doesNotMatch(panel.innerHTML, /is-missing/, `${specializationId} ${level}: displayed attributes have shared icons`);
    const priorityHtml = panel.innerHTML.match(/<section class="wow-stat-priority">([\s\S]*?)<\/section>/)?.[1] || '';
    if (level < 60) {
      assert.match(priorityHtml, /<ul>/, 'unranked leveling recommendations use list cards');
      assert.doesNotMatch(priorityHtml, /<ol>|wow-stat-priority-rank|wow-stat-order-bar/);
    } else {
      assert.match(priorityHtml, /<ol>/, 'source-ordered level-60 recommendations use the shared ranked list');
      assert.match(priorityHtml, /wow-stat-priority-rank/);
      assert.match(priorityHtml, /wow-stat-order-bar/);
    }

    levelInput.value = String(level === 15 ? 35 : 15);
    handlers.input({ target: levelInput });
    assert.match(panel.innerHTML, new RegExp(`data-stats-level="${level === 15 ? 35 : 15}"`));
    specialization.value = specializationId === 'assassination' ? 'subtlety' : 'assassination';
    handlers.change({ target: specialization });
    assert.match(panel.innerHTML, new RegExp(`data-stats-specialization="${specialization.value}"`));
  }
});

test('real Rogue app guide data feeds all specializations, levels, faction zones, quest cards and Overview', async () => {
  const appSource = await readFile(new URL('../dist/js/app.js', import.meta.url), 'utf8');
  assert.match(appSource, /guideData:\s*buildRogueGuideData\(/);
  assert.ok(guideData.rogueLeveling);
  assert.equal(guideData.warriorLeveling, wowData.warriorLeveling, 'the shared Forever zone index is connected');

  for (const specializationId of ['assassination', 'combat', 'subtlety']) for (const level of [15, 35, 60]) {
    const state = { classId: 'rogue', level, specializationId, tab: 'overview', faction: 'Alliance' };
    const overview = getCompanionPanel(state, guideData);
    assert.ok(overview.sections.some(section => section.title === 'Leveling and class quests'), `${specializationId} ${level}: Overview summarizes Leveling`);
    assert.ok(overview.sections.some(section => section.title === 'Dungeon preparation'), `${specializationId} ${level}: Overview summarizes dungeon data`);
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

test('real Rogue app guide data feeds profession cards, level bands, Overview and saved checklist for every specialization', async () => {
  const appSource = await readFile(new URL('../dist/js/app.js', import.meta.url), 'utf8');
  assert.match(appSource, /guideData:\s*buildRogueGuideData\(/);
  assert.equal(guideData.rogueProfessions, wowData.rogueProfessions);
  assert.deepEqual(guideData.rogueProfessions.combinations.map(pair => pair.id), [
    'skinning-leatherworking', 'herbalism-alchemy', 'mining-engineering'
  ]);
  assert.match(renderLevelingCompanion({ classId: 'rogue', currentLevel: 15, selectedSpecialization: 'assassination', guideData }), /data-companion-tab="professions"/);

  const recommendation = 'skinning-leatherworking';
  for (const specializationId of ['assassination', 'combat', 'subtlety']) for (const level of [15, 35, 60]) {
    const state = { classId: 'rogue', level, specializationId, tab: 'professions', faction: 'Alliance' };
    const projection = getCompanionPanel(state, guideData).warriorProfessionGuide;
    assert.ok(projection, `${specializationId} ${level}: real app builder reaches shared profession projection`);
    assert.equal(projection.level, level);
    assert.equal(projection.specializationId, specializationId);
    assert.equal(projection.recommendation, level < 60 ? recommendation : null);
    assert.equal(projection.activity, wowData.rogueProfessions.activityNotes[level <= 20 ? '1-20' : level <= 40 ? '21-40' : '60']);
    assert.equal(projection.recipes.length, 5);
    assert.ok(projection.sourceIds.includes('method-rogue-professions-2026-12'));

    const overview = getCompanionPanel({ ...state, tab: 'overview' }, guideData);
    assert.ok(overview.sections.some(section => section.title === 'Professions' && section.items.some(item => item.includes('Skinning + Leatherworking'))));
    assert.ok(overview.sourceIds.includes('method-rogue-professions-2026-12'));

    const { handlers, panel, buttons, values, storage } = initialize(level, specializationId);
    const professionsTab = buttons.find(button => button.dataset.companionTab === 'professions');
    handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? professionsTab : null } });
    assert.match(panel.innerHTML, /data-warrior-professions/);
    assert.match(panel.innerHTML, new RegExp(`data-specialization="${specializationId}"`));
    assert.match(panel.innerHTML, /Skinning \+ Leatherworking/);
    assert.match(panel.innerHTML, /Herbalism \+ Alchemy/);
    assert.match(panel.innerHTML, /Mining \+ Engineering/);
    assert.match(panel.innerHTML, /Handstitched Leather Vest/);
    assert.match(panel.innerHTML, /Leatherworking skill 25 required/);
    assert.match(panel.innerHTML, /Character-level requirement not verified/);
    assert.match(panel.innerHTML, /recipe acquisition is not stated/i);
    assert.match(panel.innerHTML, /data-rogue-profession-checklist/);
    assert.match(panel.innerHTML, /data-profession-pair="skinning-leatherworking"/);
    if (level < 60) assert.match(panel.innerHTML, /Recommended now/);
    else assert.doesNotMatch(panel.innerHTML, /Recommended now/);
    assert.match(panel.innerHTML, /profession bonus/);

    const alternative = { dataset: { professionChoice: 'herbalism-alchemy' } };
    handlers.click({ target: { closest: selector => selector === '[data-profession-choice]' ? alternative : null } });
    assert.match(panel.innerHTML, /data-profession-pair="herbalism-alchemy"[^>]*is-selected|class="wow-warrior-profession-card is-selected" data-profession-pair="herbalism-alchemy"/);
    const check = { dataset: { warriorChecklistTask: 'rogue-profession-pairing', levelingChecklistTask: 'rogue-profession-pairing' }, checked: true, matches: selector => selector === '[data-warrior-checklist-task]', focus() {}, closest: () => null };
    handlers.change({ target: check });
    assert.deepEqual(loadWarriorChecklistProgress(storage, 'rogue'), ['rogue-profession-pairing']);
    assert.deepEqual(JSON.parse(values.get(ROGUE_CHECKLIST_STORAGE_KEY)), ['rogue-profession-pairing']);
    assert.match(panel.innerHTML, /data-leveling-checklist-task="rogue-profession-pairing" checked/);
  }
});

test('real Rogue app gold data filters by level/spec, renders sourced farms and persists its checklist', async () => {
  const appSource = await readFile(new URL('../dist/js/app.js', import.meta.url), 'utf8');
  assert.match(appSource, /guideData:\s*buildRogueGuideData\(/);
  assert.equal(guideData.rogueGoldFarming, wowData.rogueGoldFarming);
  assert.equal(guideData.rogueGoldFarming.methods.length, 3);

  for (const specializationId of ['assassination', 'combat', 'subtlety']) for (const level of [15, 35, 60]) {
    const state = { classId: 'rogue', specializationId, faction: 'Alliance', level, tab: 'gold-farming' };
    const panelData = getCompanionPanel(state, guideData);
    assert.equal(panelData.goldFarming.rogueGuide, wowData.rogueGoldFarming);
    const overview = getCompanionPanel({ ...state, tab: 'overview' }, guideData);
    assert.ok(overview.sections.some(section => section.title === 'Gold farming'));
    assert.ok(overview.sourceIds.includes('ahledger-rogue-gold-2026-12'));

    const { handlers, panel, buttons, values, storage, levelInput, specialization } = initialize(level, specializationId);
    const goldTab = buttons.find(button => button.dataset.companionTab === 'gold-farming');
    handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? goldTab : null } });
    assert.match(panel.innerHTML, new RegExp(`data-gold-level="${level}"`));
    assert.match(panel.innerHTML, new RegExp(`data-gold-spec="${specializationId}"`));
    assert.match(panel.innerHTML, new RegExp(wowData.rogueGoldFarming.specializationGuidance[specializationId].title));
    assert.match(panel.innerHTML, /Pick Pocket during normal humanoid pulls/);
    assert.match(panel.innerHTML, /Lockpicking source conflict/);
    assert.match(panel.innerHTML, /Source ↗/);
    assert.doesNotMatch(panel.innerHTML, /\d+(?:\.\d+)?\s*(?:gold|g)\s*(?:\/|per )\s*(?:hour|hr)/i);

    if (level === 15) assert.doesNotMatch(panel.innerHTML, /Scarlet Monastery humanoid pickpocket route/);
    if (level === 35) assert.match(panel.innerHTML, /Scarlet Monastery humanoid pickpocket route/);
    if (level === 60) {
      assert.match(panel.innerHTML, /Silithus hive-tunnel Mining lead/);
      assert.match(panel.innerHTML, /Mining skill 275/);
    }

    const checklistId = 'gold:rogue-pickpocket-encounters:prepare';
    const check = { dataset: { levelingChecklistTask: checklistId }, checked: true, matches: selector => selector === '[data-warrior-checklist-task]', focus() {}, closest: () => null };
    handlers.change({ target: check });
    assert.deepEqual(loadWarriorChecklistProgress(storage, 'rogue'), [checklistId]);
    assert.deepEqual(JSON.parse(values.get(ROGUE_CHECKLIST_STORAGE_KEY)), [checklistId]);
    assert.match(panel.innerHTML, new RegExp(`data-leveling-checklist-task="${checklistId}" checked`));

    levelInput.value = String(level === 15 ? 35 : 15);
    handlers.input({ target: levelInput });
    assert.match(panel.innerHTML, new RegExp(`data-gold-level="${level === 15 ? 35 : 15}"`));
    specialization.value = specializationId === 'assassination' ? 'subtlety' : 'assassination';
    handlers.change({ target: specialization });
    assert.match(panel.innerHTML, new RegExp(`data-gold-spec="${specialization.value}"`));
    assert.match(panel.innerHTML, new RegExp(wowData.rogueGoldFarming.specializationGuidance[specialization.value].title));
    assert.match(panel.innerHTML, new RegExp(`data-leveling-checklist-task="${checklistId}" checked`));
  }
});

test('real Rogue dungeon data renders level-filtered cards, sourced drops and persistent run checklists', async () => {
  const appSource = await readFile(new URL('../dist/js/app.js', import.meta.url), 'utf8');
  const pageSource = await readFile(new URL('../dist/js/wow-forever.js', import.meta.url), 'utf8');
  assert.match(appSource, /dungeonPreparation:\s*wowDungeonPrep/);
  assert.match(pageSource, /clientData:\s*catalog,\s*dungeonPreparation\s*\}\)/);
  assert.equal(guideData.dungeonIndex, wowData.warriorLeveling.dungeons);
  assert.equal(guideData.dungeonPreparation, dungeonPreparation);
  for (const specializationId of ['assassination', 'combat', 'subtlety']) for (const level of [15, 35, 60]) {
    const projection = buildRogueDungeonPreparation({ level, specializationId, faction: 'Alliance' }, guideData);
    assert.ok(projection.available.length, `${specializationId} ${level}: matching dungeon ranges are available`);
    assert.equal(projection.specializationId, specializationId);
    assert.ok(projection.preparation.advice);
    const panelData = getCompanionPanel({ classId: 'rogue', level, specializationId, tab: 'dungeons', faction: 'Alliance' }, guideData);
    assert.equal(panelData.warriorDungeons.level, level);
    assert.equal(panelData.warriorDungeons.specializationId, specializationId);
    const { handlers, panel, buttons, values } = initialize(level, specializationId);
    const dungeonTab = buttons.find(button => button.dataset.companionTab === 'dungeons');
    handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? dungeonTab : null } });
    assert.match(panel.innerHTML, /data-warrior-dungeons/);
    assert.match(panel.innerHTML, /Before You Enter/);
    assert.match(panel.innerHTML, /data-dungeon-task=/);
    assert.match(panel.innerHTML, /Rogue equipment|Relevant Rogue equipment/);
    const task = { dataset: { dungeonTask: `${projection.available[0].id}:run` }, checked: true, matches: selector => selector === '[data-dungeon-task]', focus() {}, closest: () => null };
    handlers.change({ target: task });
    assert.equal(JSON.parse(values.get(ROGUE_DUNGEON_PROGRESS_STORAGE_KEY))[`${projection.available[0].id}:run`], true);
    assert.match(panel.innerHTML, new RegExp(`data-dungeon-task="${projection.available[0].id}:run" checked`));
  }
  const combat20 = buildRogueDungeonPreparation({ level: 20, specializationId: 'combat', faction: 'Alliance' }, guideData);
  assert.ok(combat20.available.some(dungeon => dungeon.equipment.some(item => item.id === 'rogue-cruel-barb')));
  assert.ok(combat20.available.some(dungeon => dungeon.bosses.includes('Edwin VanCleef')));
  const combat35 = buildRogueDungeonPreparation({ level: 35, specializationId: 'combat', faction: 'Alliance' }, guideData);
  assert.ok(combat35.available.some(dungeon => dungeon.equipment.some(item => item.id === 'rogue-toxic-revenger')));
  const horde25 = buildRogueDungeonPreparation({ level: 25, specializationId: 'combat', faction: 'Horde' }, guideData);
  assert.ok(horde25.available.some(dungeon => dungeon.equipment.some(item => item.id === 'rogue-outlaw-sabre')));
  assert.ok(horde25.available.some(dungeon => dungeon.bosses.includes('Baron Aquanis')));
});
