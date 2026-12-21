import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { SourceTextModule, createContext } from 'node:vm';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
const artworkManifest = JSON.parse(await readFile(resolve(root, 'dist/data/games/darkest-dungeon-1-artwork.json'), 'utf8'));
const pack = JSON.parse(await readFile(resolve(root, 'dist/data/games/darkest-dungeon-1.json'), 'utf8'));
const wowPack = JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever.json'), 'utf8'));
const wowArtwork = JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever-artwork.json'), 'utf8'));
const leagueArtwork = JSON.parse(await readFile(resolve(root, 'dist/data/games/league-of-legends-artwork.json'), 'utf8'));
const darkestDungeon2Artwork = JSON.parse(await readFile(resolve(root, 'dist/data/games/darkest-dungeon-2-artwork.json'), 'utf8'));
const wowClientData = JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever-client-data.json'), 'utf8'));
const wowGuidedData = JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever-guided-builds.json'), 'utf8'));
const dungeonPrepData = JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever-dungeon-prep.json'), 'utf8'));
const portalStyles = await readFile(resolve(root, 'dist/css/portal.css'), 'utf8');
const appSource = await readFile(resolve(root, 'dist/js/app.js'), 'utf8');
const wowPageSource = await readFile(resolve(root, 'dist/js/wow-forever.js'), 'utf8');

// Execute real ES modules and loading code. Only browser event registration is excluded;
// the minimal DOM supports filter/render assertions, not browser layout or interaction claims.
async function harness(failure = null, storageMode = 'available', unavailableFiles = []) {
  const elements = new Map();
  const storedValues = new Map();
  let cards = [];
  let extraFilters = [];
  const fetchRequests = [];
  const globals = { console: { error() {} }, URL,
    location: { hash: '' },
    document: {
      querySelector: () => ({ addEventListener() {} }),
      getElementById: id => elements.get(id),
      querySelectorAll: selector => selector === '[data-encyclopedia-card]' ? cards
        : selector === '[data-encyclopedia-filter]' ? extraFilters : []
    },
    fetch: async url => {
      fetchRequests.push(String(url));
      if (unavailableFiles.some(file => String(url).endsWith(file))) return { ok: false, status: 404 };
      if (String(url).endsWith('world-of-warcraft-forever.json')) return { ok: true, json: async () => JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever.json'), 'utf8')) };
      if (String(url).endsWith('world-of-warcraft-forever-artwork.json')) return { ok: true, json: async () => JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever-artwork.json'), 'utf8')) };
      if (String(url).endsWith('league-of-legends-artwork.json')) return { ok: true, json: async () => JSON.parse(await readFile(resolve(root, 'dist/data/games/league-of-legends-artwork.json'), 'utf8')) };
      if (String(url).endsWith('darkest-dungeon-2-artwork.json')) return { ok: true, json: async () => JSON.parse(await readFile(resolve(root, 'dist/data/games/darkest-dungeon-2-artwork.json'), 'utf8')) };
      if (String(url).endsWith('world-of-warcraft-forever-client-data.json')) return { ok: true, json: async () => JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever-client-data.json'), 'utf8')) };
      if (String(url).endsWith('world-of-warcraft-forever-guided-builds.json')) return { ok: true, json: async () => JSON.parse(await readFile(resolve(root, 'dist/data/games/world-of-warcraft-forever-guided-builds.json'), 'utf8')) };
      if (String(url).endsWith('world-of-warcraft-forever-dungeon-prep.json')) return { ok: true, json: async () => structuredClone(dungeonPrepData) };
      if (String(url).endsWith('-artwork.json')) return { ok: true, json: async () => structuredClone(artworkManifest) };
      if (failure === 'network') throw new Error('Network unavailable');
      return { ok: failure !== 'http', status: 404, json: async () => {
        if (failure === 'json') throw new SyntaxError('Invalid JSON');
        return failure === 'shape' ? {} : structuredClone(pack);
      } };
    }
  };
  if (storageMode === 'available') globals.localStorage = { getItem: key => storedValues.get(key) ?? null, setItem: (key, value) => storedValues.set(key, String(value)), removeItem: key => storedValues.delete(key) };
  if (storageMode === 'inaccessible') globals.localStorage = { getItem() { throw new Error('Storage denied'); }, setItem() { throw new Error('Storage denied'); } };
  const context = createContext(globals);
  const modules = new Map();
  async function load(path, linkModule = true) {
    if (modules.has(path)) return modules.get(path);
    let source = await readFile(path, 'utf8');
    // Another import may populate the cache while this file is being read.
    if (modules.has(path)) return modules.get(path);
    if (path.endsWith('/app.js')) {
      source = source.slice(0, source.indexOf("document.querySelector('.skip-link')"));
      source += '\nexport { renderPage, readRoute, renderEncyclopediaDetail, renderEncyclopediaCollection, filterEncyclopedia, renderSearchResults, getTrinkets, teamMatchesFilters, getOwnedTrinketIds, setOwnedTrinket, clearOwnedTrinkets, renderTrinketOwnershipControl, renderTeamEquipmentReadinessContent, plannerBosses, updateExpeditionPlannerOptions, renderPlannerTeam, renderPlannerEquipmentStep, selectExpeditionTeam, sortedPlannerTeams, getExpeditionRoster, saveExpeditionRoster, renderExpeditionPlanner, renderPlannerRegionRecords, renderExpeditionPlannerResults, updateBackToTop, scrollBackToTop };';
    }
    const module = new SourceTextModule(source, { context, identifier: path,
      initializeImportMeta: meta => { meta.url = `file://${path}`; } });
    modules.set(path, module);
    if (linkModule) await module.link((specifier, parent) => load(resolve(dirname(parent.identifier), specifier), false));
    return module;
  }
  const app = await load(resolve(root, 'dist/js/app.js'));
  await app.evaluate();
  return { app: app.namespace, modules, context, storedValues, elements, fetchRequests,
    filter(kind, value, records, extras = []) {
      context.location.hash = `#game/darkest-dungeon/${kind}`;
      elements.set('encyclopedia-filter', { value });
      elements.set('encyclopedia-search', { value: '' });
      cards = records.map(record => ({ href: `http://localhost/#game/darkest-dungeon/${kind}/${record.routeId}`, dataset: { searchText: '' } }));
      extraFilters = extras.map(([field, value]) => ({ dataset: { encyclopediaFilter: field }, value }));
      app.namespace.filterEncyclopedia();
      return records.filter((_, index) => !cards[index].hidden);
    }
  };
}

const h = await harness();
const helpers = h.modules.get(resolve(root, 'dist/js/encyclopedia.js')).namespace;

test('Warrior gear retains eligible earlier items and separates requirement uncertainty at milestone levels', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const classRecord = wowPack.classes.find(record => record.id === 'warrior');
  const guideData = { classRecord, warriorEquipment: wowPack.warriorEquipment };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const allianceArms = companion.getCompanionPanel({ classId: 'warrior', specializationId: 'arms', faction: 'Alliance', level: 34, tab: 'gear' }, guideData).gearGuide.items;
  const hordeArms = companion.getCompanionPanel({ classId: 'warrior', specializationId: 'arms', faction: 'Horde', level: 34, tab: 'gear' }, guideData).gearGuide.items;
  assert.ok(allianceArms.some(item => item.id === 'defender-of-dalaran'));
  assert.ok(!hordeArms.some(item => item.id === 'defender-of-dalaran'));
  assert.ok(!allianceArms.some(item => item.id === 'kreshs-back'), 'Protection-only shields stay out of Arms recommendations');

  for (const level of [15, 25, 34, 45, 60]) {
    for (const specializationId of ['arms', 'fury', 'protection']) {
      const panel = companion.getCompanionPanel({ classId: 'warrior', specializationId, faction: 'Alliance', level, tab: 'gear' }, guideData);
      const items = panel.gearGuide.items;
      assert.ok(items.every(item => !item.faction || item.faction === 'Alliance'));
      assert.ok(items.every(item => !item.specializations || item.specializations.includes(specializationId)));
      const available = items.filter(item => Number.isFinite(item.requiredLevel) && item.requiredLevel <= level);
      const upcoming = items.filter(item => Number.isFinite(item.requiredLevel) && item.requiredLevel > level);
      assert.ok(available.length, `${specializationId} at level ${level} should retain earlier eligible equipment`);
      assert.ok(available.every(item => items.includes(item)), `${specializationId} level ${level}: eligible records remain in the guide`);

      const allHtml = companion.renderWarriorGearGuide(panel.gearGuide, level, 'all', escape);
      assert.match(allHtml, /data-gear-group="available"><h5>Available now/);
      assert.match(allHtml, /Available now · Available at Level/);
      if (upcoming.length) assert.match(allHtml, /data-gear-group="upcoming"><h5>Upcoming upgrades/);
      if (items.some(item => !Number.isFinite(item.requiredLevel))) assert.match(allHtml, /Item requirements unverified/);
      assert.doesNotMatch(allHtml, />Best</i);

      for (const category of ['weapon', 'armor', 'accessory']) {
        const filteredHtml = companion.renderWarriorGearGuide(panel.gearGuide, level, category, escape);
        assert.match(filteredHtml, new RegExp(`data-companion-gear-filter="${category}" aria-pressed="true"`));
        for (const match of filteredHtml.matchAll(/data-gear-category="([^"]+)"/g)) assert.equal(match[1], category);
        if (!items.some(item => item.category === category)) assert.match(filteredHtml, /No verified recommendations are recorded in this equipment category\./);
      }
    }
  }
});

test('quest categories and trinket rarities use their own fields', () => {
  assert.equal(h.filter('quests', 'duration', pack.quests).length, 3);
  assert.equal(h.filter('quests', 'all', pack.quests).length, 12);
  for (const rarity of new Set(pack.trinkets.map(record => record.rarity))) {
    assert.equal(h.filter('trinkets', rarity, pack.trinkets).length, pack.trinkets.filter(record => record.rarity === rarity).length);
  }
  assert.equal(helpers.matchesCollectionFilter('trinkets', { rarity: 'Rare', regionIds: ['ruins'] }, 'Rare'), true);
  assert.equal(h.filter('locations', pack.locations[0].regionId, pack.locations).length, 1);
});

test('class restrictions remain separate from recommendation associations', () => {
  const restricted = h.filter('trinkets', 'all', pack.trinkets, [['class', 'highwayman']]);
  assert.ok(!restricted.some(record => record.routeId === 'focus-ring'));
  assert.ok(restricted.some(record => record.routeId === 'gunslingers-buckle'));
  assert.deepEqual(pack.trinkets.find(record => record.routeId === 'focus-ring').heroRouteIds, ['highwayman']);
  assert.ok(h.app.getTrinkets().some(record => record.routeId === 'focus-ring'));
  assert.equal(pack.trinkets.filter(record => record.classRestrictionHeroRouteIds?.length).length, 5);
});

test('collection and both global searches include relationships and every interaction', () => {
  const cases = [
    ['locations', 'ruins', 'Bone Soldier'], ['locations', 'ruins', 'Necromancer'],
    ['locations', 'ruins', 'Alchemy Table'], ['curios', 'alchemy-table', 'Possible Blight'],
    ['curios', 'alchemy-table', 'Medicinal Herbs'], ['items', 'medicinal-herbs', 'Alchemy Table']
  ];
  const search = h.modules.get(resolve(root, 'dist/js/command-center.js')).namespace;
  const index = search.createSearchIndex(pack.bosses, pack);
  for (const [kind, routeId, query] of cases) {
    const record = pack[kind].find(entry => entry.routeId === routeId);
    assert.ok(helpers.encyclopediaSearchText(kind, record, pack).includes(query.toLowerCase()));
    const html = h.app.renderEncyclopediaCollection(kind);
    const cardText = [...html.matchAll(/data-search-text="([^"]+)"[^>]+href="([^"]+)"/g)]
      .find(match => match[2].endsWith('/' + routeId))?.[1];
    assert.ok(cardText?.includes(query.toLowerCase()), `${kind}/${routeId}: ${query}`);
    const href = `#game/darkest-dungeon/${kind}/${routeId}`;
    assert.ok(h.app.renderSearchResults(query).markup.includes(href));
    assert.ok(search.searchEntries(index, query).some(entry => entry.href === href));
  }
});

test('location details use one main artwork and refreshed collections retain visible record data', () => {
  const ruins = pack.locations.find(record => record.routeId === 'ruins');
  const locationHtml = h.app.renderEncyclopediaDetail('locations', ruins);
  assert.equal((locationHtml.match(/entry-art-locations/g) || []).length, 1, 'location detail should render one location artwork frame');
  assert.ok(locationHtml.includes('entry-art-locations entry-art-banner'));
  assert.ok(locationHtml.includes('Ruins'));

  const itemHtml = h.app.renderEncyclopediaCollection('items');
  const curioHtml = h.app.renderEncyclopediaCollection('curios');
  const trinketHtml = h.app.renderEncyclopediaCollection('trinkets');
  assert.ok(itemHtml.includes('encyclopedia-grid-items'));
  assert.ok(curioHtml.includes('curio-card-outcomes'));
  assert.ok(curioHtml.includes('Possible Blight'));
  assert.ok(trinketHtml.includes('encyclopedia-grid-trinkets'));
  assert.ok(trinketHtml.includes('Very rare'));
  assert.ok(trinketHtml.includes('+10 ACC'));
});

test('location guides organize linked expedition records and preserve recorded item and team links', () => {
  const ruins = pack.locations.find(record => record.routeId === 'ruins');
  const html = h.app.renderEncyclopediaDetail('locations', ruins);
  for (const heading of ['Region overview', 'Before You Enter', 'Enemies', 'Boss encounters', 'Curios', 'Team guides']) {
    assert.ok(html.replaceAll('&amp;', '&').includes(heading), `Ruins guide should include ${heading}`);
  }
  for (const [kind, routeId] of [['enemies', 'bone-soldier'], ['bosses', 'necromancer'], ['curios', 'alchemy-table'], ['items', 'medicinal-herbs']]) {
    assert.ok(html.includes(`#game/darkest-dungeon/${kind}/${routeId}`), `Ruins guide should link ${kind}/${routeId}`);
  }
  const associatedTeams = pack.bosses.find(boss => boss.routeId === 'necromancer').counterTeams;
  for (const team of associatedTeams) assert.ok(html.includes(`#game/darkest-dungeon/teams/${team.id}`));
  assert.ok(!html.includes('No boss-specific teams are recorded'), 'a region with supported boss teams should show those teams');
  assert.ok(html.includes('location-boss-card') && html.includes('location-curio-card'));
  assert.ok(html.includes('location-boss-fallback') && html.includes('location-curio-fallback'));

  const courtyard = pack.locations.find(record => record.routeId === 'courtyard');
  const courtyardHtml = h.app.renderEncyclopediaDetail('locations', courtyard);
  assert.ok(courtyardHtml.includes('DLC: The Crimson Court'));
  assert.ok(courtyardHtml.includes('general-purpose Courtyard team guide yet'));
});

test('trinket index groups rarity metadata without repeated verification labels or source lists', () => {
  const html = h.app.renderEncyclopediaCollection('trinkets');
  const rarities = [...new Set(pack.trinkets.map(record => record.rarity))];
  for (const rarity of rarities) {
    assert.ok(html.includes(`data-trinket-rarity="${rarity}"`), `missing rarity group ${rarity}`);
  }
  assert.ok(!html.includes('Sources: Trinkets (Darkest Dungeon)'));
  assert.ok(!html.includes('Reference-checked'));
  assert.ok(pack.trinkets.every(record => record.verification?.sourceIds?.length), 'source metadata remains in records');
  assert.ok(html.includes('DLC: The Crimson Court'));
});

test('team build alternatives resolve to compatible canonical trinkets and ownership stays local', () => {
  const trinketRoutes = new Set(pack.trinkets.map(item => item.routeId));
  const teams = pack.bosses.flatMap(boss => boss.counterTeams || []);
  for (const team of teams) for (const member of team.members) {
    assert.ok(member.budgetPriorities?.length, `${team.id}/${member.heroRouteId} needs an equipment fallback`);
    for (const id of member.alternativeTrinketIds || []) {
      assert.ok(trinketRoutes.has(id), `${team.id}: unknown alternative ${id}`);
      const trinket = pack.trinkets.find(item => item.routeId === id);
      assert.ok(!trinket.classRestrictionHeroRouteIds?.length || trinket.classRestrictionHeroRouteIds.includes(member.heroRouteId));
      assert.ok(!member.trinketIds.includes(id), 'alternative should not duplicate recommended equipment');
    }
  }
  const page = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/teams/darkest-dungeon-1:boss-team:swine-prince-mark-removal'));
  assert.ok(page.includes('Alternative options'));
  assert.ok(page.includes('Budget fallback'));
  assert.ok(page.includes('Equipment Readiness'));
  assert.ok(page.includes('Missing equipment does not make this team unusable'));
  assert.match(page, /aria-label="Mark Damage Stone as owned"(?! checked)/);
  h.app.setOwnedTrinket('darkest-dungeon-1:trinket:damage-stone', true);
  assert.ok(h.app.getOwnedTrinketIds().includes('darkest-dungeon-1:trinket:damage-stone'));
  assert.ok(h.storedValues.has('bm-gaming-wiki-owned-trinkets'));
  assert.deepEqual(JSON.parse(h.storedValues.get('bm-gaming-wiki-owned-trinkets')), ['darkest-dungeon-1:trinket:damage-stone']);
  const ownedPage = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/teams/darkest-dungeon-1:boss-team:swine-prince-mark-removal'));
  assert.match(ownedPage, /aria-label="Mark Damage Stone as owned" checked/);
  assert.match(ownedPage, /data-team-equipment-readiness[^]*?Damage Stone/);
  const bossPage = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/bosses/swine-prince'));
  assert.match(bossPage, /Equipment checklist: \d+\/\d+ recommended trinkets marked owned/);
  h.app.setOwnedTrinket('darkest-dungeon-1:trinket:damage-stone', false);
  assert.ok(!h.app.getOwnedTrinketIds().includes('darkest-dungeon-1:trinket:damage-stone'));
});

test('trinket collection and detail pages expose ownership controls keyed by canonical IDs', () => {
  const first = pack.trinkets[0];
  const collection = h.app.renderEncyclopediaCollection('trinkets');
  assert.ok(collection.includes(`data-owned-trinket="${first.id}"`));
  assert.ok(collection.includes('data-clear-owned-trinkets'));
  const detail = h.app.renderEncyclopediaDetail('trinkets', first);
  assert.ok(detail.includes(`data-owned-trinket="${first.id}"`));
  assert.ok(detail.includes('Ownership is stored only in this browser'));
});

test('ownership loads, toggles, clears, migrates route IDs, and drops stale IDs', async () => {
  const local = await harness();
  const id = pack.trinkets[0].id;
  local.storedValues.set('bm-gaming-wiki-owned-trinkets', JSON.stringify(['focus-ring', 'stale-trinket-id']));
  assert.deepEqual(Array.from(local.app.getOwnedTrinketIds()), [id]);
  assert.deepEqual(JSON.parse(local.storedValues.get('bm-gaming-wiki-owned-trinkets')), [id]);
  assert.deepEqual(Array.from(local.app.setOwnedTrinket(id, true).ids), [id]);
  assert.deepEqual(Array.from(local.app.setOwnedTrinket(id, false).ids), []);
  local.app.setOwnedTrinket(id, true);
  const cleared = local.app.clearOwnedTrinkets();
  assert.deepEqual({ ...cleared, ids: Array.from(cleared.ids) }, { ids: [], persisted: true });
  assert.deepEqual(Array.from(local.app.getOwnedTrinketIds()), []);
  assert.deepEqual(Array.from(local.app.setOwnedTrinket('not-a-trinket', true).ids), []);
});

test('ownership remains usable when browser storage is missing or inaccessible', async () => {
  for (const mode of ['missing', 'inaccessible']) {
    const local = await harness(null, mode);
    const id = pack.trinkets[0].id;
    assert.doesNotThrow(() => local.app.getOwnedTrinketIds());
    assert.equal(local.app.setOwnedTrinket(id, true).persisted, false);
    assert.deepEqual(Array.from(local.app.getOwnedTrinketIds()), [id]);
    assert.equal(local.app.clearOwnedTrinkets().persisted, false);
    assert.deepEqual(Array.from(local.app.getOwnedTrinketIds()), []);
  }
});

test('team readiness links only recorded alternatives and does not invent fallback trinkets', () => {
  const teams = pack.bosses.flatMap(boss => (boss.counterTeams || []).map(team => ({ ...team, boss })));
  for (const team of teams) for (const member of team.members) {
    const html = h.app.renderTeamEquipmentReadinessContent(team);
    const alternatives = member.alternativeTrinketIds || [];
    for (const routeId of alternatives) {
      const record = pack.trinkets.find(item => item.routeId === routeId);
      assert.ok(record, `${team.id}: alternative must resolve from canonical data`);
      assert.ok(html.includes(`#game/darkest-dungeon/trinkets/${routeId}`), `${team.id}: recorded alternative should be linked by the build`);
    }
    assert.ok(html.includes('Missing equipment does not make this team unusable'));
    assert.ok(html.includes('rate team power'));
    assert.ok(member.budgetPriorities, `${team.id}/${member.heroRouteId}: attribute fallback remains explicit`);
  }
});

test('expedition planner route and region boss choices use only recorded location associations', () => {
  const route = h.app.readRoute('#game/darkest-dungeon/expedition-planner');
  assert.equal(route.view, 'expedition-planner');
  const page = h.app.renderPage(route);
  assert.ok(page.includes('Expedition Planner'));
  assert.ok(page.includes('id="planner-region"'));
  assert.ok(page.includes('id="planner-boss"'));
  assert.ok(page.includes('data-reset-expedition-roster'));
  for (const [id, label] of [['planner-step-expedition', 'Choose Expedition'], ['planner-step-party', 'Choose Party'], ['planner-step-equipment', 'Check Equipment'], ['planner-step-battle', 'Battle Plan']]) {
    assert.ok(page.includes(`id="${id}"`), `planner should include ${id}`);
    assert.ok(page.includes(`data-planner-step="${id}"`), `step navigation should include ${label}`);
    assert.ok(page.includes(`<span>${String(['planner-step-expedition', 'planner-step-party', 'planner-step-equipment', 'planner-step-battle'].indexOf(id) + 1).padStart(2, '0')}</span> ${label}`));
  }
  const ruins = pack.locations.find(location => location.routeId === 'ruins');
  const warrens = pack.locations.find(location => location.routeId === 'warrens');
  const necromancer = pack.bosses.find(boss => boss.routeId === 'necromancer');
  const ruinsBosses = h.app.plannerBosses(ruins);
  assert.ok(ruinsBosses.some(boss => boss.routeId === 'necromancer'));
  assert.ok(!ruinsBosses.some(boss => boss.routeId === 'swine-prince'));
  assert.ok(h.app.plannerBosses(warrens).some(boss => boss.routeId === 'swine-prince'));
  const locationMarkup = h.app.renderPlannerRegionRecords(ruins);
  assert.ok(locationMarkup.includes('#game/darkest-dungeon/bosses/necromancer'));
  assert.ok(locationMarkup.includes('#game/darkest-dungeon/enemies/'));
  assert.ok(locationMarkup.includes('#game/darkest-dungeon/curios/'));
  assert.ok(locationMarkup.includes('Known provision interactions'));
  const games = h.modules.get(resolve(root, 'dist/js/games.js')).namespace.games;
  assert.ok(games['darkest-dungeon'].categories.some(category => category.id === 'expedition-planner' && category.view === 'expedition-planner'));
  const regionSelect = { value: ruins.regionId };
  const bossSelect = { value: '', disabled: true, innerHTML: '' };
  const difficultySelect = { value: '', disabled: true, innerHTML: '' };
  h.elements.set('planner-region', regionSelect);
  h.elements.set('planner-boss', bossSelect);
  h.elements.set('planner-difficulty', difficultySelect);
  h.app.updateExpeditionPlannerOptions();
  assert.equal(bossSelect.disabled, false);
  assert.ok(bossSelect.innerHTML.includes(necromancer.id));
  assert.ok(!bossSelect.innerHTML.includes('swine-prince'));
  bossSelect.value = necromancer.id;
  h.app.updateExpeditionPlannerOptions();
  assert.equal(difficultySelect.disabled, false);
  assert.ok(difficultySelect.innerHTML.includes('Apprentice'));
  bossSelect.value = pack.bosses.find(boss => boss.routeId === 'swine-prince').id;
  h.app.updateExpeditionPlannerOptions();
  assert.equal(bossSelect.value, '', 'changing region should clear a now-unsupported boss');
});

test('Darkest Dungeon overview links all encyclopedia sections and derives a featured boss with its team guides', () => {
  const page = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon'));
  assert.ok(page.includes('Enter the <em>Darkest Dungeon</em>'));
  assert.ok(page.includes('Prepare an Expedition'));
  assert.ok(page.includes('Explore Boss Guides'));
  assert.ok(page.includes('overview-cinematic-art'));
  const games = h.modules.get(resolve(root, 'dist/js/games.js')).namespace.games;
  for (const id of ['heroes', 'bosses', 'enemies', 'trinkets', 'items', 'curios', 'teams', 'locations']) {
    const category = games['darkest-dungeon'].categories.find(entry => entry.id === id);
    const href = `#game/darkest-dungeon/${category.view}`;
    assert.ok(page.includes(`href="${href}"`), `overview should link to ${category.label}`);
    assert.equal(h.app.readRoute(href).view, category.view, `${category.label} link should resolve`);
  }
  assert.equal(h.app.readRoute('#game/darkest-dungeon/expedition-planner').view, 'expedition-planner');
  const featured = [...pack.bosses].filter(boss => boss.guideStatus === 'available' && boss.counterTeams?.length)
    .sort((left, right) => right.counterTeams.length - left.counterTeams.length)[0];
  assert.ok(page.includes(`A plan for the ${featured.name}`));
  assert.ok(page.includes(`#game/darkest-dungeon/bosses/${featured.routeId}`));
  for (const team of featured.counterTeams.slice(0, 3)) {
    const href = `#game/darkest-dungeon/teams/${team.id}`;
    assert.ok(page.includes(`href="${href}"`), `featured team ${team.id} should link to its guide`);
    assert.equal(h.app.readRoute(href).view, 'team-detail');
  }
  assert.ok(page.includes('#game/darkest-dungeon/quests'));
});

test('expedition planner roster distinguishes unknown, available and missing heroes without hiding teams', async () => {
  const local = await harness();
  const swine = pack.bosses.find(boss => boss.routeId === 'swine-prince');
  const team = { ...swine.counterTeams[0], boss: swine };
  assert.equal(local.app.getExpeditionRoster(), null);
  const unknownMarkup = local.app.renderPlannerTeam(team, local.app.getExpeditionRoster());
  assert.ok(unknownMarkup.includes('Roster availability unknown'));
  assert.ok(unknownMarkup.includes(`#game/darkest-dungeon/teams/${team.id}`));
  const partialRoster = { initialized: true, heroIds: ['arbalest', 'hellion'] };
  assert.equal(local.app.saveExpeditionRoster(partialRoster), true);
  assert.ok(local.storedValues.has('bm-gaming-wiki-available-heroes'));
  const partialMarkup = local.app.renderPlannerTeam(team, local.app.getExpeditionRoster());
  assert.ok(partialMarkup.includes('Missing 2 marked heroes'));
  assert.ok(partialMarkup.includes('Occultist'));
  assert.ok(partialMarkup.includes('Houndmaster'));
  assert.ok(partialMarkup.includes(`#game/darkest-dungeon/teams/${team.id}`), 'partial roster must not hide a useful team guide');
  local.app.saveExpeditionRoster({ initialized: true, heroIds: [] });
  assert.notEqual(local.app.getExpeditionRoster(), null, 'an explicitly empty roster is different from unknown');
  assert.ok(local.app.renderPlannerTeam(team, local.app.getExpeditionRoster()).includes('Missing 4 marked heroes'));
  const complete = { initialized: true, heroIds: team.members.map(member => member.heroRouteId) };
  local.app.saveExpeditionRoster(complete);
  assert.ok(local.app.renderPlannerTeam(team, local.app.getExpeditionRoster()).includes('All required heroes marked available'));
  local.app.saveExpeditionRoster({ initialized: true, heroIds: ['stale-hero-id'] });
  assert.deepEqual(Array.from(local.app.getExpeditionRoster().heroIds), []);
});

test('selecting a team preserves expedition selections and opens per-hero equipment with duplicate-copy warnings', async () => {
  const local = await harness();
  const boss = pack.bosses.find(entry => entry.routeId === 'necromancer');
  const team = boss.counterTeams[0];
  const region = pack.locations.find(entry => entry.routeId === 'ruins');
  const selectors = {
    'planner-region': { value: region.regionId },
    'planner-boss': { value: boss.id },
    'planner-difficulty': { value: 'Apprentice' },
    'planner-equipment-content': { innerHTML: '' },
    'planner-battle-content': { innerHTML: '' }
  };
  for (const [id, element] of Object.entries(selectors)) local.elements.set(id, element);
  const repeated = team.members[0].trinketIds.find(id => team.members.filter(member => member.trinketIds.includes(id)).length > 1);
  const repeatedRecord = pack.trinkets.find(item => item.routeId === repeated);
  local.app.setOwnedTrinket(repeatedRecord.id, true);
  assert.equal(local.app.selectExpeditionTeam(team.id), true);
  assert.equal(selectors['planner-region'].value, region.regionId);
  assert.equal(selectors['planner-boss'].value, boss.id);
  assert.equal(selectors['planner-difficulty'].value, 'Apprentice');
  const equipment = selectors['planner-equipment-content'].innerHTML;
  assert.ok(equipment.includes('Damage Stone</a> is recommended for 4 heroes'));
  assert.ok(equipment.includes('yes/no checklist, not an inventory count'));
  assert.match(equipment, new RegExp(`data-owned-trinket="${repeatedRecord.id}"[^>]* checked`));
  assert.ok(equipment.includes('Recorded alternatives'));
  assert.ok(selectors['planner-battle-content'].innerHTML.includes('Necromancer quick reminder'));
  assert.equal(local.app.selectExpeditionTeam('unrelated-team-id'), false);
});

test('expedition planner filters related teams by supported boss and provides fallback artwork', async () => {
  const local = await harness();
  const region = pack.locations.find(location => location.routeId === 'ruins');
  const necromancer = pack.bosses.find(boss => boss.routeId === 'necromancer');
  local.elements.set('planner-region', { value: region.regionId });
  local.elements.set('planner-boss', { value: necromancer.id });
  local.elements.set('planner-difficulty', { value: 'Apprentice' });
  const result = local.app.renderExpeditionPlannerResults();
  assert.ok(result.includes('Necromancer quick reminder'));
  assert.ok(result.includes('Apprentice'));
  assert.ok(result.includes(necromancer.counterTeams[0].name));
  const swineTeamId = pack.bosses.find(boss => boss.routeId === 'swine-prince').counterTeams[0].id;
  assert.ok(!result.includes(swineTeamId), 'a boss outside this selected association must not appear as a team recommendation');
  assert.ok(result.includes('Select a team in Party'));
  assert.ok(result.includes('No local image') || result.includes('data-art-kind="locations"'), 'region art must retain its local image or designed fallback');
  local.elements.set('planner-boss', { value: '' });
  const regionTeams = local.app.renderExpeditionPlannerResults();
  assert.ok(regionTeams.includes(necromancer.counterTeams[0].id));
  assert.ok(!regionTeams.includes(swineTeamId), 'region-only recommendations must follow that region’s recorded boss associations');
  const swineWarning = local.app.renderPage(local.app.readRoute('#game/darkest-dungeon/expedition-planner'));
  assert.ok(swineWarning.includes('Choose a region'));
  const swine = pack.bosses.find(boss => boss.routeId === 'swine-prince');
  local.elements.set('planner-region', { value: pack.locations.find(location => location.routeId === 'warrens').regionId });
  local.elements.set('planner-boss', { value: swine.id });
  local.elements.set('planner-difficulty', { value: 'Champion' });
  const swineResult = local.app.renderExpeditionPlannerResults();
  assert.ok(swineResult.includes('Do not damage Wilbur before defeating the Swine Prince.'));
  assert.ok(swineResult.includes('Wilbur'));
  const swineTeam = { ...swine.counterTeams[0], boss: swine };
  const reminder = local.app.renderPlannerTeam(swineTeam, null);
  assert.ok(reminder.includes('Select this team'));
  assert.ok(reminder.includes('Full team guide'));
});

test('expedition roster storage handles blocked localStorage in the current session', async () => {
  for (const mode of ['missing', 'inaccessible']) {
    const local = await harness(null, mode);
    assert.equal(local.app.getExpeditionRoster(), null);
    assert.equal(local.app.saveExpeditionRoster({ initialized: true, heroIds: ['hellion'] }), false);
    assert.deepEqual(Array.from(local.app.getExpeditionRoster().heroIds), ['hellion']);
    assert.equal(local.app.saveExpeditionRoster(null), false);
    assert.equal(local.app.getExpeditionRoster(), null);
  }
});

test('team composition index presents each boss guide once and keeps it searchable', () => {
  const html = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/teams'));
  const ids = [...html.matchAll(/data-team-id="([^"]+)"/g)].map(match => match[1]);
  const bossTeamIds = pack.bosses.flatMap(boss => boss.counterTeams || []).map(team => team.id);
  assert.equal(new Set(ids).size, ids.length, 'team index should not repeat composition previews');
  for (const id of bossTeamIds) {
    assert.equal(ids.filter(entryId => entryId === id).length, 1, `${id} should have one index card`);
    const team = pack.bosses.flatMap(boss => (boss.counterTeams || []).map(entry => ({ ...entry, boss }))).find(entry => entry.id === id);
    const card = html.match(new RegExp(`<article[^>]*data-team-id="${id}"[^>]*>([\\s\\S]*?)<\\/article>`))?.[1];
    const cardElement = html.match(new RegExp(`<article[^>]*data-team-id="${id}"[^>]*>`))?.[0];
    assert.ok(cardElement?.includes('data-search-text='), `${id} should participate in team search`);
    assert.ok(card?.includes(team.name));
    assert.ok(card?.includes(team.boss.name) && card.includes(team.boss.regionLabel));
    assert.ok(card?.includes(team.difficultyRecommendations));
    assert.equal([...card.matchAll(/counter-preview-rank">Rank (\d+)/g)].map(match => Number(match[1])).join(','), '4,3,2,1');
    assert.ok(html.includes(`#game/darkest-dungeon/teams/${id}`), `${id} should link to its full guide`);
  }
  assert.ok(html.includes('View full team guide'));
  assert.ok(html.includes('portrait unavailable'), 'unavailable local art should retain the team portrait fallback');
  const groupPositions = ['unassessed', 'darkest-dungeon-1:region:ruins', 'darkest-dungeon-1:region:warrens', 'darkest-dungeon-1:region:weald', 'darkest-dungeon-1:region:cove']
    .map(region => html.indexOf(`data-team-region-group="${region}"`));
  assert.ok(groupPositions.every((position, index) => position >= 0 && (index === 0 || groupPositions[index - 1] < position)), 'supported groups should follow the requested order');
  assert.ok(!html.includes('data-team-region-group="darkest-dungeon-1:region:courtyard"'));
  assert.ok(!html.includes('data-team-region-group="darkest-dungeon-1:region:farmstead"'));
});

test('team filters combine region, boss and category without assigning general teams to regions', () => {
  const necromancer = { teamRegion: 'ruins', teamBoss: 'darkest-dungeon-1:boss:necromancer', teamCategory: 'beginner' };
  const general = { teamRegion: 'unassessed', teamBoss: 'unassessed', teamCategory: 'unassessed' };
  const matches = h.app.teamMatchesFilters;
  assert.equal(matches(necromancer, { region: 'ruins' }), true);
  assert.equal(matches(necromancer, { boss: necromancer.teamBoss }), true);
  assert.equal(matches(necromancer, { category: 'beginner' }), true);
  assert.equal(matches(necromancer, { region: 'ruins', boss: necromancer.teamBoss, category: 'beginner' }), true);
  assert.equal(matches(necromancer, { region: 'warrens', boss: necromancer.teamBoss, category: 'beginner' }), false);
  assert.equal(matches(necromancer, { region: 'ruins', boss: 'swine-prince', category: 'beginner' }), false);
  assert.equal(matches(necromancer, { region: 'ruins', boss: necromancer.teamBoss, category: 'balanced' }), false);
  assert.equal(matches(general, { region: 'unassessed' }), true);
  assert.equal(matches(general, { region: 'ruins' }), false);
});

test('verification presentation follows metadata without claiming patch testing', () => {
  const original = pack.trinkets[0];
  for (const [status, label] of [['reference-checked', 'Reference-checked'], ['unverified', 'Unverified'], ['missing', 'Information missing'], ['not-recorded', 'Information not recorded']]) {
    const record = { ...original, verification: { status, sourceIds: [] } };
    const html = h.app.renderEncyclopediaDetail('trinkets', record);
    assert.ok(html.includes(label));
    assert.ok(html.includes('Partial information'));
    assert.ok(html.includes('Not tested against an installed game patch'));
    if (status !== 'reference-checked') assert.ok(!html.includes('Reference-checked'));
  }
  assert.equal(helpers.verificationLabel('quests', {}), 'Verification not recorded');
});

test('all encyclopedia routes and generated internal links resolve', () => {
  const routes = ['#home', '#game/darkest-dungeon', '#game/darkest-dungeon/heroes', '#game/darkest-dungeon/teams', '#hero/highwayman/overview'];
  for (const kind of ['bosses', 'enemies', 'trinkets', 'items', 'curios', 'locations', 'quests']) {
    routes.push(`#game/darkest-dungeon/${kind}`, ...pack[kind].map(record => `#game/darkest-dungeon/${kind}/${record.routeId}`));
  }
  for (const hash of routes) {
    const html = h.app.renderPage(h.app.readRoute(hash));
    assert.ok(!html.includes('Page not found'), hash);
    for (const [, href] of html.matchAll(/href="(#[^"]+)"/g)) assert.notEqual(h.app.readRoute(href).view, 'missing', href);
  }
});

test('homepage features direct game routes and records its local game artwork', async () => {
  const homeRoute = h.app.readRoute('#home');
  const home = h.app.renderPage(homeRoute);
  assert.equal(homeRoute.view, 'home');
  assert.equal(h.app.readRoute('#home/games').view, 'home', 'the older games anchor remains a homepage route');
  assert.equal(h.app.readRoute('#home/games').library, true);
  assert.ok(home.includes('id="featured-games-title"'), 'the legacy games anchor now targets the featured games heading');
  assert.ok(home.includes('BM Gaming Wiki') && home.includes('Your adventure. Your guide.'));
  assert.ok(home.includes('Practical guides, builds, leveling routes and dungeon strategies for the games you love.'));
  assert.doesNotMatch(home, /bm-gaming-controller|home-welcome-art/, 'the welcome banner has no generic controller illustration');
  const welcomeStyles = await readFile(resolve(root, 'dist/css/portal.css'), 'utf8');
  assert.match(welcomeStyles, /\.home-welcome\s*\{[^}]*max-height:260px[^}]*background:[^}]*radial-gradient/);
  assert.doesNotMatch(welcomeStyles, /home-welcome-art|bm-gaming-controller/);
  assert.match(welcomeStyles, /@media\s*\(max-width:\s*680px\)[\s\S]*?\.home-welcome\s*\{[^}]*max-height:none/);

  const cardLinks = [...home.matchAll(/<a class="home-game-card" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(cardLinks, ['#game/darkest-dungeon', '#game/world-of-warcraft', '#game/league-of-legends', '#game/darkest-dungeon-2']);
  assert.equal((home.match(/class="home-game-card/g) || []).length, 4, 'all four games share one carousel row');
  assert.equal((home.match(/class="home-game-card is-coming"/g) || []).length, 0, 'the upcoming DDII card is a real link');
  assert.ok(home.includes('Darkest Dungeon I') && home.includes('Heroes, bosses, team compositions and expedition planning.'));
  assert.ok(home.includes('World of Warcraft: Forever') && home.includes('Classes, talents, leveling routes and dungeon preparation.'));
  assert.ok(home.includes('Explore Guides'));
  assert.equal(h.app.readRoute(cardLinks[0]).view, 'game');
  assert.equal(h.app.readRoute(cardLinks[1]).view, 'wow-home');
  assert.equal(h.app.readRoute(cardLinks[2]).view, 'preview');
  assert.equal(h.app.readRoute(cardLinks[3]).view, 'preview');

  const dd2Card = home.match(/<a class="home-game-card" href="#game\/darkest-dungeon-2"[\s\S]*?<\/a>/)?.[0] || '';
  assert.ok(dd2Card.includes('Darkest Dungeon II'));
  assert.ok(dd2Card.includes('Coming Soon'));
  assert.ok(dd2Card.includes('Heroes, journeys and strategies. Guides coming later.'));
  const dd2Art = darkestDungeon2Artwork.records.find(record => record.id === 'darkest-dungeon-2:homepage:featured');
  assert.ok(dd2Art, 'the DDII homepage artwork has a dedicated manifest record');
  assert.ok(dd2Card.includes(dd2Art.src));
  assert.ok(await readFile(resolve(root, 'dist', dd2Art.src)), 'the user-provided artwork exists locally');
  assert.equal(dd2Art.sourceFileName, 'darkest-dungeon-2.png');
  assert.match(dd2Art.provenance, /user-provided/i);
  assert.match(dd2Art.usageStatus, /redistribution rights unverified/i);
  assert.match(dd2Card, /aria-label="Darkest Dungeon II, coming soon"/);
  assert.ok(!home.includes('home-coming-grid'), 'coming-soon games are integrated into the game row');
  assert.equal(h.app.readRoute('#game/darkest-dungeon-2').view, 'preview');
  assert.match(home, /id="home-game-strip"[^>]*role="region"[^>]*tabindex="0"/);
  assert.match(home, /data-home-games-scroll="-1"/);
  assert.match(home, /data-home-games-scroll="1"/);
  assert.doesNotMatch(home, /data-preview-game|game-showcase|portal-hero-vista|portal-selectors|data-explore-games/);

  const shell = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  const mainNavigation = shell.match(/<nav\b[^>]*class="site-nav"[\s\S]*?<\/nav>/)?.[0] || '';
  assert.equal((mainNavigation.match(/<a\b/g) || []).length, 6, 'dropdown lists four games plus Guides and GitHub');
  assert.match(mainNavigation, /<details id="universes-menu" class="universes-menu">[\s\S]*?<summary[^>]*data-site-page="universes"[^>]*>Universes/);
  for (const [target, name] of [['darkest-dungeon', 'Darkest Dungeon I'], ['world-of-warcraft', 'World of Warcraft: Forever'], ['league-of-legends', 'League of Legends'], ['darkest-dungeon-2', 'Darkest Dungeon II']]) {
    assert.ok(mainNavigation.includes(`href="#game/${target}"`) && mainNavigation.includes(name), `${name} appears in the dropdown`);
    assert.notEqual(h.app.readRoute(`#game/${target}`).view, 'missing', `${name} route remains valid`);
  }
  assert.match(mainNavigation, /href="#game\/world-of-warcraft" data-site-page="guides">Guides<\/a>/);
  assert.equal(h.app.readRoute('#game/world-of-warcraft').view, 'wow-home', 'Guides opens the existing guide directory');
  assert.match(mainNavigation, /href="https:\/\/github\.com\/b-maystorov\/gaming-wiki"/);
  assert.doesNotMatch(mainNavigation, /discord/i, 'Discord is omitted because no project URL is configured');
  assert.match(shell, /id="mobile-navigation-toggle"[^>]*aria-expanded="false"[^>]*aria-controls="primary-navigation"/);
  assert.match(shell, /class="command-trigger-label">Search<\/span>/);
  const searchTrigger = shell.match(/<button id="open-command-center"[^>]*>[\s\S]*?<\/button>/)?.[0] || '';
  assert.match(searchTrigger, /aria-controls="command-center"/);
  assert.match(searchTrigger, /aria-keyshortcuts="\/"/, 'the slash shortcut stays available to assistive technology');
  assert.match(searchTrigger, /class="search-symbol"/);
  assert.match(searchTrigger, /class="command-trigger-label">Search/);
  assert.doesNotMatch(searchTrigger, /<kbd|>\/</, 'the visual slash badge is removed');
  assert.match(searchTrigger, /title="Search the wiki"/);
  const portalStyles = await readFile(resolve(root, 'dist/css/portal.css'), 'utf8');
  assert.match(portalStyles, /\.site-header\s*\{[^}]*background:#0b101b/);
  assert.match(portalStyles, /\.universes-dropdown\s*\{[^}]*position:absolute/);
  assert.match(portalStyles, /@media\(max-width:760px\)[\s\S]*?\.site-header-inner\[data-menu-open="true"\] \.site-nav\s*\{\s*display:flex/);
  assert.match(portalStyles, /\.site-header a:focus-visible, \.site-header summary:focus-visible, \.mobile-nav-toggle:focus-visible/);
  assert.match(portalStyles, /scroll-snap-type:\s*x mandatory/);
  assert.match(portalStyles, /grid-auto-flow:\s*column/);
  assert.match(portalStyles, /\.home-game-art > img\s*\{[^}]*object-fit:\s*cover/);
  assert.match(portalStyles, /\.league-coming-art img\s*\{[^}]*object-fit:\s*cover/);
  const appSource = await readFile(resolve(root, 'dist/js/app.js'), 'utf8');
  assert.match(appSource, /data-home-games-scroll/);
  assert.match(appSource, /strip\.scrollBy/);
  const searchStyles = await readFile(resolve(root, 'dist/css/command-center.css'), 'utf8');
  assert.match(searchStyles, /\.command-trigger:hover\s*\{[^}]*#54a9f5/i);
  assert.match(searchStyles, /\.command-trigger:focus-visible\s*\{[^}]*#75bcff/i);
  assert.match(searchStyles, /\.command-trigger\s*\{[^}]*min-height:\s*44px/);
  assert.match(searchStyles, /@media\s*\(max-width:\s*760px\)[\s\S]*?\.command-trigger\s*\{\s*min-width:\s*44px/);
  assert.doesNotMatch(searchStyles, /@media\s*\(max-width:\s*420px\)[\s\S]*?\.command-trigger-label\s*\{\s*display:\s*none/);
  const commandCenterSource = await readFile(resolve(root, 'dist/js/command-center.js'), 'utf8');
  assert.match(commandCenterSource, /event\.key === '\/'/, 'the existing slash key listener remains active');
  assert.match(commandCenterSource, /trigger\.addEventListener\('click', open\)/, 'the button still opens the search dialog');

  const ddArt = artworkManifest.homepageArtwork;
  const wowArt = wowArtwork.records.find(record => record.id === 'wow-forever:homepage:featured');
  const leagueArt = leagueArtwork.records.find(record => record.id === 'league-of-legends:homepage:featured');
  assert.ok(ddArt && wowArt && leagueArt, 'all three illustrated cards have structured source and use-status records');
  for (const art of [ddArt.primary, leagueArt]) {
    const relativePath = art.path || art.src;
    assert.ok(relativePath.startsWith('assets/images/home/'));
    assert.ok(home.includes(relativePath), `${relativePath} is rendered locally on the homepage`);
    assert.ok(await readFile(resolve(root, 'dist', relativePath)), `${relativePath} exists`);
    assert.ok(art.sourceUrl && art.sourceFileName && art.usageStatus, `${relativePath} records source and usage status`);
  }
  assert.equal(ddArt.primary.originalWidth / ddArt.primary.originalHeight, 16 / 9);
  assert.equal(wowArt.src, 'assets/images/wow-forever/wow-forever-banner.png');
  assert.equal(wowArt.sourceFileName, 'wow-forever-banner.png');
  assert.equal(wowArt.usageStatus, 'User-provided; redistribution rights unverified.');
  assert.deepEqual([wowArt.width, wowArt.height], [860, 484]);
  assert.equal((await readFile(resolve(root, 'dist', wowArt.src))).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const wowHome = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft'));
  assert.match(wowHome, /class="wow-home-hero-art"[^>]*><img src="assets\/images\/wow-forever\/wow-forever-banner\.png"[^>]*width="860" height="484"/);
  assert.match(portalStyles, /\.wow-home-hero-art\s*\{[^}]*display:block[^}]*z-index:0/);
  assert.match(portalStyles, /\.wow-home-hero-art img\s*\{[^}]*visibility:visible[^}]*height:100%[^}]*object-fit:contain/);
  assert.equal(leagueArt.width / leagueArt.height, 16 / 9);
  assert.equal(leagueArt.sourceFileName, 'Ahri_0.jpg');
  assert.match(leagueArt.usageStatus, /not been independently verified/i);
  assert.equal((await readFile(resolve(root, 'dist', leagueArt.src))).subarray(0, 2).toString('hex'), 'ffd8');
});

test('latest wiki updates sit below the carousel with three local, keyboard-accessible guide links', async () => {
  const home = h.app.renderPage(h.app.readRoute('#home'));
  const section = home.match(/<section class="home-updates"[\s\S]*?<\/section>/)?.[0] || '';
  assert.ok(section.includes('Latest Wiki Updates') && section.includes('Explore our newest guides and tools'));
  assert.match(home, /id="home-game-strip"[\s\S]*?<\/section>\s*<section class="home-updates"/);
  const cards = [...section.matchAll(/<a class="home-update-card" href="([^"]+)"[\s\S]*?<\/a>/g)];
  assert.deepEqual(cards.map(match => match[1]), [
    '#hero/highwayman/overview', '#game/world-of-warcraft/talent-planner', '#game/world-of-warcraft/dungeons/deadmines'
  ]);
  assert.doesNotMatch(section, /<time\b|Coming Soon|In development|tabindex="-1"|<button\b/);
  for (const [card] of cards) {
    const path = card.match(/<img[^>]*src="([^"]+)"/)?.[1];
    assert.ok(path?.startsWith('assets/'), 'each card uses a local image');
    assert.ok((await readFile(resolve(root, 'dist', path))).length > 0);
    assert.match(card, /<h3>[^<]+<\/h3>/, 'the native link has a visible, accessible title');
    assert.match(card, /loading="lazy"/);
  }
});

for (const destination of [
  { title: 'Highwayman', href: '#hero/highwayman/overview', view: 'hero', content: /The moving duelist/ },
  { title: 'Talent Planner', href: '#game/world-of-warcraft/talent-planner', view: 'wow-talents', content: /data-wow-talent-planner/ },
  { title: 'Deadmines · Before You Enter', href: '#game/world-of-warcraft/dungeons/deadmines', view: 'wow-dungeon-prep', content: /Quest records/ }
]) {
  test(`homepage update opens the implemented ${destination.title} guide`, () => {
    const home = h.app.renderPage(h.app.readRoute('#home'));
    const cards = [...home.matchAll(/<a class="home-update-card" href="([^"]+)"[\s\S]*?<\/a>/g)];
    const matchingCards = cards.filter(match => match[1] === destination.href);
    assert.equal(matchingCards.length, 1, 'the destination appears exactly once in the updates section');
    assert.ok(matchingCards[0][0].includes(`<h3>${destination.title}</h3>`));
    const route = h.app.readRoute(destination.href);
    assert.equal(route.view, destination.view);
    const page = h.app.renderPage(route);
    assert.match(page, destination.content, 'the destination renders its implemented guide or tool');
    assert.doesNotMatch(page, /Page not found|Dungeon preparation unavailable|Azeroth guide unavailable|talent records could not be loaded/);
  });
}

test('homepage updates exclude unavailable guides and omit an empty section', async () => {
  for (const [file, hiddenHref] of [
    ['world-of-warcraft-forever.json', '#game/world-of-warcraft/talent-planner'],
    ['world-of-warcraft-forever-client-data.json', '#game/world-of-warcraft/talent-planner'],
    ['world-of-warcraft-forever-dungeon-prep.json', '#game/world-of-warcraft/dungeons/deadmines']
  ]) {
    const local = await harness(null, 'available', [file]);
    const home = local.app.renderPage(local.app.readRoute('#home'));
    const links = [...home.matchAll(/<a class="home-update-card" href="([^"]+)"/g)].map(match => match[1]);
    assert.equal(links.length, 2, `${file}: other available guides remain visible`);
    assert.ok(!links.includes(hiddenHref), `${file}: no link to the unavailable guide`);
  }
  const local = await harness(null, 'available', ['world-of-warcraft-forever-client-data.json', 'world-of-warcraft-forever-dungeon-prep.json']);
  const localHeroes = local.modules.get(resolve(root, 'dist/js/heroes.js')).namespace.heroes;
  localHeroes.find(hero => hero.id === 'highwayman').contentUnavailable = true;
  const home = local.app.renderPage(local.app.readRoute('#home'));
  assert.doesNotMatch(home, /class="home-updates"/);
  assert.ok(home.includes('id="home-game-strip"'), 'the approved carousel still renders');
});

test('League of Legends and Darkest Dungeon II Coming Soon routes work', () => {
  const home = h.app.renderPage(h.app.readRoute('#home'));
  const leagueCard = home.match(/<a class="home-game-card" href="#game\/league-of-legends"[\s\S]*?<\/a>/)?.[0] || '';
  assert.ok(leagueCard.includes('League of Legends') && leagueCard.includes('Coming Soon'));
  assert.ok(leagueCard.includes('assets/images/home/league-of-legends-ahri.jpg'));
  assert.ok(leagueCard.includes('data-home-art-image'));

  const route = h.app.readRoute('#game/league-of-legends');
  assert.equal(route.view, 'preview');
  assert.equal(route.preview.id, 'league-of-legends');
  const page = h.app.renderPage(route);
  assert.ok(page.includes('id="page-title"') && page.includes('League of Legends'));
  assert.ok(page.includes('League of Legends guides are coming later.'));
  assert.match(page, /href="#home"[^>]*>← Back to Home<\/a>/);
  assert.ok(page.includes('assets/images/home/league-of-legends-ahri.jpg'));
  assert.doesNotMatch(page, /tier list|champion guide/i, 'the Coming Soon page adds no League guide content');

  const dd2Card = home.match(/<a class="home-game-card" href="#game\/darkest-dungeon-2"[\s\S]*?<\/a>/)?.[0] || '';
  assert.ok(dd2Card.includes('assets/images/home/darkest-dungeon-2.png'));
  assert.equal(h.app.readRoute('#game/darkest-dungeon-2').preview.id, 'darkest-dungeon-2');
  const dd2Page = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon-2'));
  assert.ok(dd2Page.includes('assets/images/home/darkest-dungeon-2.png'));
  assert.ok(dd2Page.includes('id="page-title"') && dd2Page.includes('Darkest Dungeon II'));
  assert.ok(dd2Page.includes('Coming Soon'));
  assert.ok(dd2Page.includes('A future guide collection for heroes, skills, journeys, combat and strategies.'));
  assert.match(dd2Page, /href="#home"[^>]*>← Back to Home<\/a>/);
  assert.doesNotMatch(dd2Page, /hero guide|build guide|skill guide/i, 'the preview does not add gameplay guides');
});

test('global navigation dropdown and mobile menu support dismissal and focus return', async () => {
  const navigationModule = h.modules.get(resolve(root, 'dist/js/site-navigation.js')).namespace;
  const makeElement = () => ({
    dataset: {}, attributes: {}, listeners: {}, open: false, focused: false,
    addEventListener(type, callback) { this.listeners[type] = callback; },
    setAttribute(name, value) { this.attributes[name] = value; },
    focus() { this.focused = true; },
    contains(target) { return target === this || (this.children || []).includes(target); }
  });
  const header = makeElement();
  const navigation = makeElement();
  const menuToggle = makeElement();
  const dropdown = makeElement();
  const summary = makeElement();
  const dropdownLink = makeElement();
  const navLink = makeElement();
  navLink.closest = selector => selector === 'a' ? navLink : null;
  dropdown.children = [summary, dropdownLink];
  navigation.children = [dropdown, navLink];
  dropdown.querySelector = selector => selector === 'summary' ? summary : null;
  const documentListeners = {};
  const documentObject = {
    getElementById(id) { return ({ 'site-header-inner': header, 'primary-navigation': navigation, 'mobile-navigation-toggle': menuToggle, 'universes-menu': dropdown })[id]; },
    addEventListener(type, callback) { documentListeners[type] = callback; }
  };

  assert.equal(navigationModule.initializeSiteNavigation(documentObject), true);
  dropdown.open = true;
  dropdown.listeners.toggle();
  assert.equal(summary.attributes['aria-expanded'], 'true', 'native disclosure state is reflected to assistive tech');
  documentListeners.keydown({ key: 'Escape' });
  assert.equal(dropdown.open, false, 'Escape closes the dropdown');
  assert.equal(summary.focused, true, 'Escape returns focus to the dropdown trigger');

  dropdown.open = true;
  documentListeners.click({ target: makeElement() });
  assert.equal(dropdown.open, false, 'outside click closes the dropdown');
  menuToggle.listeners.click();
  assert.equal(header.dataset.menuOpen, 'true');
  assert.equal(menuToggle.attributes['aria-expanded'], 'true');
  documentListeners.keydown({ key: 'Escape' });
  assert.equal(header.dataset.menuOpen, 'false', 'Escape closes the mobile menu');
  assert.equal(menuToggle.focused, true, 'Escape returns focus to the mobile menu button');

  menuToggle.listeners.click();
  dropdown.open = true;
  navigation.listeners.click({ target: navLink });
  assert.equal(dropdown.open, false, 'following a game link closes the dropdown');
  assert.equal(header.dataset.menuOpen, 'false', 'following a game link closes the mobile menu');
});

test('global utility controls offer truthful dialogs, database navigation and implemented milestone routes', async () => {
  const shell = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  assert.match(shell, /<\/header>\s*<nav id="site-utility-bar"/, 'utilities immediately follow the main header');
  const utilities = shell.match(/<nav id="site-utility-bar"[\s\S]*?<\/nav>/)?.[0] || '';
  const controls = [...utilities.matchAll(/<button\b[\s\S]*?<\/button>/g)].map(match => match[0]);
  assert.equal(controls.length, 4);
  for (const [index, label] of ['Download App', 'Discord', 'Database', 'Updates'].entries()) {
    assert.ok(controls[index].includes(`<span>${label}</span>`), label);
    assert.match(controls[index], /type="button"/);
    if (label !== 'Database') assert.match(controls[index], /aria-haspopup="dialog"/);
    assert.match(controls[index], /<svg[^>]*aria-hidden="true"/);
  }
  assert.doesNotMatch(controls[2], /aria-haspopup|aria-controls/, 'Database navigates rather than opening a dialog');
  const dialog = shell.match(/<dialog id="utility-dialog"[\s\S]*?<\/dialog>/)?.[0] || '';
  assert.match(dialog, /aria-labelledby="utility-title"/);
  assert.match(dialog, /data-utility-content="app"[\s\S]*?Coming Soon[\s\S]*?no app to download yet/);
  assert.match(dialog, /Community Coming Soon[\s\S]*?invite has not been configured/);
  assert.doesNotMatch(utilities + dialog, /\bdownload=|discord\.gg|discord\.com\/invite|\bdatetime=/, 'no download, invite or release date is invented');
  const updates = dialog.match(/<ul class="utility-updates">[\s\S]*?<\/ul>/)?.[0] || '';
  assert.equal((updates.match(/<li>/g) || []).length, 3);
  assert.ok(pack.bosses.length && pack.enemies.length && pack.curios.length, 'the encyclopedia milestone has actual reference data');
  assert.ok(wowPack.classes.length && wowClientData.races.length && wowClientData.classes.length, 'the WoW milestone has actual class, race and talent data');
  const announcement = shell.match(/<aside class="site-announcement"[\s\S]*?<\/aside>/)?.[0] || '';
  assert.match(announcement, /Explore Guides/);
  for (const [, href] of (updates + announcement).matchAll(/href="(#[^"]+)"/g)) {
    const route = h.app.readRoute(href);
    assert.notEqual(route.view, 'missing', href);
    assert.doesNotMatch(h.app.renderPage(route), /Page not found/, href);
  }
});

test('utility dialogs preserve dismissal and focus behavior; Database opens its landing route', () => {
  const utilityModule = h.modules.get(resolve(root, 'dist/js/utility-bar.js')).namespace;
  let activeElement = null;
  const makeElement = (dataset = {}) => ({
    dataset, listeners: {}, hidden: true, isConnected: true,
    addEventListener(type, callback) { this.listeners[type] = callback; },
    focus() { activeElement = this; }
  });
  const triggers = ['app', 'community', 'updates'].map(utilityPanel => makeElement({ utilityPanel }));
  const titles = ['Download App', 'Community Coming Soon', 'Project Updates'];
  const panels = triggers.map((trigger, index) => makeElement({ utilityContent: trigger.dataset.utilityPanel, utilityTitle: titles[index] }));
  const updateLinks = [makeElement(), makeElement(), makeElement()];
  panels.forEach((panel, index) => { panel.querySelectorAll = () => index === 2 ? updateLinks : []; });
  const bar = { querySelectorAll: () => triggers };
  const dialog = Object.assign(makeElement(), {
    open: false,
    querySelectorAll: () => panels,
    showModal() { this.open = true; },
    close() { this.open = false; this.listeners.close(); }
  });
  const title = makeElement();
  const closeButton = makeElement();
  const databaseButton = makeElement();
  const bodyClasses = new Set();
  const documentObject = {
    get activeElement() { return activeElement; },
    getElementById: id => ({ 'site-utility-bar': bar, 'utility-dialog': dialog, 'utility-title': title, 'close-utility-dialog': closeButton, 'utility-database': databaseButton })[id],
    body: { classList: { add: name => bodyClasses.add(name), remove: name => bodyClasses.delete(name) } }
  };
  const destinations = [];
  assert.equal(utilityModule.initializeUtilityBar({ documentObject, navigate(href) { destinations.push(href); } }), true);
  for (const [index, trigger] of triggers.entries()) {
    trigger.listeners.click();
    assert.equal(dialog.open, true);
    assert.equal(title.textContent, titles[index]);
    assert.deepEqual(panels.map(panel => panel.hidden), panels.map((_, panelIndex) => panelIndex !== index));
    assert.equal(activeElement, closeButton, 'the modal has a focused close control');
    let tabPrevented = false;
    dialog.listeners.keydown({ key: 'Tab', shiftKey: true, preventDefault() { tabPrevented = true; } });
    assert.equal(tabPrevented, true, 'Shift+Tab stays inside the active modal');
    assert.equal(activeElement, index === 2 ? updateLinks.at(-1) : closeButton);
    dialog.listeners.keydown({ key: 'Tab', shiftKey: false, preventDefault() {} });
    assert.equal(activeElement, closeButton, 'Tab wraps to the close control from the last visible link');
    if (index === 0) {
      let prevented = false;
      dialog.listeners.cancel({ preventDefault() { prevented = true; } });
      assert.equal(prevented, true, 'native Escape/cancel uses the same dismissal and cleanup');
    } else closeButton.listeners.click();
    assert.equal(dialog.open, false);
    assert.equal(activeElement, trigger, 'dismissal returns focus to the control that opened the modal');
    assert.equal(bodyClasses.size, 0, 'closing never leaves page scrolling locked');
  }
  triggers[2].listeners.click();
  const destinationHeading = makeElement();
  destinationHeading.focus();
  dialog.listeners.click({ target: { closest: () => ({ href: '#game/world-of-warcraft' }) } });
  assert.equal(dialog.open, false, 'following an update link dismisses the panel');
  assert.equal(activeElement, destinationHeading, 'link navigation does not restore focus to the old opener');
  assert.equal(bodyClasses.size, 0);
  databaseButton.listeners.click();
  assert.deepEqual(destinations, ['#game/world-of-warcraft/database']);
  assert.equal(dialog.open, false, 'Database navigation does not open a utility dialog');
  assert.equal(bodyClasses.size, 0, 'Database navigation leaves scrolling unlocked');
});

test('global footer links, project information routes, logo, and background rails are available', async () => {
  const shell = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  const footer = shell.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)?.[0] || '';
  assert.ok(footer.includes('Your adventure. Your guide.'));
  assert.ok(footer.includes('A personal fan-made gaming wiki for guides, builds and adventures.'));
  assert.ok(footer.includes('© <time data-footer-year>2026</time> BM Gaming Wiki — Personal fan project.'));
  assert.ok(footer.includes('Unofficial fan project. Not affiliated with or endorsed by'));
  assert.equal((footer.match(/<section\b|<nav\b/g) || []).length, 4, 'footer has four desktop content columns');

  const footerRoutes = [...footer.matchAll(/href="(#[^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(footerRoutes, [
    '#home', '#home/games', '#game/darkest-dungeon', '#game/world-of-warcraft',
    '#game/league-of-legends', '#game/darkest-dungeon-2', '#info/about', '#info/impressum',
    '#info/privacy', '#info/disclaimer', '#info/contact'
  ]);
  for (const href of footerRoutes) assert.notEqual(h.app.readRoute(href).view, 'missing', href);
  assert.ok(footer.includes('https://github.com/b-maystorov/gaming-wiki'));

  const logo = await readFile(resolve(root, 'dist/assets/images/bm-mark.svg'), 'utf8');
  assert.match(logo, /#071426/i);
  assert.match(logo, /#4aa8ff/i);
  assert.match(shell, /src="assets\/images\/bm-mark\.svg"/g);
  assert.equal((shell.match(/src="assets\/images\/bm-mark\.svg"/g) || []).length, 3, 'header, search and footer share the local BM mark');

  const pages = [
    ['about', /independent personal fan project/i],
    ['impressum', /not a legally sufficient Impressum/i],
    ['privacy', /localStorage/i],
    ['disclaimer', /not affiliated with, endorsed by, or sponsored by/i],
    ['contact', /Contact details and a contact form have not been configured/i]
  ];
  for (const [slug, expected] of pages) {
    const route = h.app.readRoute(`#info/${slug}`);
    assert.equal(route.view, `info-${slug}`);
    assert.match(h.app.renderPage(route), expected, `#info/${slug} renders its information page`);
  }
  const contact = h.app.renderPage(h.app.readRoute('#info/contact'));
  assert.ok(contact.includes('https://github.com/b-maystorov/gaming-wiki'));

  const portalStyles = await readFile(resolve(root, 'dist/css/portal.css'), 'utf8');
  const baseStyles = await readFile(resolve(root, 'dist/css/styles.css'), 'utf8');
  assert.match(baseStyles, /body\s*\{[^}]*radial-gradient\([^}]+#1474d5/i, 'page surround uses restrained blue gradients');
  assert.doesNotMatch(portalStyles, /body\.portal-page:has\(\.home-page\)\s*\{\s*background:\s*#[0-9a-f]{6};/i);
  assert.match(portalStyles, /\.portal-page main::before\s*\{[^}]*pointer-events:\s*none/);
  assert.match(portalStyles, /\.site-footer::before\s*\{[^}]*pointer-events:\s*none/);
  assert.match(portalStyles, /\.site-footer-grid\s*\{[^}]*grid-template-columns:\s*1\.25fr 1\.2fr 1fr \.8fr/);
  assert.match(portalStyles, /\.footer-links a:focus-visible\s*\{/);
});

for (const failure of ['network', 'http', 'json', 'shape']) {
  test(`${failure} load failure preserves guides and shows honest error states`, async () => {
    const { app } = await harness(failure);
    for (const hash of ['#game/darkest-dungeon/quests', '#game/darkest-dungeon/trinkets/focus-ring', '#game/darkest-dungeon/bosses/necromancer', '#hero/crusader/abilities']) {
      const html = app.renderPage(app.readRoute(hash));
      assert.ok(html.includes('could not be loaded'), hash);
      assert.ok(html.includes('id="page-title"'));
      assert.ok(!html.includes('Page not found'));
    }
    for (const hash of ['#home', '#game/world-of-warcraft', '#game/darkest-dungeon/heroes', '#game/darkest-dungeon/teams', '#hero/highwayman/trinkets']) {
      const html = app.renderPage(app.readRoute(hash));
      assert.ok(!html.includes('Page not found'), hash);
      if (hash.includes('highwayman')) {
        assert.ok(html.includes('Item details are unavailable'));
        assert.ok(!html.includes('<dt>Benefits</dt>'));
      }
    }
  });
}

const artwork = h.modules.get(resolve(root, 'dist/js/artwork.js')).namespace;

test('artwork requires verified local assets and uses stable hero IDs', () => {
  const record = { id: 'crusader', name: 'Crusader' };
  const path = 'assets/games/darkest-dungeon-1/private/heroes/crusader.png';
  const entry = { recordId: 'darkest-dungeon-1:hero:crusader', primary: {
    path, exists: true, verifiedAuthentic: false, verificationSource: '', alt: 'Crusader portrait'
  } };
  try {
    artwork.setArtworkManifest({ records: [entry] });
    assert.equal(artwork.renderEntryArtwork('heroes', record, 'thumbnail', 'legacy portrait'), 'legacy portrait');
    entry.primary.verifiedAuthentic = true;
    entry.primary.verificationSource = 'Test fixture evidence';
    assert.ok(artwork.renderEntryArtwork('heroes', record, 'thumbnail', 'legacy portrait').includes(`src="${path}"`));
    assert.equal(artwork.renderEntryArtwork('heroes', record, 'banner'), '');
    entry.primary.exists = false;
    assert.equal(artwork.renderEntryArtwork('heroes', record, 'primary', 'legacy portrait'), 'legacy portrait');
  } finally { artwork.setArtworkManifest(artworkManifest); }
});

test('PNG and SVG failures advance candidates and preserve the final fallback', () => {
  for (const hiddenFailsFirst of [false, true]) {
    const fallback = { hidden: true };
    const classes = [];
    const visuals = [{ hidden: false, dataset: {} }, { hidden: true, dataset: {} }];
    const frame = { classList: { add: name => classes.push(name) }, querySelector: () => fallback,
      querySelectorAll: () => visuals };
    const fail = index => artwork.handleArtworkError({ target: { matches: selector => selector === '[data-entry-image]',
      closest: selector => selector === '[data-art-visual]' ? visuals[index] : frame } });
    if (hiddenFailsFirst) {
      fail(1);
      assert.equal(fallback.hidden, true);
      assert.equal(visuals[0].hidden, false);
    }
    fail(0);
    if (!hiddenFailsFirst) {
      assert.equal(visuals[1].hidden, false);
      assert.equal(fallback.hidden, true);
      fail(1);
    }
    assert.ok(visuals.every(visual => visual.hidden));
    assert.equal(fallback.hidden, false);
    assert.deepEqual(classes, ['image-failed']);
  }
});

test('atlas poses use native SVG clipping, packing rotation and accessible labels', () => {
  const entry = structuredClone(artworkManifest.records.find(row => row.primary.frame?.rotated));
  assert.ok(entry);
  entry.primary.exists = true;
  artwork.setArtworkManifest({ records: [entry] });
  try {
    const html = artwork.renderEntryArtwork(entry.category, { id: entry.recordId, name: entry.recordName });
    const frame = entry.primary.frame;
    assert.ok(html.includes(`viewBox="0 0 ${frame.width} ${frame.height}"`));
    assert.ok(html.includes(`translate(${frame.width} 0) rotate(90)`));
    assert.ok(html.includes(`href="${entry.primary.path}"`));
    assert.ok(html.includes('role="img" aria-label='));
  } finally { artwork.setArtworkManifest(artworkManifest); }
});

test('manifest covers every requested record without certifying legacy art', () => {
  assert.equal(artworkManifest.records.length, 17 + ['bosses', 'enemies', 'trinkets', 'items', 'curios', 'locations'].reduce((total, kind) => total + pack[kind].length, 0));
  for (const category of ['bosses', 'enemies', 'trinkets', 'items', 'curios', 'locations']) {
    assert.deepEqual(artworkManifest.records.filter(row => row.category === category).map(row => row.recordId).sort(),
      pack[category].map(row => row.id).sort());
  }
  for (const entry of artworkManifest.records) {
    assert.ok(entry.primary.path.startsWith(`assets/games/darkest-dungeon-1/private/${entry.category}/`));
    assert.ok(entry.legacyAssets.every(asset => !asset.verifiedAuthentic));
  }
  const shieldbreaker = artworkManifest.records.find(row => row.recordId === 'darkest-dungeon-1:hero:shieldbreaker');
  assert.equal(shieldbreaker.primary.exists, false);
  assert.equal(shieldbreaker.primary.verifiedAuthentic, false);
  assert.match(shieldbreaker.primary.missingReason, /Shieldbreaker DLC artwork/);
});

test('verified slots render through real collection and detail routes', () => {
  const manifest = structuredClone(artworkManifest);
  for (const entry of manifest.records) {
    entry.primary.exists = true;
    entry.primary.verifiedAuthentic = true;
    entry.primary.verificationSource = 'Test fixture only';
  }
  artwork.setArtworkManifest(manifest);
  try {
    for (const category of ['bosses', 'enemies', 'trinkets', 'items', 'curios', 'locations']) {
      const record = pack[category][0];
      const path = manifest.records.find(entry => entry.recordId === record.id).primary.path;
      for (const suffix of ['', `/${record.routeId}`]) {
        const html = h.app.renderPage(h.app.readRoute(`#game/darkest-dungeon/${category}${suffix}`));
        assert.ok(html.includes(`"${path}"`), `${category}${suffix}`);
      }
    }
    for (const route of ['#game/darkest-dungeon/heroes', '#hero/crusader/overview']) {
      const html = h.app.renderPage(h.app.readRoute(route));
      assert.ok(html.includes('private/heroes/crusader.png'), route);
    }
  } finally { artwork.setArtworkManifest(artworkManifest); }
});

test('a checkout without private assets keeps legacy artwork and usable routes', () => {
  const manifest = structuredClone(artworkManifest);
  for (const entry of manifest.records) for (const slot of ['primary', 'thumbnail', 'banner']) {
    if (entry[slot]) entry[slot].exists = false;
  }
  artwork.setArtworkManifest(manifest);
  try {
    for (const route of ['#game/darkest-dungeon/heroes', '#hero/highwayman/overview',
      '#game/darkest-dungeon/teams', '#game/darkest-dungeon/bosses', '#game/darkest-dungeon/enemies',
      '#game/darkest-dungeon/trinkets', '#game/darkest-dungeon/items', '#game/darkest-dungeon/curios',
      '#game/darkest-dungeon/locations']) {
      const html = h.app.renderPage(h.app.readRoute(route));
      assert.ok(!html.includes('assets/games/darkest-dungeon-1/private/'), route);
      assert.ok(!html.includes('Page not found'), route);
    }
    const hero = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/heroes'));
    assert.ok(hero.includes('assets/images/darkest-dungeon/crusader-portrait.png'));
  } finally { artwork.setArtworkManifest(artworkManifest); }
});

test('Necromancer page renders three complete counter teams with valid ranks, skills and trinkets', () => {
  const boss = pack.bosses.find(record => record.routeId === 'necromancer');
  const teams = boss.counterTeams || [];
  assert.deepEqual(teams.map(team => team.category), ['beginner', 'balanced', 'specialized']);
  const legacyHeroes = h.modules.get(resolve(root, 'dist/js/heroes.js')).namespace.heroes;
  const abilityData = h.modules.get(resolve(root, 'dist/js/hero-abilities.js')).namespace.heroAbilities;
  for (const team of teams) {
    assert.equal(team.members.length, 4);
    assert.deepEqual(team.members.map(member => member.position), [4, 3, 2, 1]);
    for (const member of team.members) {
      assert.ok(legacyHeroes.some(hero => hero.id === member.heroRouteId), member.heroRouteId);
      assert.equal(member.skills.length, 4);
      const available = abilityData[member.heroRouteId]?.skills || [];
      for (const skill of member.skills) {
        const record = available.find(entry => entry[0] === skill.name);
        assert.ok(record, `${member.heroRouteId}: ${skill.name}`);
        assert.ok(record[1].split(',').includes(String(member.position)), `${member.heroRouteId}/${skill.name} at ${member.position}`);
        assert.deepEqual(skill.heroPositions, record[1].split(',').map(Number));
        for (const target of record[2].matchAll(/\d/g)) assert.ok(Number(target[0]) >= 1 && Number(target[0]) <= 4);
      }
      assert.equal(member.trinketIds.length, 2);
      for (const routeId of member.trinketIds) {
        const item = pack.trinkets.find(trinket => trinket.routeId === routeId);
        assert.ok(item, routeId);
        assert.ok(!(item.classRestrictionHeroRouteIds || []).length || item.classRestrictionHeroRouteIds.includes(member.heroRouteId));
        assert.ok(item.requirements.baseGame || item.requirements.dlc.length);
      }
    }
  }
  const html = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/bosses/necromancer'));
  assert.equal((html.match(/data-counter-team=/g) || []).length, 3);
  for (const team of teams) {
    assert.ok(html.includes(team.name));
    assert.ok(html.includes('View full team guide'));
    assert.ok(!html.includes('Skills and trinkets by hero'));
    for (const member of team.members) assert.ok(html.includes(`Rank ${member.position}`));
  }
  assert.match(html, /Shieldbreaker portrait unavailable/);
  assert.ok(!html.includes('shieldbreaker-portrait.png'));
});

test('Necromancer team IDs route to full guides and connect boss, hero, trinket and team navigation', () => {
  const boss = pack.bosses.find(record => record.routeId === 'necromancer');
  for (const team of boss.counterTeams) {
    const hash = `#game/darkest-dungeon/teams/${team.id}`;
    const route = h.app.readRoute(hash);
    assert.equal(route.view, 'team-detail');
    assert.equal(route.team.id, team.id);
    const html = h.app.renderPage(route);
    assert.ok(html.includes('class="team-guide-hero"'));
    assert.ok(html.includes('Quick Battle Plan'));
    assert.ok(html.includes('href="#formation"'));
    assert.ok(html.includes('href="#builds"'));
    assert.ok(html.includes('href="#strategy"'));
    assert.equal((html.match(/class="team-formation-card/g) || []).length, 4);
    assert.equal((html.match(/class="counter-guide-skill"/g) || []).length, 16);
    assert.equal((html.match(/class="counter-guide-trinket"/g) || []).length,
      team.members.reduce((count, member) => count + member.trinketIds.length + (member.alternativeTrinketIds || []).length, 0));
    assert.ok(html.includes(`href="#game/darkest-dungeon/bosses/${boss.routeId}"`));
    assert.ok(html.includes('class="team-guide-party"'));
    assert.ok(html.includes('class="team-guide-build-grid"'));
    assert.ok(html.includes('team-battle-steps'));
    assert.ok(html.includes('#game/darkest-dungeon/teams'));
    for (const member of team.members) {
      assert.ok(html.includes(`href="#hero/${member.heroRouteId}/`));
      for (const trinketId of member.trinketIds) assert.ok(html.includes(`href="#game/darkest-dungeon/trinkets/${trinketId}"`));
    }
  }
  const bossHtml = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/bosses/necromancer'));
  assert.equal((bossHtml.match(/boss-counter-preview/g) || []).length, 3);
  assert.match(bossHtml, /Each guide includes rank-specific skills, trinkets and encounter notes/);
  assert.ok(bossHtml.includes('View full team guide'));
  assert.ok(!bossHtml.includes('Skills and trinkets by hero'));
  const index = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/teams'));
  for (const team of boss.counterTeams) assert.ok(index.includes(`href="#game/darkest-dungeon/teams/${team.id}"`));
});

test('boss coverage and all counter-team routes, links, ranks and restrictions stay coherent', () => {
  assert.equal(pack.bosses.filter(boss => boss.guideStatus === 'available').length, 4);
  assert.equal(pack.bosses.filter(boss => boss.guideStatus === 'in-development').length, 22);
  const heroRoutes = new Set(h.modules.get(resolve(root, 'dist/js/heroes.js')).namespace.heroes.map(hero => hero.id));
  const abilities = h.modules.get(resolve(root, 'dist/js/hero-abilities.js')).namespace.heroAbilities;
  const teamIds = new Set();
  let teamCount = 0;
  for (const boss of pack.bosses) {
    const bossHtml = h.app.renderPage(h.app.readRoute(`#game/darkest-dungeon/bosses/${boss.routeId}`));
    for (const team of boss.counterTeams || []) {
      teamCount += 1;
      assert.ok(!teamIds.has(team.id), `duplicate team ID: ${team.id}`);
      teamIds.add(team.id);
      assert.ok(bossHtml.includes(`href="#game/darkest-dungeon/teams/${team.id}"`), `${boss.routeId} preview link`);
      assert.deepEqual(team.members.map(member => member.position), [4, 3, 2, 1]);
      const route = h.app.readRoute(`#game/darkest-dungeon/teams/${team.id}`);
      assert.equal(route.team.id, team.id);
      const page = h.app.renderPage(route);
      assert.ok(page.includes('id="sources"'));
      assert.ok(page.includes('id="strategy"'));
      assert.ok(page.includes(`href="#game/darkest-dungeon/bosses/${boss.routeId}"`));
      const localIds = [...page.matchAll(/href="#(?:game\/darkest-dungeon\/trinkets\/([^"#]+)|hero\/([^"#/]+)\/)/g)];
      for (const [, trinketRoute, heroRoute] of localIds) {
        if (trinketRoute) assert.ok(pack.trinkets.some(item => item.routeId === trinketRoute), `${team.id}: trinket link ${trinketRoute}`);
        if (heroRoute) assert.ok(heroRoutes.has(heroRoute), `${team.id}: hero link ${heroRoute}`);
      }
      for (const member of team.members) {
        assert.ok(heroRoutes.has(member.heroRouteId), `${team.id}: hero ${member.heroRouteId}`);
        assert.equal(member.skills.length, 4);
        assert.equal(member.trinketIds.length, 2);
        for (const skill of member.skills) {
          assert.ok(skill.heroPositions.includes(member.position), `${team.id}/${skill.name} launch rank`);
          const ability = abilities[member.heroRouteId]?.skills?.find(row => row[0] === skill.name);
          if (ability) {
            assert.deepEqual(skill.heroPositions, ability[1].split(',').map(Number));
            assert.equal(skill.target, ability[2]);
          } else {
            const canonical = pack.combatSkills.find(row => row.heroId.endsWith(`:${member.heroRouteId}`) && row.name === skill.name);
            assert.ok(canonical, `${team.id}: skill ${skill.name} resolves`);
            assert.deepEqual(skill.heroPositions, canonical.rankRules.heroPositions);
          }
        }
        for (const id of member.trinketIds) {
          const trinket = pack.trinkets.find(item => item.routeId === id);
          assert.ok(trinket, `${team.id}: trinket ${id}`);
          assert.ok(!trinket.classRestrictionHeroRouteIds?.length || trinket.classRestrictionHeroRouteIds.includes(member.heroRouteId));
        }
      }
    }
  }
  assert.equal(teamCount, 9);
  for (const routeId of ['hag', 'siren']) {
    const boss = pack.bosses.find(row => row.routeId === routeId);
    assert.equal(boss.counterTeams.length, 1);
    const page = h.app.renderPage(h.app.readRoute(`#game/darkest-dungeon/bosses/${routeId}`));
    assert.ok(page.includes('View full team guide'));
  }
  const swine = pack.bosses.find(row => row.routeId === 'swine-prince');
  assert.equal(swine.counterTeams.length, 4);
  assert.equal(new Set(swine.counterTeams.map(team => team.id)).size, 4);
  assert.deepEqual(swine.variants.map(variant => variant.name), ['Swine Prince', 'Swine King', 'Swine God']);
  assert.ok(swine.mechanics.some(mechanic => mechanic.text.includes('Wilbur') && mechanic.text.includes('Enraged Destruction')));
  assert.equal(swine.commonMistakes.length, 5);
  assert.ok(swine.verification.sourceIds.includes('wiki-wilbur'));
  assert.ok(swine.counterTeams[0].members.every(member => !member.trinketIds.includes('fusemans-matchstick')),
    'beginner loadout should not depend on the Champion Brigand Pounder trophy');
  const advanced = swine.counterTeams.find(team => team.id.endsWith(':swine-prince-mark-transfer'));
  assert.ok(advanced.requirements.dlc.includes('darkest-dungeon-1:dlc:crimson-court'));
  assert.ok(advanced.members.find(member => member.heroRouteId === 'flagellant').skills.every(skill => skill.name !== 'Rain of Sorrows'));
  const swinePage = h.app.renderPage(h.app.readRoute('#game/darkest-dungeon/bosses/swine-prince'));
  assert.ok(swinePage.includes('Do not damage Wilbur before defeating the Swine Prince.'));
  assert.ok(swinePage.includes('Common mistakes to avoid'));
  assert.ok(swinePage.includes('Champion, favor Accuracy'));
  for (const team of swine.counterTeams) {
    assert.ok(swinePage.includes(`#game/darkest-dungeon/teams/${team.id}`));
    assert.ok(h.app.readRoute(`#game/darkest-dungeon/teams/${team.id}`).team);
  }
});

test('custom builder keeps four ranks, swaps whole loadouts and prevents duplicate selection', () => {
  const custom = h.modules.get(resolve(root, 'dist/js/custom-team.js')).namespace;
  const build = custom.emptyBuild();
  ['vestal', 'plague-doctor', 'highwayman', 'crusader'].forEach((id, index) => custom.selectHero(build, index, id));
  build.party[0].skills = ['test-skill'];
  custom.selectHero(build, 3, 'vestal');
  assert.equal(build.party.length, 4);
  assert.equal(new Set(build.party.map(slot => slot.heroId)).size, 4);
  assert.equal(build.party[3].skills[0], 'test-skill');
  assert.equal(build.party[0].heroId, 'crusader');
  custom.selectHero(build, 8, 'jester');
  assert.equal(build.party.length, 4);
});

test('custom skill checks use recorded ranks, distinguish incomplete references and detect stale data', () => {
  const custom = h.modules.get(resolve(root, 'dist/js/custom-team.js')).namespace;
  const abilities = h.modules.get(resolve(root, 'dist/js/hero-abilities.js')).namespace.heroAbilities;
  const heroes = h.modules.get(resolve(root, 'dist/js/heroes.js')).namespace.heroes;
  const smite = custom.combatSkills('crusader', pack, abilities).find(skill => skill.name === 'Smite');
  assert.equal(custom.skillWorks(smite, 1), true);
  assert.equal(custom.skillWorks(smite, 4), false);
  assert.equal(smite.verified, true);
  const build = custom.emptyBuild();
  custom.selectHero(build, 0, 'crusader');
  build.party[0].skills = [smite.id, 'removed-skill'];
  build.party[0].trinkets = ['removed-trinket', ''];
  build.party[1].heroId = 'removed-hero';
  build.bossId = 'removed-boss';
  const warnings = custom.analyzeBuild(build, { heroes, abilities, pack, owned: [], quantities: {}, roster: { initialized: true, heroIds: [] } }).join(' ');
  for (const message of ['cannot be used from rank 4', 'unavailable saved skill', 'unavailable saved trinket', 'saved hero may be missing', 'saved boss may be missing', 'not marked available']) assert.ok(warnings.includes(message), message);
});

test('custom trinket compatibility uses class restrictions, not guide associations, and counts physical copies', () => {
  const custom = h.modules.get(resolve(root, 'dist/js/custom-team.js')).namespace;
  const abilities = h.modules.get(resolve(root, 'dist/js/hero-abilities.js')).namespace.heroAbilities;
  const heroes = h.modules.get(resolve(root, 'dist/js/heroes.js')).namespace.heroes;
  const generic = pack.trinkets.find(item => item.routeId === 'focus-ring');
  const restricted = pack.trinkets.find(item => item.classRestrictionHeroRouteIds?.length);
  assert.equal(custom.compatibleTrinket(generic, 'crusader'), true);
  assert.equal(custom.compatibleTrinket(restricted, restricted.classRestrictionHeroRouteIds[0]), true);
  assert.equal(custom.compatibleTrinket(restricted, 'unknown-class'), false);
  assert.equal(custom.copyQuantity(generic.id, [generic.id], {}), 1);
  assert.equal(custom.copyQuantity(generic.id, [], { [generic.id]: 20 }), 0);
  const build = custom.emptyBuild();
  custom.selectHero(build, 0, 'highwayman'); custom.selectHero(build, 1, 'crusader');
  build.party[0].trinkets[0] = generic.id; build.party[1].trinkets[0] = generic.id;
  const context = { heroes, abilities, pack, owned: [generic.id], quantities: {}, roster: null };
  assert.ok(custom.analyzeBuild(build, context).some(message => message.includes('Quantity conflict')));
  context.quantities[generic.id] = 2;
  assert.equal(custom.analyzeBuild(build, context).some(message => message.includes('Quantity conflict')), false);
  context.quantities[generic.id] = 1;
  assert.ok(custom.analyzeBuild(build, context).some(message => message.includes('Quantity conflict')));
});

test('custom build library saves stable IDs, edits, loads, deletes, and survives blocked writes', () => {
  const custom = h.modules.get(resolve(root, 'dist/js/custom-team.js')).namespace;
  const values = new Map();
  let blocked = false;
  const storage = { getItem: key => values.get(key), setItem(key, value) { if (blocked) throw new Error('Quota'); values.set(key, value); } };
  const store = custom.personalStore('test-builds', [], () => storage);
  const library = custom.buildLibrary(store, () => 'stable-test-id');
  const draft = custom.emptyBuild(); draft.name = 'My party';
  const saved = library.save(draft);
  assert.equal(saved.persisted, true);
  assert.equal(saved.record.id, 'stable-test-id');
  saved.record.name = 'Edited party';
  library.save(saved.record);
  assert.equal(library.list().length, 1);
  assert.equal(library.load(saved.record.id).name, 'Edited party');
  blocked = true;
  saved.record.name = 'Session edit';
  assert.equal(library.save(saved.record).persisted, false);
  assert.equal(library.load(saved.record.id).name, 'Session edit');
  assert.equal(library.remove(saved.record.id), false);
  assert.equal(library.list().length, 0);
  const unavailable = custom.personalStore('denied', [], () => { throw new Error('Denied'); });
  assert.equal(unavailable.write([saved.record]), false);
  assert.equal(unavailable.read().length, 1);
  const corrupt = custom.buildLibrary(custom.personalStore('bad', [], () => ({ getItem: () => '{bad json' })), () => 'new');
  assert.equal(corrupt.list().length, 0);
});

test('custom builder renders inside planner and preserves boss and team routes', () => {
  const markup = h.app.renderExpeditionPlanner();
  for (const label of ['Build My Own Team', '1. Select Boss', '2. Select Four Heroes', '3. Choose Skills', '4. Equip Trinkets', '5. Review and Save', 'Swine God']) assert.ok(markup.includes(label), label);
  assert.ok(markup.includes('planner-party-content'));
  for (const boss of pack.bosses) {
    assert.ok(h.app.renderPage(h.app.readRoute(`#game/darkest-dungeon/bosses/${boss.routeId}`)).includes(boss.name));
    for (const team of boss.counterTeams || []) assert.ok(h.app.readRoute(`#game/darkest-dungeon/teams/${team.id}`).team);
  }
  assert.ok(h.app.renderEncyclopediaCollection('trinkets').includes('data-collection-quantity'));
});


test('back-to-top follows scroll threshold and routes, with reduced-motion and focus support', async () => {
  const local = await harness();
  const button = { hidden: true };
  local.elements.set('back-to-top', button);
  local.context.document.body = { classList: { toggle() {} } };
  const bossRoute = local.app.readRoute('#game/darkest-dungeon/bosses/necromancer');
  local.app.updateBackToTop(bossRoute, 499);
  assert.equal(button.hidden, true);
  local.app.updateBackToTop(bossRoute, 500);
  assert.equal(button.hidden, false);
  for (const hash of ['#home', '#game/darkest-dungeon', '#game/darkest-dungeon/expedition-planner', '#missing']) {
    local.app.updateBackToTop(local.app.readRoute(hash), 900);
    assert.equal(button.hidden, true, hash);
  }
  local.app.updateBackToTop(local.app.readRoute('#hero/crusader/abilities'), 600);
  assert.equal(button.hidden, false);
  local.app.updateBackToTop(bossRoute, 0);
  assert.equal(button.hidden, true);
  let reducedMotion = false;
  let scroll;
  let focused = false;
  local.elements.set('page-title', { focus(options) { focused = options.preventScroll; } });
  local.context.window = { matchMedia: () => ({ matches: reducedMotion }), scrollTo: options => { scroll = options; } };
  local.app.scrollBackToTop();
  assert.equal(scroll.top, 0);
  assert.equal(scroll.behavior, 'smooth');
  assert.equal(focused, true);
  reducedMotion = true;
  local.app.scrollBackToTop();
  assert.equal(scroll.behavior, 'instant');
  const shell = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  assert.equal((shell.match(/id="back-to-top"/g) || []).length, 1);
  assert.ok(shell.includes('aria-label="Back to top"'));
  assert.equal(local.app.renderPage(bossRoute).includes('id="back-to-top"'), false);
});

function teamReviewFixture() {
  const custom = h.modules.get(resolve(root, 'dist/js/custom-team.js')).namespace;
  const abilities = h.modules.get(resolve(root, 'dist/js/hero-abilities.js')).namespace.heroAbilities;
  const heroes = h.modules.get(resolve(root, 'dist/js/heroes.js')).namespace.heroes;
  const build = custom.emptyBuild();
  const context = { heroes, abilities, pack, owned: [], quantities: {}, roster: null };
  const equipSkills = (index, heroId, names) => {
    custom.selectHero(build, index, heroId);
    build.party[index].skills = names.map(name => {
      const skill = custom.combatSkills(heroId, pack, abilities).find(skill => skill.name === name);
      assert.ok(skill, name);
      return skill.id;
    });
  };
  return { custom, build, context, equipSkills };
}

test('smart review groups exact rank problems with hero links and aggregates incomplete coverage', () => {
  const { custom, build, context, equipSkills } = teamReviewFixture();
  equipSkills(0, 'crusader', ['Smite']);
  equipSkills(1, 'vestal', ['Divine Grace']);
  equipSkills(2, 'jester', ['Dirk Stab']);
  const review = custom.reviewBuild(build, context);
  const issue = review.skills.find(item => item.code === 'invalid-rank');
  assert.ok(issue.text.includes('Crusader: Smite cannot be used from rank 4; requires 2, 1'));
  assert.equal(issue.links[0].href, '#hero/crusader/abilities');
  assert.equal(review.missing.filter(item => item.code === 'incomplete-skills').length, 1);
  assert.ok(review.missing.find(item => item.code === 'incomplete-skills').text.includes('Vestal, Jester'));
  assert.equal(review.equipment.length, 0);
});

test('smart equipment review names users, class restrictions, verified alternatives and DLC uncertainty', () => {
  const { custom, build, context, equipSkills } = teamReviewFixture();
  equipSkills(0, 'arbalest', ['Sniper Shot']);
  equipSkills(3, 'crusader', ['Smite']);
  build.bossId = pack.bosses.find(boss => boss.routeId === 'swine-prince').id;
  const focus = pack.trinkets.find(item => item.routeId === 'focus-ring');
  const buckle = pack.trinkets.find(item => item.classRestrictionHeroRouteIds?.includes('highwayman') && !item.requirements.dlc.length);
  build.party[0].trinkets = [focus.id, buckle.id];
  build.party[3].trinkets = [focus.id, pack.trinkets.find(item => item.routeId === 'glittering-spaulders').id];
  context.owned = [focus.id, buckle.id];
  const original = JSON.stringify(build);
  let review = custom.reviewBuild(build, context);
  const quantity = review.equipment.find(item => item.code === 'quantity-conflict' && item.text.includes('Focus Ring'));
  assert.ok(quantity.text.includes('Arbalest, Crusader'));
  assert.ok(quantity.links.some(link => link.label.startsWith('Documented alternative:')));
  assert.ok(review.equipment.some(item => item.code === 'class-restriction' && item.text.includes('Arbalest') && item.text.includes(buckle.name)));
  assert.ok(review.missing.some(item => item.code === 'dlc-required' && item.text.includes('Glittering Spaulders') && item.text.includes('Active DLC is not recorded')));
  context.quantities[focus.id] = 2;
  review = custom.reviewBuild(build, context);
  assert.equal(review.equipment.some(item => item.code === 'quantity-conflict' && item.text.includes('Focus Ring')), false);
  assert.equal(JSON.stringify(build), original, 'review never changes equipment or saved selections');
});

test('smart review handles stale records and absent targeting without fabricating coverage', () => {
  const { custom, build, context, equipSkills } = teamReviewFixture();
  equipSkills(3, 'crusader', ['Smite']);
  context.pack = structuredClone(pack);
  const skill = context.pack.combatSkills.find(skill => skill.name === 'Smite');
  delete skill.rankRules;
  delete skill.level1;
  build.party[3].skills.push('removed-skill');
  build.party[3].trinkets[0] = 'removed-item';
  build.party[0].heroId = 'removed-hero';
  const review = custom.reviewBuild(build, context);
  for (const code of ['skill-missing', 'ranks-missing', 'hero-missing', 'incomplete-skills']) assert.ok(review.missing.some(item => item.code === code), code);
  assert.ok(review.equipment.some(item => item.code === 'item-missing'));
  assert.equal(review.reminders.some(item => item.code === 'coverage'), false);
});

test('Swine God review flags documented Riposte, area and random hits but distinguishes chosen targets', () => {
  const { custom, build, context, equipSkills } = teamReviewFixture();
  build.bossId = pack.bosses.find(boss => boss.routeId === 'swine-prince').id;
  build.tier = 'Champion';
  equipSkills(0, 'arbalest', ['Blindfire', 'Sniper Shot', 'Rallying Flare']);
  equipSkills(1, 'highwayman', ['Duelist’s Advance', 'Grapeshot Blast']);
  equipSkills(2, 'man-at-arms', ['Retribution']);
  equipSkills(3, 'flagellant', ['Rain of Sorrows']);
  const review = custom.reviewBuild(build, context);
  assert.ok(review.critical.some(item => item.code === 'wilbur' && item.text.includes('Enraged Destruction')));
  assert.equal(review.critical.filter(item => item.code === 'wilbur-riposte').length, 2);
  const area = review.critical.filter(item => item.code === 'wilbur-area');
  assert.equal(area.length, 2);
  assert.ok(area.some(item => item.text.includes('Blindfire')));
  assert.ok(area.some(item => item.text.includes('Rain of Sorrows')));
  assert.equal(review.critical.some(item => /Grapeshot Blast|Sniper Shot|Rallying Flare/.test(item.text)), false);
  assert.ok(review.reminders.some(item => item.code === 'wilbur-aim' && item.text.includes('Sniper Shot')));
  assert.ok(review.reminders.some(item => item.text.includes('Champion')));
  build.bossId = pack.bosses.find(boss => boss.routeId === 'hag').id;
  const hag = custom.reviewBuild(build, context);
  assert.equal(hag.critical.length, 0);
  assert.ok(hag.reminders.some(item => item.code === 'boss-advice' && item.text.includes('ranks 3–4')));
});

test('Wilbur skill warnings require recorded damage, targeting and verified encounter evidence', () => {
  const { custom, build, context, equipSkills } = teamReviewFixture();
  build.bossId = pack.bosses.find(boss => boss.routeId === 'swine-prince').id;
  equipSkills(3, 'flagellant', ['Rain of Sorrows']);
  context.abilities = structuredClone(context.abilities);
  const row = context.abilities.flagellant.skills.find(row => row[0] === 'Rain of Sorrows');
  row[2] = 'Unknown';
  assert.equal(custom.reviewBuild(build, context).critical.some(item => item.code === 'wilbur-area'), false);
  row[2] = '3 + 4'; row[3] = '-100%';
  assert.equal(custom.reviewBuild(build, context).critical.some(item => item.code === 'wilbur-area'), false);
  context.pack = structuredClone(pack);
  context.pack.bosses.find(boss => boss.id === build.bossId).mechanics = [];
  assert.equal(custom.reviewBuild(build, context).critical.length, 0);
});

test('structured coverage separates enemy reach from healing and defense and preserves v1 saves', () => {
  const { custom, build, context, equipSkills } = teamReviewFixture();
  equipSkills(3, 'crusader', ['Smite', 'Battle Heal', 'Bulwark of Faith', 'Inspiring Cry']);
  build.id = 'v1-stable-id'; build.name = 'Existing personal build';
  const original = JSON.stringify(build);
  const store = custom.personalStore('v1-test', [], () => ({ getItem: () => `[${original}]` }));
  const library = custom.buildLibrary(store);
  const loaded = library.load(build.id);
  const review = custom.reviewBuild(loaded, context);
  const coverage = review.reminders.find(item => item.code === 'coverage');
  assert.ok(coverage.text.includes('Smite → 1, 2'));
  assert.ok(coverage.text.includes('Battle Heal, Bulwark of Faith, Inspiring Cry'));
  assert.equal(coverage.text.includes('Battle Heal →'), false);
  assert.equal(JSON.stringify(loaded), original);
  assert.equal(JSON.stringify(library.load(build.id)), original);
});

test('team review renders only populated groups as accessible collapsible findings', () => {
  const { custom, build, context } = teamReviewFixture();
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  const review = custom.reviewBuild(build, context);
  review.missing[0].text = '<script>unsafe</script>';
  const html = custom.renderTeamReview(review, escape);
  assert.ok(html.includes('Review My Team'));
  assert.ok(html.includes('Missing information'));
  assert.equal(html.includes('Equipment conflicts'), false);
  assert.ok(html.includes('data-review-group="missing"'));
  assert.ok(html.includes('&lt;script>'));
  assert.equal(html.includes('<script>'), false);
  assert.ok(h.app.renderExpeditionPlanner().includes('Review My Team'));
});

test('Necromancer rear coverage never mistakes ally targets for enemy reach', () => {
  const { custom, build, context, equipSkills } = teamReviewFixture();
  build.bossId = pack.bosses.find(boss => boss.routeId === 'necromancer').id;
  equipSkills(3, 'crusader', ['Battle Heal']);
  let review = custom.reviewBuild(build, context);
  assert.ok(review.missing.some(item => item.code === 'rear-reach'), 'unfinished party makes coverage uncertain');
  equipSkills(0, 'vestal', ['Divine Grace']);
  review = custom.reviewBuild(build, context);
  assert.ok(review.missing.some(item => item.code === 'rear-reach'));
  equipSkills(2, 'highwayman', ['Pistol Shot']);
  review = custom.reviewBuild(build, context);
  assert.equal(Object.values(review).flat().some(item => item.code === 'rear-reach'), false);
  assert.ok(review.reminders.some(item => item.code === 'boss-advice' && item.text.includes('retreats')));
});

test('Ruins v2 groups every recorded enemy once and preserves valid regional relationships', () => {
  const ruins = pack.locations.find(record => record.routeId === 'ruins');
  const grouped = ruins.regionalGuide.enemyGroups.flatMap(group => group.enemyIds);
  assert.equal(new Set(grouped).size, grouped.length);
  assert.deepEqual([...grouped].sort(), [...ruins.enemyIds].sort());
  for (const [kind, ids] of [['enemies', ruins.enemyIds], ['curios', ruins.curioIds], ['bosses', ruins.bossIds]]) {
    for (const id of ids) assert.ok(pack[kind].find(record => record.id === id).regionIds.includes(ruins.regionId), id);
  }
  const bearer = pack.enemies.find(enemy => enemy.routeId === 'bone-bearer');
  assert.ok(bearer.summary.includes('Champion-only'));
  assert.ok(bearer.attacks.includes('Unholy Rally'));
  assert.ok(!bearer.attacks.includes('Drums of Doom'));
  assert.ok(ruins.regionalGuide.enemyGroups.find(group => group.id === 'elite').enemyIds.includes(bearer.id));
});

test('Ruins boss associations distinguish local quest bosses from wandering and DLC encounters', () => {
  const ruins = pack.locations.find(record => record.routeId === 'ruins');
  const html = h.app.renderEncyclopediaDetail('locations', ruins);
  const pounder = pack.bosses.find(boss => boss.routeId === 'brigand-pounder');
  assert.deepEqual(pounder.regionIds, ['darkest-dungeon-1:region:weald']);
  assert.equal(ruins.bossIds.includes(pounder.id), false);
  assert.equal(h.app.plannerBosses(ruins).some(boss => boss.id === pounder.id), false);
  assert.ok(html.includes('Regional quest bosses'));
  for (const name of ['Necromancer', 'Prophet', 'Wandering and conditional encounters', 'Guide incomplete', 'DLC: The Crimson Court', 'DLC: The Color of Madness']) assert.ok(html.includes(name), name);
});

test('Ruins curio cards link valid provisions and preserve sourced and uncertain outcomes', () => {
  const ruins = pack.locations.find(record => record.routeId === 'ruins');
  const html = h.app.renderEncyclopediaDetail('locations', ruins);
  for (const id of ruins.curioIds) {
    const curio = pack.curios.find(record => record.id === id);
    assert.ok(html.includes(`#game/darkest-dungeon/curios/${curio.routeId}`));
    for (const entry of curio.interactions) {
      if (entry.itemId) {
        const item = pack.items.find(item => item.id === entry.itemId);
        assert.ok(html.includes(`#game/darkest-dungeon/items/${item.routeId}`));
        assert.ok(item.relatedCurioIds.includes(curio.id));
      }
    }
  }
  assert.ok(html.includes('unknown, not necessarily harmful'));
  const fountain = pack.curios.find(record => record.routeId === 'holy-fountain');
  assert.ok(fountain.interactions.some(entry => entry.itemId?.endsWith(':holy-water') && entry.outcome.includes('12 HP') && entry.chance === '100%'));
  const changed = structuredClone(ruins);
  const module = h.modules.get(resolve(root, 'dist/js/region-guide.js')).namespace;
  const fakePack = structuredClone(pack);
  fakePack.curios.find(curio => curio.id === ruins.curioIds[0]).interactions[0].certainty = 'incomplete';
  const result = module.renderRegionalGuide(changed, fakePack, { escapeHtml: String, requirementLabel: () => 'Base game', renderBossCounterPreview: () => '', renderEntryArtwork: () => '' });
  assert.ok(result.includes('Outcome details incomplete'));
});

test('regional team classification does not promote boss counters or unassessed teams', () => {
  const module = h.modules.get(resolve(root, 'dist/js/region-guide.js')).namespace;
  const ruins = pack.locations.find(record => record.routeId === 'ruins');
  const teams = module.regionalTeams(ruins, pack);
  assert.equal(teams.general.length, 0);
  assert.equal(teams.bossSpecific.length, 3);
  assert.ok(teams.bossSpecific.every(team => team.boss.routeId === 'necromancer'));
  const html = h.app.renderEncyclopediaDetail('locations', ruins);
  assert.ok(html.includes('general-purpose Ruins team guide yet'));
  assert.ok(html.includes('not as a ready-made plan for every expedition'));
  assert.ok(html.includes('Starting strategy:'));
  assert.ok(html.includes('DLC: The Shieldbreaker'));
  for (const team of teams.bossSpecific) {
    for (const member of team.members) assert.ok(html.includes(`Rank ${member.position}`));
    assert.ok(html.includes(`#game/darkest-dungeon/teams/${team.id}`));
  }
  const candidate = { id: 'test-unassessed', regionIds: [], verification: { status: 'unverified' } };
  const location = structuredClone(ruins); location.regionalGuide.generalTeamIds.push(candidate.id);
  assert.equal(module.regionalTeams(location, { ...pack, teamCompositions: [candidate] }).general.length, 0);
});

test('regional artwork falls back without private images and section navigation avoids hash collisions', async () => {
  const ruins = pack.locations.find(record => record.routeId === 'ruins');
  const manifest = structuredClone(artworkManifest);
  for (const entry of manifest.records) for (const slot of ['primary', 'thumbnail', 'banner']) if (entry[slot]) entry[slot].exists = false;
  artwork.setArtworkManifest(manifest);
  try {
    const html = h.app.renderEncyclopediaDetail('locations', ruins);
    assert.equal(html.includes('assets/games/darkest-dungeon-1/private/'), false);
    for (const fallback of ['location-art-fallback', 'region-enemy-fallback', 'location-curio-fallback', 'location-boss-fallback']) assert.ok(html.includes(fallback));
    for (const match of html.matchAll(/data-region-section="([^"]+)"/g)) assert.ok(html.includes(`id="${match[1]}"`));
    assert.equal(html.includes('href="#region-'), false);
    for (const match of html.matchAll(/href="(#(?:game|hero)\/[^"]+)"/g)) assert.notEqual(h.app.readRoute(match[1]).view, 'missing', match[1]);
  } finally { artwork.setArtworkManifest(artworkManifest); }
  const css = await readFile(resolve(root, 'dist/css/styles.css'), 'utf8');
  assert.ok(css.includes('@media (max-width: 950px) { .region-card-grid, .region-overview-facts { grid-template-columns: 1fr; } }'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce) { .region-enemy-card'));
});

test('WoW database route renders six categories with existing local artwork', async () => {
  const route = h.app.readRoute('#game/world-of-warcraft/database');
  assert.equal(route.view, 'wow-database');
  assert.equal(h.app.readRoute('#game/world-of-warcraft/database/unknown').view, 'missing');
  const page = h.app.renderPage(route);
  assert.match(page, /<h1 id="page-title" tabindex="-1">WoW: Forever Database<\/h1>/);
  assert.ok(page.includes('Explore quests, dungeons, items and other recorded game information.'));
  assert.equal((page.match(/<h1\b/g) || []).length, 1);
  assert.deepEqual([...page.matchAll(/data-database-category="([^"]+)"/g)].map(match => match[1]),
    ['quests', 'dungeons', 'items', 'classes', 'talents', 'zones']);
  const images = [...page.matchAll(/<img[^>]*src="([^"]+)"/g)].map(match => match[1]);
  assert.equal(images.length, 7, 'one existing WoW banner and six category icons');
  for (const path of images) {
    assert.ok(path.startsWith('assets/images/wow-forever/'), 'database imagery stays local');
    assert.ok((await readFile(resolve(root, 'dist', path))).length > 0, path);
  }
  assert.doesNotMatch(page, /<input\b|<time\b/, 'no pretend search or publishing dates');
});

for (const category of [
  { id: 'dungeons', href: '#game/world-of-warcraft/dungeons-raids', view: 'wow-dungeons', content: /wow-dungeon-prep-link/ },
  { id: 'classes', href: '#game/world-of-warcraft/classes', view: 'wow-classes', content: /wow-class-grid/ },
  { id: 'talents', href: '#game/world-of-warcraft/talent-planner', view: 'wow-talents', content: /data-wow-talent-planner/ },
  { id: 'zones', href: '#game/world-of-warcraft/leveling', view: 'wow-leveling', content: /wow-zone-grid/ }
]) {
  test(`WoW database ${category.id} category opens an implemented page`, () => {
    const database = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/database'));
    const card = [...database.matchAll(/<a class="wow-database-card" data-database-category="([^"]+)" href="([^"]+)"[\s\S]*?<\/a>/g)]
      .find(match => match[1] === category.id);
    assert.ok(card, `${category.id}: a native keyboard-accessible link is rendered`);
    assert.equal(card[2], category.href);
    const route = h.app.readRoute(card[2]);
    assert.equal(route.view, category.view);
    const page = h.app.renderPage(route);
    assert.match(page, category.content);
    assert.doesNotMatch(page, /Page not found|Guide in preparation|could not be loaded/);
  });
}

test('WoW database quest and item indexes remain informational development cards', () => {
  const page = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/database'));
  for (const id of ['quests', 'items']) {
    const card = [...page.matchAll(/<article class="wow-database-card is-unavailable" data-database-category="([^"]+)"[\s\S]*?<\/article>/g)]
      .find(match => match[1] === id)?.[0];
    assert.ok(card, `${id}: the unfinished index is clearly marked`);
    assert.match(card, /In Development/);
    assert.doesNotMatch(card, /href=|tabindex=|role="button"/, 'unavailable categories do not pretend to be interactive');
  }
  assert.equal((page.match(/<a class="wow-database-card"/g) || []).length, 4);
});

test('WoW database disables the talent link when required talent records cannot load', async () => {
  const local = await harness(null, 'available', ['world-of-warcraft-forever-client-data.json']);
  const page = local.app.renderPage(local.app.readRoute('#game/world-of-warcraft/database'));
  assert.match(page, /<article[^>]*data-database-category="talents"[\s\S]*?Records unavailable[\s\S]*?<\/article>/);
  assert.doesNotMatch(page, /href="#game\/world-of-warcraft\/talent-planner"/);
  assert.equal((page.match(/<a class="wow-database-card"/g) || []).length, 3);
});

test('WoW landing places a named, nine-class navigation strip between the hero and guide hub', () => {
  const landing = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft'));
  const shortcuts = landing.match(/<nav class="wow-home-class-shortcuts" aria-labelledby="wow-class-shortcuts-title">[\s\S]*?<\/nav>/)?.[0];
  assert.ok(shortcuts);
  assert.match(shortcuts, /<h2 id="wow-class-shortcuts-title">Choose Your Class<\/h2>/);
  const links = [...shortcuts.matchAll(/<a class="wow-home-class-shortcut" href="([^"]+)"[\s\S]*?<\/a>/g)];
  assert.deepEqual(links.map(([, target]) => target.split('/').at(-1)), ['warrior', 'paladin', 'hunter', 'rogue', 'priest', 'shaman', 'mage', 'warlock', 'druid']);
  assert.doesNotMatch(shortcuts, /<button|tabindex=|role="button"|onclick=/, 'native links provide keyboard activation without nested controls');
  assert.ok(landing.indexOf('class="wow-home-hero"') < landing.indexOf(shortcuts));
  assert.ok(landing.indexOf(shortcuts) < landing.indexOf('class="wow-home-directory"'));
});

for (const classRecord of wowPack.classes) {
  test(`WoW ${classRecord.name} shortcut uses its local icon and existing class guide route`, async () => {
    const landing = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft'));
    const target = `#game/world-of-warcraft/classes/${classRecord.id}`;
    const shortcut = [...landing.matchAll(/<a class="wow-home-class-shortcut" href="([^"]+)"[\s\S]*?<\/a>/g)]
      .find(([, href]) => href === target)?.[0];
    assert.ok(shortcut, `${classRecord.name} has a full native link`);
    assert.ok(shortcut.includes(`--shortcut-accent:${classRecord.color}`));
    assert.ok(shortcut.includes(`<span class="wow-home-class-shortcut-name">${classRecord.name}</span>`));
    const icon = wowClientData.classes.find(record => record.id === classRecord.id).icon;
    assert.ok(shortcut.includes(`src="${icon}" alt=""`), 'the visible class name labels the link without a duplicate icon announcement');
    assert.ok(await readFile(resolve(root, 'dist', icon)), 'the original class icon exists locally');
    const route = h.app.readRoute(target);
    assert.equal(route.view, 'wow-class');
    assert.equal(route.classRecord.id, classRecord.id);
    const guide = h.app.renderPage(route);
    if (classRecord.id === 'shaman') {
      assert.ok(guide.includes('class="wow-class-guide wow-shaman-guide"'));
      assert.equal((guide.match(/data-shaman-spec-tab=/g) || []).length, 3);
    } else if (classRecord.id === 'mage') {
      assert.ok(guide.includes('class="wow-class-guide wow-mage-guide"'));
      assert.equal((guide.match(/data-mage-spec-tab=/g) || []).length, 3);
    } else if (classRecord.id === 'paladin') {
      assert.ok(guide.includes('class="wow-class-guide wow-paladin-guide"'));
      assert.equal((guide.match(/data-paladin-spec-tab=/g) || []).length, 3);
    } else if (classRecord.id === 'hunter') {
      assert.ok(guide.includes('class="wow-class-guide wow-hunter-guide"'));
      assert.equal((guide.match(/data-hunter-spec-tab=/g) || []).length, 3);
    } else if (classRecord.id === 'rogue') {
      assert.ok(guide.includes('class="wow-class-guide wow-rogue-guide"'));
      assert.equal((guide.match(/data-rogue-spec-tab=/g) || []).length, 3);
      assert.equal((guide.match(/data-companion-tab=/g) || []).length, 9);
    } else {
      assert.ok(guide.includes(`Starting your journey as ${classRecord.name}`));
      assert.ok(guide.includes(classRecord.starterGuide.reason), 'the destination renders the implemented class guide');
    }
    assert.doesNotMatch(guide, /class="wow-home-class-shortcuts"/, 'the strip is limited to the landing page');
  });
}

test('Mage Combat renders verified, level-filtered shared priority cards for every specialization', async () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const classRecord = wowPack.classes.find(record => record.id === 'mage');
  const talentClass = wowClientData.classes.find(record => record.id === 'mage');
  const guideData = { classRecord, mageCombat: wowPack.mageCombat, talentClass, combatCatalog: wowClientData };
  const engine = { builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const expectedSections = ['Single Target', 'Multiple Targets', 'Defensive & Utility', 'Before a Fight', 'Mana Management'];
  assert.ok(wowPack.mageCombat.specializations);
  for (const sourceId of [...new Set(Object.values(wowPack.mageCombat.specializations).flatMap(spec => spec.sourceIds))]) {
    assert.ok(wowPack.sources.some(source => source.id === sourceId), `${sourceId} has project source metadata`);
  }
  for (const specialization of classRecord.specializations) for (const level of [10, 25, 40, 60]) {
    const state = { classId: 'mage', specializationId: specialization.id, level, faction: 'Alliance', tab: 'combat' };
    const panel = companion.getCompanionPanel(state, guideData, engine);
    assert.ok(panel.mageCombatGuide, `${specialization.id} level ${level} selects Mage combat renderer`);
    assert.equal(panel.mageCombatGuide.level, level);
    assert.deepEqual([...panel.mageCombatGuide.sections.map(section => section.title)], expectedSections);
    const names = panel.mageCombatGuide.sections.flatMap(section => section.steps.map(step => step.ability));
    assert.equal(new Set(names).size, names.length, `${specialization.id} has no duplicate spell cards`);
    const storage = { getItem: key => key === 'bm-wow-leveling-companion-v1:mage'
      ? JSON.stringify({ level, specializationId: specialization.id, tab: 'combat' }) : null };
    const html = companion.renderLevelingCompanion({ classId: 'mage', currentLevel: level, selectedSpecialization: specialization.id, guideData, progressionEngine: engine, escapeHtml: escape, storage });
    assert.match(html, /data-mage-combat/);
    assert.match(html, /data-combat-level="\d+"/);
    for (const title of expectedSections) assert.ok(html.includes(`<h4>${escape(title)}</h4>`), `${specialization.id} renders ${title}`);
    assert.match(html, /<details><summary>Spell details<\/summary>/, 'details use native keyboard and touch accessible disclosure controls');
    for (const [, tokenized] of [...html.matchAll(/<img data-mage-combat-icon src="([^"]+)"/g)].map(match => [match[0], match[1]])) {
      assert.ok(tokenized.startsWith('assets/images/wow-forever/icons/'), 'combat spell icons use local project files');
      assert.ok((await readFile(resolve(root, 'dist', tokenized))).length > 0, `local icon ${tokenized} exists`);
    }
    for (const section of panel.mageCombatGuide.sections) {
      for (const step of section.steps) {
        assert.equal(step.abilityData.availability, 'available');
        assert.ok(step.abilityData.spellRank > 0 || step.abilityData.talentRank > 0 || !step.abilityData.spellRankVerified, `${step.ability} exposes a recorded rank or correctly omits rank for unranked spells`);
        assert.ok(step.abilityData.icon, `${step.ability} has a verified game icon`);
        assert.equal(wowArtwork.gameIconCatalog[step.abilityData.iconToken], step.abilityData.icon, `${step.ability} icon matches the local client icon catalog`);
      }
    }
  }
  const level10Fireball = companion.getCompanionPanel({ classId: 'mage', specializationId: 'fire', level: 10, tab: 'combat' }, guideData, engine).mageCombatGuide.sections.flatMap(section => section.steps).find(step => step.ability === 'Fireball');
  const level25Fireball = companion.getCompanionPanel({ classId: 'mage', specializationId: 'fire', level: 25, tab: 'combat' }, guideData, engine).mageCombatGuide.sections.flatMap(section => section.steps).find(step => step.ability === 'Fireball');
  assert.equal(level10Fireball.abilityData.spellRank, 2);
  assert.equal(level25Fireball.abilityData.spellRank, 5);
  const route = h.app.readRoute('#game/world-of-warcraft/classes/mage');
  const companionStateKey = 'bm-wow-leveling-companion-v1:mage';
  const previousCompanionState = h.storedValues.get(companionStateKey);
  h.storedValues.set(companionStateKey, JSON.stringify({ level: 25, specializationId: 'fire', tab: 'combat' }));
  const page = h.app.renderPage(route);
  if (previousCompanionState === undefined) h.storedValues.delete(companionStateKey);
  else h.storedValues.set(companionStateKey, previousCompanionState);
  assert.match(page, /data-companion-tab="combat"/);
  assert.match(page, /data-mage-combat/, 'the real Mage page includes Combat markup on its first active-tab render');
  assert.match(appSource, /mageCombat: wowData\.mageCombat/);
  const unavailable = companion.getCompanionPanel({ classId: 'mage', specializationId: 'frost', level: 25, tab: 'combat' }, { classRecord, talentClass, combatCatalog: wowClientData });
  assert.equal(unavailable.mageCombatGuide.availabilityMessage, 'Mage combat data could not be loaded.');
  const empty = companion.getCompanionPanel({ classId: 'mage', specializationId: 'frost', level: 25, tab: 'combat' }, { classRecord, talentClass, combatCatalog: wowClientData, mageCombat: {} });
  assert.match(empty.mageCombatGuide.availabilityMessage, /No verified combat priorities/);
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-shaman-combat-grid[^]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(portalStyles, /@media\(max-width:760px\)[^]*?\.wow-leveling-companion \.wow-shaman-combat-grid[^]*?grid-template-columns:1fr/);
  const listeners = new Map();
  const tabs = ['overview', 'combat'].map(tab => ({ dataset: { companionTab: tab }, setAttribute() {}, focus() {} }));
  const levelInput = { value: '25', setAttribute() {}, matches: selector => selector === '[data-companion-level-input]' };
  const levelOutput = { value: '25', textContent: '25' };
  const levelBadge = { textContent: '' };
  const previous = { disabled: false };
  const next = { disabled: false, dataset: { companionLevelStep: '1' } };
  const specialization = { value: 'arcane' };
  const panelElement = { innerHTML: '', setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; } };
  const status = { textContent: '' };
  const nodes = new Map([
    ['[data-companion-level-input]', levelInput], ['[data-companion-level]', levelOutput],
    ['[data-companion-level-badge]', levelBadge], ['[data-companion-level-step="-1"]', previous],
    ['[data-companion-level-step="1"]', next], ['[data-companion-spec]', specialization],
    ['[data-companion-panel]', panelElement], ['[data-companion-status]', status]
  ]);
  const companionNode = {
    dataset: {}, ownerDocument: {}, contains: () => true,
    querySelector: selector => nodes.get(selector) || null,
    querySelectorAll: selector => selector === '[data-companion-tab]' ? tabs : [],
    addEventListener: (type, listener) => listeners.set(type, listener)
  };
  const rootNode = { querySelector: selector => selector === '[data-leveling-companion]' ? companionNode : null };
  const stateValues = new Map();
  const stateStorage = { getItem: key => stateValues.get(key) || null, setItem: (key, value) => stateValues.set(key, String(value)) };
  companion.initializeLevelingCompanion(rootNode, { classId: 'mage', currentLevel: 25, selectedSpecialization: 'arcane', guideData, progressionEngine: engine, storage: stateStorage });
  const fire = (type, target, extra = {}) => listeners.get(type)({ target, preventDefault() {}, ...extra });
  fire('click', { closest: selector => selector === '[data-companion-tab]' ? tabs[1] : null });
  assert.match(panelElement.innerHTML, /data-mage-combat[^]*data-combat-level="25"[^]*data-combat-specialization="arcane"/, 'the first Combat-tab click renders immediately');
  fire('change', { value: 'frost', matches: selector => selector === '[data-companion-spec]' });
  assert.match(panelElement.innerHTML, /data-combat-specialization="frost"/, 'specialization changes re-render combat without losing the level');
  fire('click', { closest: selector => selector === '[data-companion-level-step]' ? next : null });
  assert.match(panelElement.innerHTML, /data-combat-level="26"[^]*data-combat-specialization="frost"/, 'Previous/Next level buttons re-render current specialization combat');
});

test('Hunter Combat filters verified abilities by level and specialization and renders sourced pet fundamentals', async () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const classRecord = wowPack.classes.find(record => record.id === 'hunter');
  const talentClass = wowClientData.classes.find(record => record.id === 'hunter');
  const guideData = { classRecord, hunterCombat: wowPack.hunterCombat, talentClass, combatCatalog: wowClientData };
  const engine = { builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  assert.deepEqual(Object.keys(wowPack.hunterCombat.specializations).sort(), ['beast-mastery', 'marksmanship', 'survival']);
  for (const sourceId of wowPack.hunterCombat.sourceIds) assert.ok(wowPack.sources.some(source => source.id === sourceId), `${sourceId} has source metadata`);
  for (const specialization of classRecord.specializations) for (const level of [1, 15, 35, 60]) {
    const state = { classId: 'hunter', specializationId: specialization.id, level, faction: 'Alliance', tab: 'combat' };
    const panel = companion.getCompanionPanel(state, guideData, engine);
    assert.ok(panel.hunterCombatGuide, `${specialization.id} selects the shared Hunter combat component`);
    const combat = panel.hunterCombatGuide;
    assert.equal(combat.level, level);
    assert.equal(combat.specializationId, specialization.id);
    for (const section of combat.sections) for (const step of section.steps) {
      assert.equal(step.abilityData.availability, 'available');
      assert.ok(step.abilityData.unlockLevel == null || step.abilityData.unlockLevel <= level, `${step.ability} is not listed before its verified unlock`);
    }
    const html = companion.renderLevelingCompanion({ classId: 'hunter', currentLevel: level, selectedSpecialization: specialization.id, guideData, progressionEngine: engine, escapeHtml: escape, storage: { getItem: key => key.endsWith(':hunter') ? JSON.stringify({ level, specializationId: specialization.id, tab: 'combat' }) : null, setItem() {} } });
    assert.match(html, new RegExp(`data-hunter-combat[^]*data-combat-level="${level}"[^]*data-combat-specialization="${specialization.id}"`));
    assert.match(html, /data-hunter-pet-fundamentals[^]*Tame your first pet and learn to feed it/);
    assert.match(html, /Happiness and loyalty/);
    assert.match(html, /Teach pet abilities/);
    assert.match(html, /Pet care in combat/);
    assert.match(html, /arrows, or a gun with bullets/);
    assert.match(html, /<details><summary>Spell details<\/summary>/);
    const abilities = combat.sections.flatMap(section => section.steps.map(step => step.abilityData));
    if (level === 60) assert.ok(abilities.some(ability => ability.icon), 'source-matched abilities use authentic local talent icons as the shared spellbook fallback');
    assert.match(html, /aria-label="Spell icon not verified">\?<\/span>/, 'spells without a verified mapping keep the unknown-icon placeholder');
    for (const ability of abilities.filter(record => record.icon)) {
      assert.ok(ability.icon.startsWith('assets/images/wow-forever/icons/'));
      assert.ok((await readFile(resolve(root, 'dist', ability.icon))).length > 0, `${ability.name} icon exists locally`);
      assert.equal(wowArtwork.gameIconCatalog[ability.iconToken], ability.icon, `${ability.name} fallback uses the mapped local talent icon`);
    }
  }
  const lowLevel = companion.getCompanionPanel({ classId: 'hunter', specializationId: 'marksmanship', level: 15, tab: 'combat' }, guideData, engine).hunterCombatGuide;
  assert.ok(lowLevel.upcoming.some(ability => ability.name === 'Aimed Shot' && ability.unlockLevel === 20), 'later trainer spells are separated from current priorities');
  assert.ok(!lowLevel.sections.flatMap(section => section.steps).some(step => step.ability === 'Aimed Shot'), 'upcoming spells do not leak into current combat cards');
  const atTwenty = companion.getCompanionPanel({ classId: 'hunter', specializationId: 'marksmanship', level: 20, tab: 'combat' }, guideData, engine).hunterCombatGuide;
  assert.ok(atTwenty.sections.flatMap(section => section.steps).some(step => step.ability === 'Aimed Shot'), 'level changes immediately add learned spells');
  const survivalAt35 = companion.getCompanionPanel({ classId: 'hunter', specializationId: 'survival', level: 35, tab: 'combat' }, guideData, engine).hunterCombatGuide;
  assert.ok(survivalAt35.sections.flatMap(section => section.steps).some(step => step.ability === 'Raptor Strike'));
  assert.ok(survivalAt35.sections.flatMap(section => section.steps).some(step => step.ability === 'Explosive Trap'));

  const saved = new Map();
  const stateStorage = { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, String(value)) };
  companion.saveCompanionState({ classId: 'hunter', level: 35, specializationId: 'beast-mastery', tab: 'combat', faction: 'Alliance' }, stateStorage);
  const listeners = new Map();
  const levelInput = { value: '35', setAttribute() {}, matches: selector => selector === '[data-companion-level-input]' };
  const levelOutput = { value: '35', textContent: '35' };
  const levelBadge = { textContent: '' };
  const previous = { disabled: false, dataset: { companionLevelStep: '-1' } };
  const next = { disabled: false, dataset: { companionLevelStep: '1' } };
  const specialization = { value: 'beast-mastery' };
  const panelElement = { innerHTML: '', setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; } };
  const status = { textContent: '' };
  const nodes = new Map([['[data-companion-level-input]', levelInput], ['[data-companion-level]', levelOutput], ['[data-companion-level-badge]', levelBadge], ['[data-companion-level-step="-1"]', previous], ['[data-companion-level-step="1"]', next], ['[data-companion-spec]', specialization], ['[data-companion-panel]', panelElement], ['[data-companion-status]', status]]);
  const tabs = [{ dataset: { companionTab: 'combat' }, setAttribute() {} }];
  const component = { dataset: {}, ownerDocument: {}, contains: () => true, querySelector: selector => nodes.get(selector) || null, querySelectorAll: selector => selector === '[data-companion-tab]' ? tabs : [], addEventListener: (type, listener) => listeners.set(type, listener) };
  companion.initializeLevelingCompanion({ querySelector: selector => selector === '[data-leveling-companion]' ? component : null }, { classId: 'hunter', currentLevel: 35, selectedSpecialization: 'beast-mastery', guideData, progressionEngine: engine, storage: stateStorage });
  listeners.get('change')({ target: { value: 'survival', matches: selector => selector === '[data-companion-spec]' } });
  assert.match(panelElement.innerHTML, /data-hunter-combat[^]*data-combat-level="35"[^]*data-combat-specialization="survival"/, 'switching specialization preserves level and updates combat immediately');
  assert.match(saved.get('bm-wow-leveling-companion-v1:hunter'), /"level":35[^]*"specializationId":"survival"/);
});

test('Hunter Leveling filters Forever zones, quests and guidance by level, faction and specialization', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const classRecord = wowPack.classes.find(record => record.id === 'hunter');
  const guideData = { classRecord, hunterLeveling: wowPack.hunterLeveling, warriorLeveling: wowPack.warriorLeveling, dungeons: wowPack.dungeons };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const expectedBands = [[15, 1, 20], [35, 21, 40], [50, 41, 59], [60, 60, 60]];
  assert.deepEqual(classRecord.specializations.map(spec => spec.id).sort(), ['beast-mastery', 'marksmanship', 'survival']);
  for (const [level, minLevel, maxLevel] of expectedBands) for (const specialization of classRecord.specializations) {
    for (const faction of ['Alliance', 'Horde']) {
      const state = { classId: 'hunter', level, specializationId: specialization.id, faction, tab: 'leveling' };
      const panel = companion.getCompanionPanel(state, guideData);
      assert.equal(panel.warriorLeveling.levelBand.minLevel, minLevel);
      assert.equal(panel.warriorLeveling.levelBand.maxLevel, maxLevel);
      assert.ok(panel.warriorLeveling.currentZones.every(zone => zone.faction === faction || ['Both', 'Contested'].includes(zone.faction)));
      assert.ok(panel.warriorLeveling.currentZones.every(zone => level >= zone.minLevel && level <= zone.maxLevel));
      assert.ok(panel.warriorLeveling.classQuests.every(quest => quest.factions.includes(faction)));
      assert.ok(panel.warriorLeveling.levelBandGuidance.focus.length > 20, `${specialization.id} has sourced ${minLevel}–${maxLevel} guidance`);
    }
  }
  const alliance = companion.getCompanionPanel({ classId: 'hunter', level: 15, specializationId: 'beast-mastery', faction: 'Alliance', tab: 'leveling' }, guideData).warriorLeveling;
  const horde = companion.getCompanionPanel({ classId: 'hunter', level: 15, specializationId: 'beast-mastery', faction: 'Horde', tab: 'leveling' }, guideData).warriorLeveling;
  assert.ok(alliance.classQuests[0].routeOptions.every(route => route.faction === 'Alliance' || route.faction === 'Both'));
  assert.ok(horde.classQuests[0].routeOptions.every(route => route.faction === 'Horde' || route.faction === 'Both'));
  const levelTenQuest = alliance.classQuests.find(quest => quest.requiredLevel === 10);
  const levelFiftyQuest = alliance.classQuests.find(quest => quest.requiredLevel === 50);
  assert.ok(levelTenQuest && levelFiftyQuest, 'both verified Hunter class quest chains are represented');
  for (const quest of wowPack.hunterLeveling.classQuests) for (const sourceId of quest.sourceIds) {
    assert.ok(wowPack.sources.some(source => source.id === sourceId), `${sourceId} has source metadata`);
  }
  const stateStorage = new Map();
  const storage = { getItem: key => stateStorage.get(key) || null, setItem: (key, value) => stateStorage.set(key, String(value)) };
  companion.saveWarriorChecklistProgress([levelTenQuest.checklistId], storage, 'hunter');
  const checklistProgress = companion.loadWarriorChecklistProgress(storage, 'hunter');
  assert.equal(JSON.stringify(checklistProgress), JSON.stringify([levelTenQuest.checklistId]), 'Hunter checklist progress persists independently');
  assert.notEqual(stateStorage.get('bm-hunter-leveling-checklist-v1'), stateStorage.get('bm-paladin-leveling-checklist-v1'));
  const switched = companion.updateCompanionState('hunter', { classId: 'hunter', level: 35, specializationId: 'beast-mastery', tab: 'leveling' }, { specializationId: 'survival' }, classRecord.specializations);
  assert.equal(switched.level, 35, 'changing specialization preserves the selected level');
  const companionStorage = { getItem: key => key === 'bm-wow-leveling-companion-v1:hunter'
    ? JSON.stringify({ level: 15, specializationId: 'beast-mastery', tab: 'leveling', faction: 'Alliance' }) : storage.getItem(key), setItem: (key, value) => storage.setItem(key, value) };
  const html = companion.renderLevelingCompanion({ classId: 'hunter', currentLevel: 15, selectedSpecialization: 'beast-mastery', guideData, escapeHtml: escape, storage: companionStorage });
  assert.match(html, /data-leveling-class="hunter"/);
  assert.match(html, /Taming the Beast/);
  assert.match(html, /The Hunter’s Charm/);
  assert.match(html, /Quest route, objectives and rewards/);
  assert.match(html, /checked/, 'saved quest checklist state is rendered');
  assert.match(html, /Pet, Mana and preparation/);
  assert.match(html, /Automatic shot|Auto Shot/i);
});

test('Shaman guide has isolated specialization state, a level-aware overview, and honest missing-data tabs', async () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shamanGuideModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const shaman = wowPack.classes.find(record => record.id === 'shaman');
  const talentClass = wowClientData.classes.find(record => record.id === 'shaman');
  const sourceIds = wowPack.shamanGuide.sourceIds;
  assert.ok(sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.deepEqual(Object.keys(wowPack.shamanGuide.specializations).sort(), ['elemental', 'enhancement', 'restoration']);
  const page = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/shaman'));
  assert.match(page, /<h1 id="page-title" tabindex="-1">Shaman<\/h1>/);
  assert.equal((page.match(/<h1\b/g) || []).length, 1);
  assert.equal((page.match(/data-shaman-spec-tab=/g) || []).length, 3);
  assert.equal((page.match(/data-companion-tab=/g) || []).length, 9);
  assert.match(page, /class="wow-spec-card wow-warrior-spec-card"/);
  assert.equal((page.match(/class="wow-spec-card wow-warrior-spec-card"/g) || []).length, 3);
  assert.match(page, /id="shaman-specializations"[^>]*data-class-specializations[^>]*aria-labelledby="shaman-specializations-title"/);
  assert.match(page, /class="wow-warrior-section-heading"[\s\S]*?<h2 id="shaman-specializations-title">Specializations<\/h2>/);
  assert.match(page, /id="shaman-overview-title">A flexible caster, fighter and healer/);
  assert.match(page, /data-shaman-overview-tab="combat"/);
  assert.match(page, /data-shaman-overview-tab="leveling"/);
  assert.match(page, /Important milestones[\s\S]*?Level 60/);
  assert.match(page, /Specialization strengths and weaknesses[\s\S]*?Elemental[\s\S]*?Weakness:[\s\S]*?Enhancement[\s\S]*?Weakness:[\s\S]*?Restoration[\s\S]*?Weakness:/);
  assert.doesNotMatch(page, /Source:/);
  assert.doesNotMatch(page, /wow-class-hero-illustrated|wow-shaman-hero-icon-panel|wow-shaman-spec-card|wow-shaman-choose/);
  assert.doesNotMatch(page, /src="assets\/images\/wow-forever\/(?:elemental|enhancement|restoration)-shaman\.svg"/);
  assert.doesNotMatch(page, /data-warrior-spec-tab|Warrior Guide|Arms ·|Fury ·|Protection ·/);
  for (const spec of shaman.specializations) {
    const treeIcon = talentClass.trees.find(tree => tree.id === spec.id)?.icon;
    assert.ok(treeIcon, `${spec.name} tree has a mapped game icon`);
    assert.ok((await readFile(resolve(root, 'dist', treeIcon))).length > 0, `${spec.name} game icon asset exists`);
    assert.ok(page.includes(`src="${treeIcon}"`), `${spec.name} tab uses its game icon`);
  }
  const guideData = { classRecord: shaman, shamanGuide: wowPack.shamanGuide, shamanLeveling: wowPack.shamanLeveling, shamanCombat: wowPack.shamanCombat, shamanEquipment: wowPack.shamanEquipment, dungeons: [...wowPack.dungeons, ...dungeonPrepData.dungeons], combatCatalog: wowClientData, raceCombinations: wowPack.raceCombinations, talentClass };
  const shamanEngine = { builds: wowGuidedData.builds, catalog: wowClientData, resolve: h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace.resolveWowGuidedBuild, availablePoints: h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace.availableWowTalentPoints };
  const expectedPoints = new Map([[10, 1], [15, 6], [30, 21], [35, 26], [60, 51]]);
  for (const faction of ['Alliance', 'Horde']) for (const spec of shaman.specializations) for (const level of [10, 15, 30, 35, 60]) {
    const base = { classId: 'shaman', specializationId: spec.id, level, faction };
    const overview = module.getCompanionPanel({ ...base, tab: 'overview' }, guideData);
    assert.ok(overview.heading.includes(spec.name) && overview.heading.includes(`Level ${level}`));
    assert.equal(overview.shamanOverview.availableTalentPoints, expectedPoints.get(level));
    assert.ok(overview.shamanOverview.races.find(group => group.faction === faction)?.names.length);
    const playableRaces = overview.shamanOverview.races.find(group => group.faction === faction).names;
    assert.ok(faction === 'Alliance' ? playableRaces.includes('Dwarf') : playableRaces.includes('Windshaper Skyborne'));
    const leveling = module.getCompanionPanel({ ...base, tab: 'leveling' }, guideData);
    assert.ok(leveling.warriorLeveling && leveling.warriorLeveling.className === 'Shaman');
    assert.doesNotMatch(JSON.stringify(leveling), /warriorEquipment|warriorCombat/);
    const dungeons = module.getCompanionPanel({ ...base, tab: 'dungeons' }, guideData);
    assert.ok(dungeons.warriorDungeons && dungeons.warriorDungeons.className === 'Shaman');
    assert.doesNotMatch(JSON.stringify(dungeons), /warriorLeveling|warriorEquipment|warriorCombat/);
    const stats = module.getCompanionPanel({ ...base, tab: 'stats' }, guideData);
    assert.ok(stats.statsGuide && stats.priority, 'Shaman Stats is now documented per specialization');
    const professions = module.getCompanionPanel({ ...base, tab: 'professions' }, guideData);
    assert.ok(professions.warriorProfessionGuide);
    assert.equal(professions.warriorProfessionGuide.reference, null);
    const talents = module.getCompanionPanel({ ...base, tab: 'talents' }, guideData, shamanEngine);
    assert.ok(talents.treeData.tree, `${spec.name} talent tree is available at ${level}`);
    assert.equal(talents.sections[0].title, 'Talent points spent / available');
    assert.equal(talents.sections[0].text, `${expectedPoints.get(level)} / ${expectedPoints.get(level)}`);
    assert.deepEqual(JSON.parse(JSON.stringify(talents.notices)), []);
    assert.equal(talents.treeData.recommended.total, expectedPoints.get(level));
    const gold = module.getCompanionPanel({ ...base, tab: 'gold-farming' }, guideData);
    assert.equal(gold.goldFarming.classId, 'shaman');
  }

  {
  const storedState = new Map();
  const stepperStorage = { getItem: key => storedState.get(key) || null, setItem: (key, value) => storedState.set(key, value) };
  module.saveCompanionState({ classId: 'shaman', level: 38, specializationId: 'enhancement', tab: 'talents', faction: 'Alliance' }, stepperStorage);
  const handlers = {};
  const attributes = new Map();
  const levelInput = { value: '38', matches: selector => selector === '[data-companion-level-input]', setAttribute: (name, value) => attributes.set(name, value) };
  const levelOutput = { value: '38', textContent: '38' };
  const levelBadge = { textContent: 'Level 38' };
  const previousButton = { disabled: false, dataset: { companionLevelStep: '-1' } };
  const nextButton = { disabled: false, dataset: { companionLevelStep: '1' } };
  const specializationSelect = { value: 'enhancement', matches: selector => selector === '[data-companion-spec]' };
  const panel = { innerHTML: '', setAttribute: (name, value) => attributes.set(name, value), querySelectorAll: () => [] };
  const status = { textContent: '' };
  const tabs = ['overview', 'stats', 'talents', 'gear', 'leveling', 'dungeons', 'professions', 'combat', 'gold-farming'].map(tab => ({ dataset: { companionTab: tab }, tabIndex: tab === 'talents' ? 0 : -1, attributes: new Map(), setAttribute(name, value) { this.attributes.set(name, value); } }));
  const companion = {
    dataset: {},
    querySelector(selector) { return ({ '[data-companion-level-input]': levelInput, '[data-companion-level]': levelOutput, '[data-companion-level-badge]': levelBadge, '[data-companion-level-step="-1"]': previousButton, '[data-companion-level-step="1"]': nextButton, '[data-companion-spec]': specializationSelect, '[data-companion-panel]': panel, '[data-companion-status]': status })[selector]; },
    querySelectorAll: () => tabs,
    addEventListener: (type, handler) => { handlers[type] = handler; }
  };
  module.initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'shaman', currentLevel: 38, selectedSpecialization: 'enhancement', guideData, progressionEngine: shamanEngine, storage: stepperStorage });
  handlers.click({ target: { closest: selector => selector === '[data-companion-level-step]' ? nextButton : null } });
  assert.equal(levelInput.value, '39');
  assert.equal(levelOutput.textContent, '39');
  assert.equal(levelBadge.textContent, 'Level 39');
  assert.equal(attributes.get('aria-valuetext'), 'Level 39');
  assert.ok(panel.innerHTML.includes('Enhancement talent tree · Level 39'));
  assert.equal(module.getCompanionPanel({ classId: 'shaman', level: 39, specializationId: 'enhancement', tab: 'talents' }, guideData, shamanEngine).treeData.recommended.total, 30);
  assert.equal(tabs.find(tab => tab.dataset.companionTab === 'talents').attributes.get('aria-selected'), 'true');
  assert.equal(module.loadCompanionState('shaman', {}, shaman.specializations, stepperStorage).tab, 'talents');
  handlers.click({ target: { closest: selector => selector === '[data-companion-level-step]' ? previousButton : null } });
  assert.equal(levelInput.value, '38');
  assert.ok(panel.innerHTML.includes('Enhancement talent tree · Level 38'));
  assert.equal(module.getCompanionPanel({ classId: 'shaman', level: 38, specializationId: 'enhancement', tab: 'talents' }, guideData, shamanEngine).treeData.recommended.total, 29);
  const combatTab = tabs.find(tab => tab.dataset.companionTab === 'combat');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? combatTab : null } });
  assert.ok(panel.innerHTML.includes('data-combat-level="38"'));
  handlers.click({ target: { closest: selector => selector === '[data-companion-level-step]' ? nextButton : null } });
  assert.ok(panel.innerHTML.includes('data-combat-level="39"'));
  assert.equal(module.loadCompanionState('shaman', {}, shaman.specializations, stepperStorage).tab, 'combat');
  const gearTab = tabs.find(tab => tab.dataset.companionTab === 'gear');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? gearTab : null } });
  assert.ok(panel.innerHTML.includes('Enhancement · Weapons &amp; Gear · Level 39'));
  const levelingTab = tabs.find(tab => tab.dataset.companionTab === 'leveling');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? levelingTab : null } });
  assert.ok(panel.innerHTML.includes('Enhancement leveling · Level 39'));
  }

  const shamanHero = page.match(/<header class="wow-warrior-header"[^>]*>[\s\S]*?<\/header>/)?.[0] || '';
  assert.ok(shamanHero);
  assert.match(shamanHero, /class="wow-warrior-brand-art" src="assets\/images\/wow-forever\/wow-forever-banner\.png"/);
  assert.match(shamanHero, /class="wow-warrior-icon"[\s\S]*?src="assets\/images\/wow-forever\/icons\/class_shaman\.jpg"/);
  assert.match(shamanHero, /Class Guide · Level 1–60/);
  assert.match(shamanHero, /<h1 id="page-title" tabindex="-1">Shaman<\/h1>/);
  assert.match(shamanHero, /<dt>Roles<\/dt>/);
  assert.match(shamanHero, /<dt>Specializations<\/dt>/);
  assert.match(shamanHero, /data-class-guide-action="specializations"/);
  assert.match(shamanHero, /data-class-guide-action="guide"/);
  assert.doesNotMatch(shamanHero, /class-card-shaman\.svg|wow-class-emblem-large|wow-shaman-hero-icon-panel/);
  const warriorPage = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/warrior'));
  const warriorHero = warriorPage.match(/<header class="wow-warrior-header"[^>]*>[\s\S]*?<\/header>/)?.[0] || '';
  assert.ok(warriorHero);
  for (const sharedPart of ['wow-forever-banner.png', 'Class Guide · Level 1–60', 'wow-warrior-icon', 'wow-warrior-divider', 'wow-warrior-facts', 'wow-warrior-phase', 'wow-warrior-actions']) {
    assert.ok(warriorHero.includes(sharedPart) && shamanHero.includes(sharedPart), `${sharedPart} is shared between class heroes`);
  }
  const shamanSpecializations = page.match(/<section class="wow-warrior-specializations"[\s\S]*?<\/section>/)?.[0] || '';
  const warriorSpecializations = warriorPage.match(/<section class="wow-warrior-specializations"[\s\S]*?<\/section>/)?.[0] || '';
  assert.ok(shamanSpecializations && warriorSpecializations);
  assert.equal((shamanSpecializations.match(/class="wow-spec-card wow-warrior-spec-card"/g) || []).length, 3);
  assert.equal((warriorSpecializations.match(/wow-warrior-spec-card/g) || []).length, 3);
  assert.match(shamanSpecializations, /Elemental[\s\S]*Enhancement[\s\S]*Restoration/);
  assert.ok((await readFile(resolve(root, 'dist/assets/images/wow-forever/icons/class_shaman.jpg'))).length > 0);
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-header/);
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-spec-card/);
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-icon img/);
  const shamanArtwork = wowArtwork.records.find(record => record.id === 'class-card-shaman-original');
  assert.match(shamanArtwork.provenance, /Original vector artwork/);
  assert.match(shamanArtwork.alt, /character-free Shaman banner/);
  const shamanBanner = await readFile(resolve(root, 'dist/assets/images/wow-forever/class-card-shaman.svg'), 'utf8');
  assert.match(shamanBanner, /character-free Shaman atmosphere/);
  assert.doesNotMatch(shamanBanner, /<ellipse cx="350"|Original Shaman class artwork/);
  assert.match(wowArtwork.gameIconAttribution.dataAttribution, /CC BY 4\.0/);
  assert.equal(wowClientData.iconAudit.talentsMissingIcons, 0);
  for (const talent of talentClass.trees.flatMap(tree => tree.talents)) {
    assert.equal(talent.icon, `assets/images/wow-forever/icons/${talent.iconToken}.jpg`, `${talent.name} uses its recorded game icon mapping`);
    assert.ok((await readFile(resolve(root, 'dist', talent.icon))).length > 0, `${talent.name} icon asset exists`);
  }

  const stored = new Map();
  const storage = { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) };
  module.saveCompanionState({ classId: 'shaman', level: 20, specializationId: 'elemental', tab: 'stats' }, storage);
  module.saveCompanionState({ classId: 'shaman', level: 30, specializationId: 'restoration', tab: 'overview' }, storage);
  module.saveCompanionState({ classId: 'warrior', level: 40, specializationId: 'protection', tab: 'gear' }, storage);
  assert.equal(module.loadCompanionState('shaman', {}, shaman.specializations, storage).specializationId, 'restoration');
  assert.equal(module.loadCompanionState('shaman', { specializationId: 'elemental' }, shaman.specializations, storage, false).level, 20);
  assert.equal(module.loadCompanionState('shaman', { specializationId: 'elemental' }, shaman.specializations, storage, false).tab, 'stats');
  let switchedState = { classId: 'shaman', level: 38, faction: 'Horde', tab: 'talents', specializationId: 'elemental' };
  for (const specializationId of ['enhancement', 'restoration', 'elemental']) {
    switchedState = module.changeCompanionSpecialization(switchedState, specializationId, shaman.specializations, storage);
    assert.equal(switchedState.level, 38, `switching to ${specializationId} preserves level 38`);
    assert.equal(switchedState.specializationId, specializationId);
  }
  assert.equal(module.loadCompanionState('warrior', {}, wowPack.classes.find(record => record.id === 'warrior').specializations, storage).specializationId, 'protection');

  const handlers = {};
  const tabs = ['elemental', 'enhancement', 'restoration'].map((id, index) => ({
    dataset: { shamanSpecTab: id }, tabIndex: index ? -1 : 0, attributes: new Map(),
    setAttribute(name, value) { this.attributes.set(name, value); }, focus() { this.focused = true; }
  }));
  const companionSpec = { value: 'elemental', ownerDocument: { defaultView: { Event: class { constructor(type, options) { this.type = type; Object.assign(this, options); } } } }, dispatchEvent(event) { this.dispatched = event; } };
  const hub = { attributes: new Map(), setAttribute(name, value) { this.attributes.set(name, value); } };
  const guide = { dataset: {}, contains: item => tabs.includes(item), querySelector: selector => selector === '[data-companion-spec]' ? companionSpec : selector === '#shaman-specialization-guide' ? hub : null, querySelectorAll: selector => selector === '[data-shaman-spec-tab]' ? tabs : [], addEventListener: (type, handler) => { handlers[type] = handler; } };
  shamanGuideModule.initializeShamanGuide({ querySelector: () => guide });
  const target = item => ({ closest: selector => selector === '[data-shaman-spec-tab]' ? item : null });
  handlers.click({ target: target(tabs[1]) });
  assert.equal(companionSpec.value, 'enhancement');
  assert.equal(companionSpec.dispatched.type, 'change');
  assert.equal(tabs[1].attributes.get('aria-selected'), 'true');
  assert.equal(hub.attributes.get('aria-labelledby'), 'shaman-spec-tab-enhancement');
  handlers.keydown({ target: target(tabs[1]), key: 'ArrowRight', preventDefault() {} });
  assert.equal(tabs[2].focused, true);
  assert.equal(companionSpec.value, 'restoration');
});

test('Hunter gear uses the shared equipment cards and switches specialization without losing level', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const hunter = wowPack.classes.find(record => record.id === 'hunter');
  const gearData = wowPack.hunterEquipment;
  const guideData = { classRecord: hunter, hunterEquipment: gearData };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const knownSources = new Set(wowPack.sources.map(source => source.id));

  assert.ok(gearData.items.length >= 8, 'verified Hunter item examples cover leveling, late leveling, and level-60 pre-raid');
  for (const item of gearData.items) {
    assert.ok(item.sourceIds.length && item.sourceIds.every(id => knownSources.has(id)), `${item.name} retains known source attribution`);
    assert.ok(item.specializations.length && item.specializations.every(id => hunter.specializations.some(spec => spec.id === id)));
    assert.ok(item.sourceUrl.startsWith('https://www.wowhead.com/forever/item='));
    assert.ok(item.acquisition && item.whyUseful);
    assert.ok(item.requiredLevel == null || Number.isInteger(item.requiredLevel));
  }

  for (const specializationId of ['beast-mastery', 'marksmanship', 'survival']) {
    for (const level of [15, 35, 50, 60]) {
      const state = { classId: 'hunter', specializationId, faction: 'Alliance', level, tab: 'gear' };
      const panel = companion.getCompanionPanel(state, guideData);
      assert.equal(panel.level, level);
      assert.equal(panel.gearGuide.specializationId, specializationId);
      assert.ok(panel.gearGuide.items.length, `${specializationId} has sourced equipment at level ${level}`);
      assert.ok(panel.gearGuide.levelAdvice, `${specializationId} receives advice for level ${level}`);
      assert.ok(panel.gearGuide.ammunitionAdvice && panel.gearGuide.armorAdvice);
      const html = companion.renderWarriorGearGuide(panel.gearGuide, level, 'all', escape);
      assert.match(html, /data-warrior-gear-guide/, 'Hunter is rendered by the shared equipment component');
      assert.match(html, /class="wow-warrior-gear-item" data-gear-category=/, 'Hunter uses the existing shared equipment card markup');
      assert.match(html, /Advanced details/, 'shared expandable item details remain present');
      assert.match(html, /Ammunition/);
      assert.match(html, /For this level/);
      assert.match(html, new RegExp(specializationId === 'beast-mastery' ? 'Beast Mastery' : specializationId === 'marksmanship' ? 'Marksmanship' : 'Survival'));
    }
  }

  const early = companion.getCompanionPanel({ classId: 'hunter', specializationId: 'beast-mastery', faction: 'Alliance', level: 15, tab: 'gear' }, guideData).gearGuide;
  const earlyHtml = companion.renderWarriorGearGuide(early, 15, 'weapon', escape);
  assert.match(earlyHtml, /Fine Longbow/);
  assert.match(earlyHtml, /data-gear-group="upcoming"[\s\S]*Raptor’s End/);
  assert.match(earlyHtml, /Required level<\/dt><dd>Not listed in item record/);
  const level35 = companion.renderWarriorGearGuide(companion.getCompanionPanel({ classId: 'hunter', specializationId: 'marksmanship', faction: 'Alliance', level: 35, tab: 'gear' }, guideData).gearGuide, 35, 'weapon', escape);
  assert.ok(level35.indexOf('data-gear-group="upcoming"') < level35.indexOf('Truthseeker’s Bow'), 'the level-40 bow remains in the upcoming group at level 35');
  const level40 = companion.renderWarriorGearGuide(companion.getCompanionPanel({ classId: 'hunter', specializationId: 'marksmanship', faction: 'Alliance', level: 40, tab: 'gear' }, guideData).gearGuide, 40, 'weapon', escape);
  assert.ok(level40.indexOf('data-gear-group="available"') < level40.indexOf('Truthseeker’s Bow'), 'the level-40 bow moves into the available group at its requirement');
  const level60 = companion.getCompanionPanel({ classId: 'hunter', specializationId: 'survival', faction: 'Alliance', level: 60, tab: 'gear' }, guideData).gearGuide;
  const level60Html = companion.renderWarriorGearGuide(level60, 60, 'all', escape);
  assert.match(level60Html, /Beastmaster’s Tunic/);
  assert.match(level60Html, /60 · pre-raid/);
  assert.match(level60Html, /Bear Poking Stick/);

  const switched = companion.updateCompanionState('hunter', { classId: 'hunter', level: 35, specializationId: 'beast-mastery', tab: 'gear' }, { specializationId: 'survival' }, hunter.specializations);
  assert.equal(switched.level, 35, 'specialization switching preserves the selected level');
  assert.equal(companion.getCompanionPanel({ ...switched, faction: 'Alliance' }, guideData).gearGuide.specializationId, 'survival');

  const horde = companion.getCompanionPanel({ classId: 'hunter', specializationId: 'marksmanship', faction: 'Horde', level: 20, tab: 'gear' }, guideData).gearGuide;
  assert.ok(horde.items.every(item => !item.faction || item.faction === 'Horde'), 'Alliance-only gear is excluded for Horde');
  assert.ok(!horde.items.some(item => item.name === 'Calibrated Blunderbuss'));
});

test('Mage gear uses the shared equipment renderer with level, specialization, faction and category filtering', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const mage = wowPack.classes.find(record => record.id === 'mage');
  const gear = wowPack.mageEquipment;
  const knownSources = new Set(wowPack.sources.map(source => source.id));
  const guideData = { classRecord: mage, mageEquipment: gear, sources: wowPack.sources };
  const gearEscape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  assert.ok(gear.items.length >= 10);
  assert.equal(new Set(gear.items.map(item => item.itemId)).size, gear.items.length, 'item records are not duplicated');
  assert.ok(gear.items.some(item => item.slot === 'Off Hand'), 'off-hand recommendations are included');
  assert.ok(gear.items.some(item => item.slot === 'Wand'), 'wand recommendations are kept as a distinct weapon slot when sourced');
  for (const item of gear.items) {
    assert.ok(item.sourceIds.length && item.sourceIds.every(id => knownSources.has(id)), `${item.name} cites known source records`);
    assert.ok(item.specializations.length && item.specializations.every(id => mage.specializations.some(spec => spec.id === id)));
    assert.ok(item.acquisition && item.whyUseful && item.attributes.length, `${item.name} carries grouped item guidance`);
    assert.ok(item.requiredLevel == null || Number.isInteger(item.requiredLevel));
    assert.ok(item.sourceUrl.startsWith('https://www.wowhead.com/forever/item='));
  }

  for (const specializationId of ['arcane', 'fire', 'frost']) for (const level of [15, 35, 60]) for (const faction of ['Alliance', 'Horde']) {
    const render = () => companion.renderLevelingCompanion({
      classId: 'mage', currentLevel: level, selectedSpecialization: specializationId, guideData,
      storage: { getItem: () => JSON.stringify({ level, faction, specializationId, tab: 'gear' }) }
    });
    const html = render();
    assert.ok(html.includes(`${specializationId[0].toUpperCase()}${specializationId.slice(1)} · Weapons &amp; Gear · Level ${level}`));
    assert.ok(html.includes('data-warrior-gear-guide'), 'Mage is rendered by the existing Warrior gear component');
    assert.match(html, /data-gear-group="(?:available|upcoming|unknown)"/);
    assert.match(html, /class="wow-warrior-gear-item" data-gear-category=/, 'Mage cards use the shared item structure and class');
    assert.doesNotMatch(html, /wow-shaman-gear-item|wow-shaman-gear-guide/);
    const cards = [...html.matchAll(/<article class="wow-warrior-gear-item"[\s\S]*?<\/article>/g)].map(([card]) => card);
    assert.equal(cards.length, gear.items.filter(item => item.specializations.includes(specializationId) && (!item.faction || item.faction === faction)).length);
    for (const card of cards) {
      assert.match(card, /<h5><a href="https:\/\/www\.wowhead\.com\/forever\/item=/);
      assert.match(card, /<dt>Required level<\/dt><dd>(?:Level \d+|Not listed in item record)<\/dd>/);
      assert.match(card, /<h6>Important attributes<\/h6><ul><li>/);
      assert.match(card, /<h6>Acquisition<\/h6><p>/);
      assert.match(card, /<details class="wow-guide-details wow-warrior-gear-details"><summary>Advanced details<\/summary>/);
    }
    const panel = companion.getCompanionPanel({ classId: 'mage', specializationId, level, faction, tab: 'gear' }, guideData);
    for (const [category, expected] of [['weapon', /data-gear-category="weapon"/], ['armor', /data-gear-category="armor"/], ['accessory', /data-gear-category="accessory"/]]) {
      const filtered = companion.renderWarriorGearGuide(panel.gearGuide, level, category, gearEscape);
      assert.match(filtered, expected);
      const filteredCards = [...filtered.matchAll(/<article class="wow-warrior-gear-item"[\s\S]*?<\/article>/g)];
      assert.ok(filteredCards.every(([card]) => card.includes(`data-gear-category="${category}"`)));
    }
  }
  assert.ok(gear.items.some(item => item.faction === 'Alliance'));
  assert.ok(gear.items.some(item => item.faction === 'Horde'));
  assert.deepEqual(gear.items.find(item => item.id === 'mage-nacreous-shell-necklace').specializations, ['arcane']);
  assert.deepEqual(gear.items.find(item => item.id === 'mage-orb-of-darkmoon').specializations, ['fire', 'frost']);
});

test('Paladin gear switches specialization at the selected level and filters shared equipment cards by level', async () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const paladin = wowPack.classes.find(record => record.id === 'paladin');
  const guideData = { classRecord: paladin, paladinEquipment: wowPack.paladinEquipment };
  const gearAt = (specializationId, level) => companion.getCompanionPanel({ classId: 'paladin', specializationId, faction: 'Alliance', level, tab: 'gear' }, guideData).gearGuide;
  const brackets = ['1–20', '21–40', '41–59', '60 · pre-raid'];
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  for (const specializationId of ['holy', 'protection', 'retribution']) {
    const gear = gearAt(specializationId, 35);
    assert.equal(gear.specializationId, specializationId);
    assert.ok(gear.items.length >= 4, `${specializationId} receives at least one verified example in each requested bracket`);
    assert.deepEqual([...new Set(gear.items.map(item => item.recommendationBracket))].sort(), [...brackets].sort());
    assert.ok(gear.weaponType && gear.weaponAdvice && gear.importantAttributes && gear.armorAdvice);
    assert.ok(gear.items.every(item => item.sourceUrl && item.acquisition && item.sourceIds.length));
    assert.ok(gear.items.every(item => item.requiredLevel == null || Number.isFinite(item.requiredLevel)), 'item requirements stay numeric or explicitly unlisted');
  }
  const earlyGear = gearAt('retribution', 20);
  const earlyHtml = companion.renderWarriorGearGuide(earlyGear, 20, 'weapon', escape);
  assert.match(earlyHtml, /data-gear-group="upcoming"/, 'the level-29 Corpsemaker remains upcoming at level 20');
  assert.match(earlyHtml, /Corpsemaker/);
  const laterHtml = companion.renderWarriorGearGuide(gearAt('retribution', 30), 30, 'weapon', escape);
  assert.match(laterHtml, /data-gear-group="available"[\s\S]*Corpsemaker/, 'the item moves to available at its required level');
  assert.match(laterHtml, /<details class="wow-guide-details wow-warrior-gear-details"><summary>Advanced details<\/summary>/, 'shared equipment cards retain expandable details');
  assert.match(laterHtml, /data-companion-gear-filter="weapon" aria-pressed="true"/);
  const switched = companion.updateCompanionState('paladin', { classId: 'paladin', level: 35, specializationId: 'holy', tab: 'gear' }, { specializationId: 'protection' }, paladin.specializations);
  assert.equal(switched.level, 35, 'specialization changes preserve the selected level');
  assert.equal(gearAt(switched.specializationId, switched.level).specializationId, 'protection');
  const level60 = companion.renderWarriorGearGuide(gearAt('holy', 60), 60, 'all', escape);
  assert.match(level60, /Hammer of Revitalization/);
  assert.match(level60, /60 · pre-raid/);
  assert.ok(gearAt('protection', 60).items.some(item => item.name === 'Evergreen Shield' && item.category === 'armor'), 'Protection includes a verified tank shield example');
  const hordeProtection = companion.getCompanionPanel({ classId: 'paladin', specializationId: 'protection', faction: 'Horde', level: 15, tab: 'gear' }, guideData).gearGuide;
  assert.ok(hordeProtection.items.some(item => item.name === 'Hammer of Orgrimmar'));
  assert.ok(hordeProtection.items.every(item => !item.faction || item.faction === 'Horde'), 'faction-specific gear stays within its verified availability');
});

test('Shaman gear recommendations filter by specialization, faction, equipment and level with linked sources', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shaman = wowPack.classes.find(record => record.id === 'shaman');
  const gear = wowPack.shamanEquipment;
  const knownSources = new Set(gear.sources.map(source => source.id));
  const knownQuests = new Map(gear.questReferences.map(quest => [quest.id, quest]));
  const knownDungeons = new Map([...wowPack.dungeons, ...dungeonPrepData.dungeons, ...wowPack.shamanLeveling.dungeons].map(dungeon => [dungeon.id, dungeon]));
  const guideData = { classRecord: shaman, shamanEquipment: gear, dungeons: [...knownDungeons.values()] };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  assert.ok(gear.items.length >= 35, 'existing source-checked Shaman recommendations are loaded');
  assert.equal(new Set(gear.items.map(item => item.itemId)).size, gear.items.length, 'stable item IDs are not duplicated');
  for (const slot of ['Head', 'Chest', 'Wrists', 'Cloak', 'Necklace', 'Trinket', 'Off Hand']) {
    assert.ok(gear.items.some(item => item.slot === slot), `${slot} now has a sourced Shaman recommendation`);
  }
  for (const item of gear.items) {
    assert.equal(item.classRestrictions.join(','), 'shaman');
    assert.ok(item.specializations.length && item.specializations.every(id => shaman.specializations.some(spec => spec.id === id)));
    assert.ok(item.sourceIds.every(id => knownSources.has(id)), `${item.name} retains source attribution`);
    if (item.questIds?.length) assert.ok(item.questIds.every(id => knownQuests.has(id)), `${item.name} quest IDs resolve`);
    else assert.ok(item.acquisition, `${item.name} describes its acquisition method`);
    if (item.dungeonId) assert.ok(knownDungeons.has(item.dungeonId), `${item.name} dungeon ID resolves to a current dungeon guide`);
    assert.ok(item.requiredLevel == null || Number.isInteger(item.requiredLevel));
    if (item.requiredLevel == null) assert.equal(item.requirementStatus, 'not-listed', `${item.name} does not turn an undocumented requirement into a fact`);
  }

  for (const specializationId of ['elemental', 'enhancement', 'restoration']) for (const level of [15, 35, 60]) for (const faction of ['Alliance', 'Horde']) {
    const panel = companion.getCompanionPanel({ classId: 'shaman', specializationId, level, faction, tab: 'gear' }, guideData);
    assert.ok(panel.gearGuide, `${specializationId} gear renders at level ${level}`);
    assert.equal(panel.level, level);
    assert.equal(panel.gearGuide.faction, faction);
    assert.ok(panel.gearGuide.items.every(item => item.classRestrictions.includes('shaman')));
    assert.ok(panel.gearGuide.items.every(item => !item.faction || item.faction === faction));
    assert.ok(panel.gearGuide.items.every(item => item.specializations.includes(specializationId)));
    const html = companion.renderWarriorGearGuide(panel.gearGuide, level, 'all', escape);
    assert.match(html, /wow-shaman-gear-guide/);
    assert.match(html, /data-gear-group="(?:available|upcoming|suggested|unknown)"/);
    assert.match(html, /<details class="wow-guide-details wow-warrior-gear-details wow-shaman-gear-details"><summary>Advanced details<\/summary>/, 'advanced item details remain collapsed by default');
    assert.match(html, /Important attributes/);
    assert.match(html, /<dl class="wow-shaman-gear-facts wow-guide-metadata">[\s\S]*?<dt>Slot<\/dt><dd>[^<]+<\/dd>/, 'item slot and value are separate semantic fields');
    assert.match(html, /<dt>Required level<\/dt><dd>[^<]+<\/dd>/, 'required level is rendered as a distinct value');
    assert.match(html, /<dt>Suitable for<\/dt><dd>[^<]+<\/dd>/, 'specialization suitability has a separate value');
    assert.match(html, /<section class="wow-warrior-gear-attributes wow-shaman-gear-attributes"><h6>Important attributes<\/h6><ul><li>/, 'attributes render as structured list entries');
    assert.match(html, /<section class="wow-warrior-gear-acquisition wow-shaman-gear-acquisition"><h6>Acquisition<\/h6><p>/, 'acquisition has a distinct section');
    const equipmentCards = [...html.matchAll(/<article class="wow-warrior-gear-item wow-shaman-gear-item"[\s\S]*?<\/article>/g)].map(([card]) => card);
    assert.equal(equipmentCards.length, panel.gearGuide.items.length, 'every recommendation has its own equipment card');
    for (const card of equipmentCards) {
      assert.match(card, /<header>[\s\S]*?wow-shaman-gear-slot-label[\s\S]*?<\/header>/, 'item name and slot are grouped in the card header');
      assert.match(card, /<dl class="wow-shaman-gear-facts wow-guide-metadata">(?:<div><dt>[^<]+<\/dt><dd>[^<]+<\/dd><\/div>)+<\/dl>/, 'metadata label/value pairs are compact grid cells');
      assert.match(card, /<section class="wow-warrior-gear-attributes wow-shaman-gear-attributes">[\s\S]*?<ul>[\s\S]*?<\/ul><\/section>/, 'stats stay grouped in their own section');
      assert.match(card, /<section class="wow-warrior-gear-acquisition wow-shaman-gear-acquisition">[\s\S]*?<\/section>/, 'acquisition stays within its card boundary');
    }
    assert.doesNotMatch(html, /<strong>Slot<\/strong>(?:Head|Chest|Wrists|Two-Hand|One-Hand)/, 'the previous concatenated label/value pattern is absent');
    assert.match(html, /Acquisition/);
    assert.match(html, /Suitable for/);
    assert.match(html, /Shaman value/);
    assert.match(html, /Armor progression/);
    assert.match(html, /Gear plan/);
    assert.match(html, /What matters now/);
    assert.match(html, /Primary attributes/);
    assert.match(html, /Required level/);
    assert.doesNotMatch(html, /class="wow-shaman-gear-slot" aria-label=/, 'equipment cards use the shared group grid rather than a Shaman-only slot wrapper');
    assert.match(html, /Slots without verified recommendations/, 'unrecorded slots have an explicit expandable empty state');
    assert.match(html, /data-companion-gear-filter="all" aria-pressed="true"/);
    assert.match(html, /Suggested from level|Upcoming · suggested guide timing/, 'suggested guide timing remains distinct from verified requirements');
    assert.doesNotMatch(html, />undefined<|>undefined<\/a>/, 'related dungeon links always have a readable fallback name');
    assert.match(portalStyles, /\.wow-shaman-gear-guide \{ gap:\.65rem; font-size:16px; line-height:1\.58; \}/, 'Shaman equipment body text uses the requested readable size');
    assert.match(portalStyles, /\.wow-shaman-gear-item h5 \{ font-size:19px;/, 'Shaman item titles use a readable size');
    assert.match(portalStyles, /\.wow-shaman-gear-summary-grid \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(portalStyles, /\.wow-shaman-gear-details > summary:focus-visible/, 'expandable details show keyboard focus');
    assert.match(portalStyles, /\.wow-shaman-gear-facts > div \{ display:grid;/, 'gear facts use explicit label/value rows');
    assert.match(portalStyles, /\.wow-shaman-gear-attributes li \{ padding:/, 'attributes have separate readable visual tokens');
    assert.doesNotMatch(html, /Source\s*→|Verified on \d{4}/);
    for (const category of ['weapon', 'armor', 'accessory']) {
      const filtered = companion.renderWarriorGearGuide(panel.gearGuide, level, category, escape);
      const renderedCategories = [...filtered.matchAll(/data-gear-category="([^"]+)"/g)].map(match => match[1]);
      assert.ok(renderedCategories.every(value => value === category));
      assert.equal(renderedCategories.length, panel.gearGuide.items.filter(item => item.category === category).length, `${category} filter keeps every valid record, including shared equipment`);
    }
  }

  const horde15 = companion.getCompanionPanel({ classId: 'shaman', specializationId: 'elemental', level: 15, faction: 'Horde', tab: 'gear' }, guideData).gearGuide;
  const horde25 = companion.getCompanionPanel({ classId: 'shaman', specializationId: 'elemental', level: 25, faction: 'Horde', tab: 'gear' }, guideData).gearGuide;
  assert.ok(!horde15.items.some(item => item.id === 'shaman-staff-of-westfall'));
  assert.ok(horde15.items.some(item => item.id === 'shaman-crescent-staff'));
  assert.ok(!horde25.items.some(item => item.id === 'shaman-disjointed-shoes'));
  assert.ok(!companion.getCompanionPanel({ classId: 'shaman', specializationId: 'restoration', level: 45, faction: 'Alliance', tab: 'gear' }, guideData).gearGuide.items.some(item => item.id === 'shaman-bigger-rock-on-bigger-stick'));
  assert.ok(companion.getCompanionPanel({ classId: 'shaman', specializationId: 'enhancement', level: 45, faction: 'Alliance', tab: 'gear' }, guideData).gearGuide.items.some(item => item.id === 'shaman-bigger-rock-on-bigger-stick'));

  const level15Html = companion.renderWarriorGearGuide(horde15, 15, 'all', escape);
  const variedGear = { ...horde15, items: [{ ...horde15.items[0], requiredLevel: null, faction: 'Alliance', attributes: ['Strength', 'Agility', 'Stamina', 'Attack Power'], acquisition: 'A deliberately long verified acquisition description that must wrap inside its own card without widening the equipment grid.' }] };
  const variedHtml = companion.renderWarriorGearGuide(variedGear, 15, 'all', escape);
  assert.match(variedHtml, /Not verified in item record/);
  assert.match(variedHtml, /<dt>Faction<\/dt><dd>Alliance<\/dd>/);
  assert.match(variedHtml, /Attack Power/);
  assert.match(variedHtml, /long verified acquisition description/);
  assert.match(portalStyles, /\.wow-shaman-gear-item \.wow-shaman-gear-details > div \{ min-width:0; overflow-wrap:anywhere;/);
  const level25Html = companion.renderWarriorGearGuide(horde25, 25, 'all', escape);
  assert.match(level15Html, /requirement unverified/);
  assert.match(level25Html, /requirement unverified/);
  assert.doesNotMatch(level25Html, /Available now · Available at Level 21/, 'recommendation timing never claims a verified item requirement');
  assert.match(level25Html, /Related quest/);
  assert.match(level25Html, /<dt>Guide timing<\/dt><dd>Level 18 \(not an item requirement\)<\/dd>/);
  assert.match(level25Html, /data-gear-group="unknown"/);
  const alliance25Html = companion.renderWarriorGearGuide(companion.getCompanionPanel({ classId: 'shaman', specializationId: 'elemental', level: 25, faction: 'Alliance', tab: 'gear' }, guideData).gearGuide, 25, 'all', escape);
  assert.match(alliance25Html, /#game\/world-of-warcraft\/dungeons\/deadmines/);

  const allianceEnhancement35 = companion.getCompanionPanel({ classId: 'shaman', specializationId: 'enhancement', level: 35, faction: 'Alliance', tab: 'gear' }, guideData).gearGuide;
  const level35Html = companion.renderWarriorGearGuide(allianceEnhancement35, 35, 'all', escape);
  assert.match(level35Html, /Green Whelp Bracers/);
  assert.match(level35Html, /<dt>Required level<\/dt><dd>Level 33<\/dd>/);
  assert.match(level35Html, /Leatherworking craft/);
  assert.match(level35Html, /8 Heavy Leather, 2 Silken Thread and 6 Green Whelp Scale/);
  assert.match(level35Html, /Brewer&#39;s Bracers/);
  assert.match(level35Html, /equippable from level 40/i);
  assert.match(level35Html, /<dt>Guide timing<\/dt><dd>Level 40 \(not an item requirement\)<\/dd>/);
  assert.match(level35Html, /<dt>Class proficiency<\/dt><dd>Mail proficiency from level 40<\/dd>/);
  assert.match(level35Html, /data-gear-group="unknown"/);
  assert.ok(allianceEnhancement35.items.some(item => item.id === 'shaman-therazanes-touch') === false, 'caster off-hand is not recommended for Enhancement');
  const enhancement60 = companion.getCompanionPanel({ classId: 'shaman', specializationId: 'enhancement', level: 60, faction: 'Alliance', tab: 'gear' }, guideData).gearGuide;
  assert.ok(enhancement60.items.some(item => item.id === 'shaman-guidance-of-ursoc'));
  assert.ok(enhancement60.items.some(item => item.id === 'shaman-bigger-rock-on-bigger-stick'));
  const elemental60 = companion.getCompanionPanel({ classId: 'shaman', specializationId: 'elemental', level: 60, faction: 'Horde', tab: 'gear' }, guideData).gearGuide;
  assert.ok(elemental60.items.some(item => item.id === 'shaman-royal-seal-eldrethalas'));
  assert.ok(elemental60.items.some(item => item.id === 'shaman-therazanes-touch'));
  const caster60Html = companion.renderWarriorGearGuide(elemental60, 60, 'all', escape);
  assert.match(caster60Html, /Royal Seal of Eldre&#39;Thalas/);
  assert.match(caster60Html, /Related quest/);
  assert.match(caster60Html, /#game\/world-of-warcraft\/dungeons\/blackmaw-hold/);
  for (const item of gear.items.filter(entry => entry.id === 'shaman-brewers-bracers')) {
    assert.equal(item.availabilityLevel, 40, 'Shaman mail proficiency gates its use even though the quest opens earlier');
    assert.equal(item.requiredLevel, null, 'proficiency does not become an invented item requirement');
    assert.match(item.proficiencyRequirement, /Mail proficiency from level 40/);
  }
  assert.ok(gear.items.filter(item => item.category === 'weapon').every(item => ['Two-Hand', 'Main Hand', 'Off Hand'].includes(item.slot)), 'weapon records use Shaman-supported equipment forms');

  const noEquipment = companion.getCompanionPanel({ classId: 'shaman', specializationId: 'elemental', level: 30, faction: 'Alliance', tab: 'gear' }, { classRecord: shaman }).gearGuide;
  const noEquipmentHtml = companion.renderWarriorGearGuide(noEquipment, 30, 'all', escape);
  assert.match(noEquipmentHtml, /Verified Shaman equipment data is not loaded|No verified Elemental Shaman item recommendations/);
  assert.match(noEquipmentHtml, /No verified Elemental Shaman item recommendations match Alliance/);
});

test('Shaman guide UI renders every tab for all specializations and requested level milestones', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shaman = wowPack.classes.find(record => record.id === 'shaman');
  const guideData = {
    classRecord: shaman,
    shamanGuide: wowPack.shamanGuide,
    shamanEquipment: wowPack.shamanEquipment,
    shamanLeveling: wowPack.shamanLeveling,
    shamanCombat: wowPack.shamanCombat,
    shamanProfessions: wowPack.shamanProfessions,
    raceCombinations: wowPack.raceCombinations,
    talentClass: wowClientData.classes.find(record => record.id === 'shaman'),
    combatCatalog: wowClientData,
    dungeons: wowPack.dungeons,
    dungeonIndex: wowPack.warriorLeveling.dungeons,
    dungeonPreparation: dungeonPrepData
  };
  const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'];
  const expectedContent = {
    overview: 'wow-shaman-overview', stats: 'wow-stats-guide', talents: 'wow-companion-tree',
    combat: 'wow-shaman-combat', gear: 'wow-shaman-gear-guide', leveling: 'data-warrior-leveling-guide',
    dungeons: 'wow-warrior-dungeons', professions: 'data-warrior-professions', 'gold-farming': 'wow-gold-farming'
  };
  for (const level of [1, 10, 15, 17, 35, 38, 39, 59, 60]) for (const specializationId of ['elemental', 'enhancement', 'restoration']) for (const tab of tabs) {
    const storage = { getItem(key) {
      return key.endsWith(`:shaman:${specializationId}`)
        ? JSON.stringify({ level, faction: 'Alliance', specializationId, tab }) : null;
    } };
    const html = module.renderLevelingCompanion({ classId: 'shaman', currentLevel: level, selectedSpecialization: specializationId, guideData, storage });
    assert.ok(html.includes('wow-shaman-companion'), 'Shaman receives its presentation scope');
    assert.ok(html.includes(`data-companion-tab="${tab}"`), `${tab} remains in the tab navigation`);
    assert.ok(html.includes(expectedContent[tab]), `${specializationId} renders ${tab} at level ${level}`);
    assert.match(html, new RegExp(`<input[^>]*value="${level}"[^>]*data-companion-level-input`), `${specializationId} slider displays level ${level}`);
    assert.ok(html.includes(`<output data-companion-level>${level}</output>`), `${specializationId} level output displays ${level}`);
    assert.ok(html.includes(`data-companion-level-step="-1"${level === 1 ? ' disabled' : ''}`), `${specializationId} Previous boundary is correct at ${level}`);
    assert.ok(html.includes(`data-companion-level-step="1"${level === 60 ? ' disabled' : ''}`), `${specializationId} Next boundary is correct at ${level}`);
  }
  const warrior = module.renderLevelingCompanion({ classId: 'warrior', guideData: { classRecord: wowPack.classes.find(record => record.id === 'warrior') } });
  assert.doesNotMatch(warrior, /wow-shaman-companion/, 'Shaman presentation overrides do not affect Warrior markup');
  assert.match(portalStyles, /\.wow-shaman-companion \.wow-companion-panel \{ color:#d3dee7; font-size:\.96rem; line-height:1\.58; \}/);
  assert.match(portalStyles, /\.wow-shaman-companion \.wow-companion-tree-name \{ font-size:\.68rem; line-height:1\.3; \}/);
  assert.match(portalStyles, /@media\(max-width:760px\) \{[\s\S]*?\.wow-shaman-companion \.wow-warrior-profession-combinations \{ grid-template-columns:1fr; \}/);
  assert.match(portalStyles, /\.wow-shaman-companion :is\([\s\S]*?\.wow-warrior-leveling-details > summary\):focus-visible/, 'Shaman expandable sections have visible keyboard focus');
  assert.match(portalStyles, /@media\(max-width:760px\) \{[\s\S]*?\.wow-class-guide \.wow-leveling-companion\[data-guide-design-standard="universal"\] \.wow-stat-row \{ grid-template-columns:2\.35rem minmax\(0,1fr\);/,
    'every shared guide, including Shaman, uses the responsive Stats row layout');
  assert.match(portalStyles, /\.wow-shaman-guide \.wow-companion-tabs \[role="tab"\]\[aria-selected="true"\]/, 'active tabs are visible');
  assert.match(portalStyles, /\.wow-class-guide \.wow-companion-level-stepper button \{ min-height:40px; padding:\.4rem \.75rem; border:1px solid #68563d; border-radius:4px; color:#e7d3ad; background:linear-gradient\(180deg,#1c2b39,#142231\);/, 'Shaman and Warrior use the same level button styling');
});

test('Shaman initial and interactive renders share ready data and preserve first-click tab content', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shaman = wowPack.classes.find(record => record.id === 'shaman');
  const guideData = companion.buildShamanGuideData({
    classRecord: shaman,
    wowData: wowPack,
    clientData: wowClientData,
    dungeonPreparation: dungeonPrepData
  });
  assert.ok(guideData.shamanCombat && guideData.shamanProfessions, 'the shared guide projection includes both first-click data sources');
  assert.equal(guideData.shamanCombatStatus, 'ready');
  assert.equal(guideData.shamanProfessionsStatus, 'ready');
  const wowPageModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const previousStorage = h.context.localStorage;
  const renderInitialPage = tab => {
    h.context.localStorage = { getItem: key => key === 'bm-wow-leveling-companion-v1:shaman:elemental'
      ? JSON.stringify({ level: 35, faction: 'Alliance', tab, specializationId: 'elemental' }) : null };
    return wowPageModule.renderWowPage(h.app.readRoute('#game/world-of-warcraft/classes/shaman'), wowPack, String, null,
      { classId: 'shaman', currentLevel: 35, specializationId: 'elemental' }, {}, wowClientData, wowGuidedData, dungeonPrepData);
  };
  try {
    assert.match(renderInitialPage('professions'), /data-warrior-professions data-specialization="elemental"/);
    assert.match(renderInitialPage('combat'), /data-shaman-combat data-combat-level="35" data-combat-specialization="elemental"/);
  } finally {
    h.context.localStorage = previousStorage;
  }

  const storageValues = new Map();
  const storage = { getItem: key => storageValues.get(key) || null, setItem: (key, value) => storageValues.set(key, value) };
  const listeners = {};
  const attributes = new Map();
  const levelInput = { value: '35', matches: selector => selector === '[data-companion-level-input]', setAttribute: (key, value) => attributes.set(key, value) };
  const levelOutput = { value: '35', textContent: '35' };
  const levelBadge = { textContent: 'Level 35' };
  const specialization = { value: 'elemental', matches: selector => selector === '[data-companion-spec]' };
  const panel = { innerHTML: '', setAttribute: (key, value) => attributes.set(key, value), querySelectorAll: () => [] };
  const status = { textContent: '' };
  const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'].map(tab => ({
    dataset: { companionTab: tab },
    setAttribute(key, value) { this[key] = value; },
    focus() { this.focused = true; }
  }));
  const step = direction => ({ dataset: { companionLevelStep: String(direction) }, disabled: false });
  const previous = step(-1);
  const next = step(1);
  const companionRoot = {
    dataset: {},
    querySelector(selector) { return ({
      '[data-companion-level-input]': levelInput,
      '[data-companion-level]': levelOutput,
      '[data-companion-level-badge]': levelBadge,
      '[data-companion-level-step="-1"]': previous,
      '[data-companion-level-step="1"]': next,
      '[data-companion-spec]': specialization,
      '[data-companion-panel]': panel,
      '[data-companion-status]': status
    })[selector]; },
    querySelectorAll: () => tabs,
    addEventListener(type, handler) { listeners[type] = handler; }
  };
  const engine = {
    builds: wowGuidedData.builds, catalog: wowClientData,
    resolve: h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace.resolveWowGuidedBuild,
    availablePoints: h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace.availableWowTalentPoints
  };
  companion.initializeLevelingCompanion({ querySelector: () => companionRoot }, {
    classId: 'shaman', currentLevel: 35, selectedSpecialization: 'elemental', guideData, progressionEngine: engine, storage
  });
  const click = tabName => listeners.click({ target: { closest: selector => selector === '[data-companion-tab]' ? tabs.find(tab => tab.dataset.companionTab === tabName) : null } });

  click('professions');
  assert.match(panel.innerHTML, /data-warrior-professions data-specialization="elemental"/);
  assert.doesNotMatch(panel.innerHTML, /profession data (?:is )?not loaded/i);
  click('combat');
  assert.match(panel.innerHTML, /data-shaman-combat data-combat-level="35" data-combat-specialization="elemental"/);
  click('talents');
  assert.match(panel.innerHTML, /Elemental talent tree · Level 35/);
  click('professions');
  assert.match(panel.innerHTML, /data-warrior-professions data-specialization="elemental"/);

  click('combat');
  click('professions');
  click('combat');
  assert.match(panel.innerHTML, /data-shaman-combat data-combat-level="35"/);
  listeners.keydown({ target: { closest: selector => selector === '[data-companion-tab]' ? tabs.find(tab => tab.dataset.companionTab === 'combat') : null }, key: 'ArrowRight', preventDefault() {} });
  assert.ok(tabs.find(tab => tab.dataset.companionTab === 'gear').focused, 'arrow navigation moves focus to the adjacent tab');
  assert.match(panel.innerHTML, /Enhancement · Weapons &amp; Gear|Elemental · Weapons &amp; Gear/);
  click('professions');
  specialization.value = 'enhancement';
  listeners.change({ target: specialization });
  click('combat');
  assert.match(panel.innerHTML, /data-shaman-combat data-combat-level="35" data-combat-specialization="enhancement"/);
  levelInput.value = '60';
  listeners.input({ target: levelInput });
  assert.match(panel.innerHTML, /data-shaman-combat data-combat-level="60" data-combat-specialization="enhancement"/);
  click('professions');
  assert.match(companion.renderLevelingCompanion({
    classId: 'shaman', currentLevel: 1, selectedSpecialization: 'elemental', guideData,
    storage, progressionEngine: engine
  }), /data-warrior-professions data-specialization="enhancement"/);

  for (const [statusName, expected] of [['loading', /Shaman profession data is loading/], ['error', /Shaman profession data could not be loaded/]]) {
    const unavailableData = companion.buildShamanGuideData({ classRecord: shaman, wowData: {}, loadStatus: statusName });
    assert.match(companion.renderLevelingCompanion({
      classId: 'shaman', currentLevel: 35, selectedSpecialization: 'elemental', guideData: unavailableData,
      storage: { getItem: () => JSON.stringify({ level: 35, specializationId: 'elemental', tab: 'professions' }) }
    }), expected);
    assert.match(companion.renderLevelingCompanion({
      classId: 'shaman', currentLevel: 35, selectedSpecialization: 'elemental', guideData: unavailableData,
      storage: { getItem: () => JSON.stringify({ level: 35, specializationId: 'elemental', tab: 'combat' }) }
    }), statusName === 'loading' ? /Combat and totem data is loading/ : /Combat and totem data could not be loaded/);
    if (statusName === 'loading') {
      Object.assign(unavailableData, guideData, { shamanCombatStatus: 'ready', shamanProfessionsStatus: 'ready' });
      const arrived = companion.renderLevelingCompanion({
        classId: 'shaman', currentLevel: 35, selectedSpecialization: 'elemental', guideData: unavailableData,
        storage: { getItem: () => JSON.stringify({ level: 35, specializationId: 'elemental', tab: 'professions' }) }
      });
      assert.match(arrived, /data-warrior-professions data-specialization="elemental"/, 'the panel renders its records after loaded data is supplied and the UI rerenders');
    }
  }
  const emptyProfessions = { ...guideData, shamanProfessions: { combinations: [] }, shamanProfessionsStatus: 'ready' };
  assert.match(companion.renderLevelingCompanion({
    classId: 'shaman', currentLevel: 35, selectedSpecialization: 'elemental', guideData: emptyProfessions,
    storage: { getItem: () => JSON.stringify({ level: 35, specializationId: 'elemental', tab: 'professions' }) }
  }), /No verified Shaman profession pairings are recorded/);
});

test('Shaman combat and totem guidance filters abilities, quest gates and ranks by specialization and level', async () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shaman = wowPack.classes.find(record => record.id === 'shaman');
  const talentClass = wowClientData.classes.find(record => record.id === 'shaman');
  const guideData = {
    classRecord: shaman,
    talentClass,
    shamanCombat: wowPack.shamanCombat,
    combatCatalog: wowClientData
  };
  const engine = {
    builds: wowGuidedData.builds,
    catalog: wowClientData,
    resolve: h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace.resolveWowGuidedBuild
  };
  const records = new Map(wowPack.shamanCombat.sources.map(source => [source.id, source]));
  const sourceIds = new Set(records.keys());
  assert.ok(records.has('wowhead-forever-spell-data'), 'the canonical Shaman spell-icon source remains attributed');
  assert.ok(wowPack.shamanCombat.totems.length >= 12);
  for (const totem of wowPack.shamanCombat.totems) {
    assert.ok(totem.sourceIds.every(id => records.has(id)), `${totem.name} keeps source attribution in the data`);
    assert.ok(totem.iconToken && totem.icon, `${totem.name} has an explicit Shaman icon mapping`);
    assert.equal(totem.icon, `assets/images/wow-forever/icons/${totem.iconToken}.jpg`, `${totem.name} uses its exact local spell icon`);
    const bytes = await readFile(resolve(root, 'dist', totem.icon));
    assert.ok(bytes[0] === 0xff && bytes[1] === 0xd8, `${totem.name} image is a local JPEG`);
  }
  for (const [name, icon] of Object.entries(wowPack.shamanCombat.abilityIcons)) {
    assert.ok(icon.token && icon.url, `${name} has an explicit Shaman spell icon mapping`);
    assert.equal(icon.url, `assets/images/wow-forever/icons/${icon.token}.jpg`, `${name} uses its exact local spell icon`);
    const bytes = await readFile(resolve(root, 'dist', icon.url));
    assert.ok(bytes[0] === 0xff && bytes[1] === 0xd8, `${name} image is a local JPEG`);
  }

  for (const specializationId of ['elemental', 'enhancement', 'restoration']) for (const level of [10, 15, 17, 30, 35, 38, 60]) {
    const state = { classId: 'shaman', specializationId, level, faction: 'Alliance', tab: 'combat' };
    const panel = companion.getCompanionPanel(state, guideData, engine);
    const combat = panel.shamanCombatGuide;
    assert.ok(combat, `${specializationId} combat guide renders at ${level}`);
    assert.match(panel.heading, new RegExp(`${specializationId}.*Level ${level}`, 'i'));
    assert.equal(combat.specializationId, specializationId);
    assert.equal(combat.level, level);
    for (const ability of combat.abilities) {
      if (sourceIds.has(ability.name)) continue;
      assert.ok(ability.icon && ability.iconToken, `${ability.name} has an authentic mapped spell or talent icon`);
      assert.match(ability.icon, /^assets\/images\/wow-forever\/icons\//, `${ability.name} uses a local icon URL`);
      assert.ok((await readFile(resolve(root, 'dist', ability.icon))).length > 0, `${ability.name} local icon file exists`);
    }
    assert.ok(combat.singleTarget.every(step => combat.abilities.find(item => item.name === step.ability)?.availability === 'available'));
    assert.ok(combat.multipleEnemies.every(step => combat.abilities.find(item => item.name === step.ability)?.availability === 'available'));
    assert.ok(combat.defensive.every(step => combat.abilities.find(item => item.name === step.ability)?.availability === 'available'));
    assert.equal(combat.totems.every(totem => totem.ability.unlockLevel <= level), true, 'current totem cards never show a spell above the selected level');
    assert.ok(combat.upcomingTotems.every(totem => totem.ability.unlockLevel > level || totem.ability.unlockLevel == null));

    const storageValues = new Map();
    const storage = { getItem: key => storageValues.get(key) || null, setItem: (key, value) => storageValues.set(key, value) };
    const savedState = JSON.stringify({ classId: 'shaman', specializationId, level, faction: 'Alliance', tab: 'combat' });
    storage.setItem(`bm-wow-leveling-companion-v1:shaman:${specializationId}`, savedState);
    storage.setItem('bm-wow-leveling-companion-v1:shaman', savedState);
    const html = companion.renderLevelingCompanion({ classId: 'shaman', selectedSpecialization: specializationId, currentLevel: level, guideData, progressionEngine: engine, storage });
    assert.match(html, new RegExp(`data-combat-level="${level}" data-combat-specialization="${specializationId}"`));
    assert.match(html, /Ability details/);
    assert.match(html, /Before a Fight/);
    assert.match(html, /Mana Management/);
    assert.match(html, /Single Target/);
    assert.match(html, /Multiple Targets/);
    assert.match(html, /Defensive &amp; Utility/);
    assert.match(html, /wow-shaman-combat-status/);
    assert.match(html, /wow-shaman-combat-rank/);
    assert.match(html, /wow-shaman-combat-when/);
    assert.doesNotMatch(html, /<strong>[^<]+<\/strong>(?:Available|Upcoming|Quest required)/, 'ability name and status are separate elements');
    assert.match(html, /wow-shaman-totem-meta/);
    assert.match(html, /wow-shaman-totem-effect/);
    assert.match(html, /Usage, alternatives and requirements/);
    assert.match(html, /Totem Guide/);
    assert.match(html, /data-totem-element="(?:Earth|Fire|Water|Air)"/);
    assert.match(html, /data-shaman-combat-icon[^>]+src=/, 'combat and totem icons use the shared image loading pattern');
    assert.doesNotMatch(html, /Source\s*→|Creator-reported|Verified on \d{4}/);
    for (const totem of combat.totems) assert.ok(html.includes(`src="${totem.icon || totem.ability.icon}"`), `${totem.name} displays its mapped icon at level ${level}`);
  }

  const panelAt = (specializationId, level) => companion.getCompanionPanel({ classId: 'shaman', specializationId, level, faction: 'Horde', tab: 'combat' }, guideData, engine).shamanCombatGuide;
  let switchedState = { classId: 'shaman', specializationId: 'elemental', level: 38, faction: 'Horde', tab: 'combat' };
  const specStorage = { getItem: () => null, setItem() {} };
  for (const specializationId of ['enhancement', 'restoration', 'elemental']) {
    switchedState = companion.changeCompanionSpecialization(switchedState, specializationId, shaman.specializations, specStorage);
    const switchedPanel = companion.getCompanionPanel(switchedState, guideData, engine).shamanCombatGuide;
    assert.equal(switchedState.level, 38, 'specialization changes preserve the selected level');
    assert.equal(switchedPanel.specializationId, specializationId, 'combat priorities update immediately after a specialization change');
  }
  assert.equal(panelAt('elemental', 10).upcoming.find(item => item.name === 'Chain Lightning').unlockLevel, 32);
  assert.ok(panelAt('elemental', 38).multipleEnemies.some(step => step.ability === 'Chain Lightning'));
  assert.equal(panelAt('enhancement', 38).upcoming.find(item => item.name === 'Stormstrike').unlockLevel, 43, 'the guide follows the conservative selected automatic talent route');
  assert.ok(panelAt('enhancement', 60).singleTarget.some(step => step.ability === 'Stormstrike'));
  assert.ok(panelAt('restoration', 38).upcoming.some(item => item.name === 'Chain Heal'));
  assert.ok(panelAt('restoration', 60).multipleEnemies.some(step => step.ability === 'Chain Heal'));

  const missingIconGuide = structuredClone(guideData);
  delete missingIconGuide.shamanCombat.abilityIcons['Lightning Bolt'];
  const missingIconState = JSON.stringify({ classId: 'shaman', specializationId: 'elemental', level: 20, faction: 'Alliance', tab: 'combat' });
  const missingIconValues = new Map([
    ['bm-wow-leveling-companion-v1:shaman:elemental', missingIconState],
    ['bm-wow-leveling-companion-v1:shaman', missingIconState]
  ]);
  const missingIconStorage = { getItem: key => missingIconValues.get(key) || null, setItem() {} };
  const missingIconHtml = companion.renderLevelingCompanion({ classId: 'shaman', selectedSpecialization: 'elemental', currentLevel: 20, guideData: missingIconGuide, progressionEngine: engine, storage: missingIconStorage });
  assert.doesNotMatch(missingIconHtml, /✦|★|⚡/, 'unmapped abilities do not use generic substitute icons');
  assert.match(portalStyles, /\.wow-shaman-companion \.wow-shaman-combat \.wow-warrior-combat-icon img\[hidden\] \{ display:none; \}/, 'a genuinely failed image is hidden without leaving a browser broken-image glyph');
  assert.ok(panelAt('enhancement', 17).totems.some(totem => totem.id === 'searing-totem' && totem.quest === 'Call of Fire'));
  assert.ok(!panelAt('elemental', 17).totems.some(totem => totem.id === 'healing-stream-totem'));
  const airTotemAt30 = panelAt('restoration', 30).totems.find(totem => totem.id === 'grounding-totem');
  assert.equal(airTotemAt30.quest, 'Call of Air');
  assert.equal(airTotemAt30.ability.availability, 'quest-required', 'level alone does not imply that the Air Totem quest was completed');
  const completionValues = new Map();
  const completionStorage = { getItem: key => completionValues.get(key) || null, setItem: (key, value) => completionValues.set(key, String(value)) };
  completionStorage.setItem('bm-wow-leveling-companion-v1:shaman:enhancement', JSON.stringify({ level: 20, faction: 'Horde', tab: 'combat', specializationId: 'enhancement' }));
  completionStorage.setItem('bm-shaman-leveling-checklist-v1', JSON.stringify(['shaman-quest-call-of-fire']));
  const completionHtml = companion.renderLevelingCompanion({ classId: 'shaman', selectedSpecialization: 'enhancement', currentLevel: 20, guideData, progressionEngine: engine, storage: completionStorage });
  assert.match(completionHtml, /data-quest-completed="true"[\s\S]*?class="wow-shaman-totem-quest-status">Quest completion marked complete[\s\S]*?class="wow-shaman-totem-level-status">Level 10 eligibility met/);
  assert.match(completionHtml, /data-quest-completed="false"[\s\S]*?class="wow-shaman-totem-quest-status">Quest not marked complete[\s\S]*?class="wow-shaman-totem-level-status">Level 20 eligibility met/);
  const restoAt30 = panelAt('restoration', 30);
  assert.ok(restoAt30.totems.some(totem => totem.id === 'mana-tide-totem' && totem.ability.talentId), 'Mana Tide appears only through the selected Restoration talent route');
  assert.match(portalStyles, /\.wow-shaman-totem-grid\s*\{\s*display:grid;\s*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(portalStyles, /@media\(max-width:760px\)[\s\S]*?\.wow-shaman-totem-grid\s*\{\s*grid-template-columns:1fr/);
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-shaman-combat-grid \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/, 'desktop combat priorities use both columns');
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-shaman-combat \{ display:grid; width:100%; min-width:0;/, 'the combat guide uses its available width without a forced minimum');
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-shaman-combat \.wow-warrior-combat-step \{[^}]*min-width:0;/);
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-shaman-combat \.wow-warrior-combat-ability-line > strong \{[^}]*overflow-wrap:anywhere;/);
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-shaman-combat \.wow-warrior-combat-icon \{ width:3\.1rem; height:3\.1rem;/, 'spell icons render at 50px on wide screens');
  assert.match(portalStyles, /@media\(max-width:760px\) \{\s*\.wow-leveling-companion \.wow-shaman-combat-grid,.wow-shaman-companion \.wow-shaman-totem-grid \{ grid-template-columns:1fr; \}/, 'combat and totem cards collapse to one column on mobile');
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-shaman-combat-when \{[^}]*font-size:1rem; line-height:1\.55;/, 'combat explanation text meets the body size target');
});

test('Shaman automatic builds render 10, 17, 38 and 60 point snapshots, then refund ranks at level 15', () => {
  const route = '#game/world-of-warcraft/classes/shaman';
  const builds = ['elemental', 'enhancement', 'restoration'];
  const levels = [10, 17, 38, 60];
  const keys = [...builds.map(spec => `bm-wow-leveling-companion-v1:shaman:${spec}`), 'bm-wow-leveling-companion-v1:shaman'];
  const saved = new Map(keys.map(key => [key, h.storedValues.get(key)]));
  try {
    for (const specializationId of builds) for (const level of levels) {
      const key = `bm-wow-leveling-companion-v1:shaman:${specializationId}`;
      const state = JSON.stringify({ classId: 'shaman', level, faction: 'Alliance', tab: 'talents', specializationId });
      h.storedValues.set(key, state);
      h.storedValues.set('bm-wow-leveling-companion-v1:shaman', state);
      const html = h.app.renderPage(h.app.readRoute(route));
      const points = level - 9;
      assert.ok(html.includes(`${points} / ${points}`), `${specializationId} level ${level} displays the full point budget`);
      assert.ok(html.includes(`${specializationId[0].toUpperCase()}${specializationId.slice(1)} talent tree · Level ${level}`));
      assert.equal((html.match(/class="wow-companion-tree(?: is-primary| is-secondary) tree-(?:elemental|enhancement|restoration)"/g) || []).length, 3);
      assert.match(html, /class="wow-companion-tree-node is-spent/);
      assert.match(html, /rank \d+ of \d+/);
    }
    for (const specializationId of builds) {
      const key = `bm-wow-leveling-companion-v1:shaman:${specializationId}`;
      const state = JSON.stringify({ classId: 'shaman', level: 15, faction: 'Alliance', tab: 'talents', specializationId });
      h.storedValues.set(key, state);
      h.storedValues.set('bm-wow-leveling-companion-v1:shaman', state);
      const html = h.app.renderPage(h.app.readRoute(route));
      const rankLabels = [...html.matchAll(/<strong>(\d+)\/\d+<\/strong>/g)];
      assert.ok(html.includes('6 / 6'), `${specializationId} level 15 spends the six-point budget`);
      assert.ok(html.includes(`${specializationId[0].toUpperCase()}${specializationId.slice(1)} talent tree · Level 15`));
      assert.equal(rankLabels.reduce((sum, [, rank]) => sum + Number(rank), 0), 6, `${specializationId} drops all ranks above the level 15 budget`);
      assert.equal((html.match(/class="wow-companion-tree(?: is-primary| is-secondary) tree-(?:elemental|enhancement|restoration)"/g) || []).length, 3);
    }
    const enhancement = wowGuidedData.builds.find(build => build.classId === 'shaman' && build.specializationId === 'enhancement');
    const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
    const at60 = wowModule.resolveWowGuidedBuild(enhancement, wowClientData, 60);
    const at15 = wowModule.resolveWowGuidedBuild(enhancement, wowClientData, 15);
    assert.equal(at60.total, 51);
    assert.equal(at15.total, 6, 'reducing from level 60 to 15 removes every rank beyond the new budget');
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) h.storedValues.delete(key);
      else h.storedValues.set(key, value);
    }
  }
});

test('WoW class shortcuts retain local icons and guide links when the optional client catalog is unavailable', async () => {
  const local = await harness(null, 'available', ['world-of-warcraft-forever-client-data.json']);
  const landing = local.app.renderPage(local.app.readRoute('#game/world-of-warcraft'));
  const shortcuts = landing.match(/<nav class="wow-home-class-shortcuts"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(shortcuts);
  for (const record of wowPack.classes) {
    assert.ok(shortcuts.includes(`href="#game/world-of-warcraft/classes/${record.id}"`));
    assert.ok(shortcuts.includes(`src="${wowArtwork.classEmblems[record.id].src}"`));
  }
});

test('WoW: Forever landing, categories, nine classes, zones, and tier lists have working routes', async () => {
  const route = h.app.readRoute;
  const render = h.app.renderPage;
  assert.equal(route('#game/world-of-warcraft').view, 'wow-home');
  const landing = render(route('#game/world-of-warcraft'));
  const homeArt = wowArtwork.records.find(record => record.id === 'wow-forever:homepage:featured');
  assert.ok(homeArt, 'WoW landing hero artwork is registered locally');
  assert.ok(await readFile(resolve(root, 'dist', homeArt.src)));
  assert.ok(homeArt.src === 'assets/images/wow-forever/wow-forever-banner.png', 'landing artwork points at the supplied local image');
  assert.equal(homeArt.usageStatus, 'User-provided; redistribution rights unverified.');
  assert.ok(landing.includes(`<img src="${homeArt.src}" alt="${homeArt.alt}" width="860" height="484"`), 'landing renders the image at its native aspect ratio');
  const heroStyles = await readFile(resolve(root, 'dist/css/portal.css'), 'utf8');
  assert.ok(heroStyles.includes('.wow-home-hero-art img { display:block; visibility:visible; width:100%; height:100%; object-fit:contain; }'));
  assert.ok(landing.includes('<h1 id="page-title" tabindex="-1" class="visually-hidden">World of Warcraft: Forever</h1>'), 'the image supplies the visible branding while the page retains an accessible heading');
  assert.ok(landing.includes('Your adventure across Azeroth starts here.'));
  assert.ok(landing.includes('Continue My Journey'));
  assert.doesNotMatch(landing, /Explore Classes|href="#game\/world-of-warcraft\/classes"|data-directory-visual="classes"/, 'class navigation is provided by the nine shortcuts without duplicate hero or directory links');
  assert.ok(landing.includes('href="#game/world-of-warcraft/my-journey"'), 'Continue My Journey remains a working route');
  assert.ok(!landing.includes('wow-scene') && !landing.includes('wow-moon'), 'old ambient circles are omitted from the landing hero');
  assert.ok(!landing.includes('<nav class="wow-nav"'), 'the redundant in-game navigation row is omitted from the landing page');
  assert.match(landing, /<h2 id="wow-directory-title">Explore WoW: Forever<\/h2>/);
  assert.doesNotMatch(landing, /data-directory-visual="(?:races|talent-planner)"/, 'races and talent navigation are removed only from the landing hub');
  for (const destination of ['leveling', 'dungeons-raids', 'tier-lists']) {
    const target = `#game/world-of-warcraft/${destination}`;
    assert.ok(landing.includes(`href="${target}"`), `landing directory links to ${destination}`);
    assert.notEqual(route(target).view, 'missing', `${destination} route resolves`);
  }
  const destinationCards = [...landing.matchAll(/<a class="wow-home-destination" href="([^"]+)"[\s\S]*?<\/a>/g)];
  assert.deepEqual(destinationCards.map(([, target]) => target), ['leveling', 'dungeons-raids', 'tier-lists'].map(view => `#game/world-of-warcraft/${view}`), 'three guide cards open their existing destinations');
  for (const [, target] of destinationCards) assert.notEqual(route(target).view, 'missing', `${target} resolves`);
  assert.equal((landing.match(/class="wow-home-destination-action">Explore Guides/g) || []).length, 3, 'each card has a visible Explore Guides action');
  assert.ok(!landing.includes('wow-home-destination-number'), 'guide cards have no generic numbered labels');
  const classOverview = render(route('#game/world-of-warcraft/classes'));
  assert.ok(classOverview.includes('<nav class="wow-nav"'), 'other WoW pages retain their navigation row');
  assert.ok(!classOverview.includes('wow-banner-art'), 'landing artwork is scoped to the WoW landing hero');
  const classCardArt = wowArtwork.records.filter(record => record.kind === 'class-card');
  assert.equal(classCardArt.length, 9, 'each documented class has dedicated overview art');
  for (const item of wowPack.classes) {
    const cardArt = classCardArt.find(record => record.classId === item.id);
    assert.ok(cardArt, `missing overview artwork for ${item.name}`);
    assert.ok(classOverview.includes(cardArt.src), `${item.name} card uses its local illustration`);
    assert.ok(classOverview.includes(`href="#game/world-of-warcraft/classes/${item.id}"`));
    assert.ok(await readFile(resolve(root, 'dist', cardArt.src)));
  }
  assert.equal((classOverview.match(/class="wow-class-card-emblem"/g) || []).length, 9);
  assert.equal((classOverview.match(/class="wow-class-card-copy"/g) || []).length, 9);
  const raceOverview = render(route('#game/world-of-warcraft/races'));
  assert.equal((raceOverview.match(/data-wow-race-card/g) || []).length, 10);
  assert.ok(raceOverview.includes('data-wow-race-faction') && raceOverview.includes('data-wow-race-class'));
  for (const race of wowClientData.races) {
    const portrait = wowArtwork.racePortraits[race.id];
    assert.ok(portrait, `missing portrait mapping for ${race.name}`);
    assert.ok(raceOverview.includes(portrait.src), `${race.name} uses its local portrait`);
    assert.ok(raceOverview.includes(`data-faction="${race.faction}"`), `${race.name} retains its faction filter value`);
    assert.ok(raceOverview.includes(`data-classes="${race.classes.map(name => name.toLowerCase()).join(' ')}"`), `${race.name} retains its compatibility filter values`);
    assert.ok(await readFile(resolve(root, 'dist', portrait.src)));
  }
  for (const item of wowPack.classes) {
    const classRoute = route(`#game/world-of-warcraft/classes/${item.id}`);
    assert.equal(classRoute.view, 'wow-class', item.id);
    const classHtml = render(classRoute);
    assert.ok(classHtml.includes(['warrior', 'shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(item.id) ? `<h1 id="page-title" tabindex="-1">${item.name}</h1>` : `<h2>${item.name}</h2>`));
    if (item.id === 'shaman') {
      assert.ok(classHtml.includes('data-shaman-guide'));
      assert.ok(classHtml.includes('Totems, Mana and group play'));
      assert.doesNotMatch(classHtml, /Beginner traps|Where to quest/);
    } else if (item.id === 'mage') {
      assert.ok(classHtml.includes('data-mage-guide'));
      assert.ok(classHtml.includes(item.starterGuide.specialization));
      assert.ok(classHtml.includes(item.starterGuide.reason));
      assert.doesNotMatch(classHtml, /Starting your journey|Where to quest/);
    } else if (item.id === 'paladin') {
      assert.ok(classHtml.includes('data-paladin-guide'));
      assert.equal((classHtml.match(/data-paladin-spec-tab=/g) || []).length, 3);
      assert.ok(classHtml.includes('Alliance: Human, Dwarf') && classHtml.includes('Horde: Undead'));
    } else if (item.id === 'hunter') {
      assert.ok(classHtml.includes('data-hunter-guide'));
      assert.equal((classHtml.match(/data-hunter-spec-tab=/g) || []).length, 3);
      assert.doesNotMatch(classHtml, /Warrior Quick Start|Shaman Guide|Arcane spell damage/);
    } else if (item.id === 'rogue') {
      assert.ok(classHtml.includes('data-rogue-guide'));
      assert.equal((classHtml.match(/data-rogue-spec-tab=/g) || []).length, 3);
      assert.equal((classHtml.match(/data-companion-tab=/g) || []).length, 9);
    } else {
      assert.ok(classHtml.includes('Starting your journey'));
      assert.ok(classHtml.includes(item.starterGuide.specialization));
      assert.ok(classHtml.includes(item.starterGuide.reason));
      assert.ok(classHtml.includes('Quick combat reference'));
    }
    if (!['shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(item.id)) {
      assert.ok(classHtml.includes('Beginner traps'));
      assert.ok(classHtml.includes('Where to quest'));
    }
    assert.ok(wowPack.sources.some(source => source.id === item.starterGuide.sourceId), 'starter guide retains its source record');
    assert.ok(!classHtml.includes(wowPack.sources.find(source => source.id === item.starterGuide.sourceId).url), 'class card does not repeat its source URL');
    if (!['warrior', 'shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(item.id)) assert.ok(classHtml.includes('Original BM Gaming Wiki illustration'));
    const art = wowArtwork.records.find(record => record.classId === item.id);
    assert.ok(art, `missing local class illustration for ${item.id}`);
    const svg = await readFile(resolve(root, 'dist', art.src), 'utf8');
    assert.ok(svg.includes('<svg') && svg.includes('BM Gaming Wiki'));
    assert.ok(art.alt.includes('not official') && art.usage.includes('no Blizzard assets'));
    if (item.id === 'shaman') assert.ok(classHtml.includes('Playable races by faction'));
    else if (item.id === 'mage') assert.ok(classHtml.includes('Mage guide foundation'));
    else if (item.id === 'paladin') assert.ok(classHtml.includes('Playable races by faction'));
    else if (item.id === 'hunter') assert.ok(classHtml.includes('Hunter Guide'));
    else if (item.id === 'rogue') assert.ok(classHtml.includes('rogue-companion-tab-overview'));
    else {
      assert.ok(item.starterGuide.talentPriorities.every(name => classHtml.includes(name)));
      assert.equal(item.starterGuide.levelingBands.length, 3, `${item.id} has three early leveling bands`);
      for (const band of item.starterGuide.levelingBands) assert.ok(classHtml.includes(band.range));
      assert.ok(classHtml.includes('Race and faction options'));
    }
    assert.ok(wowPack.sources.some(source => source.id === item.sourceId && source.title), 'class guide retains source attribution data');
    for (const specialization of item.specializations) {
      const href = `#game/world-of-warcraft/builds/${item.id}/${specialization.id}`;
      if (item.id === 'warrior') assert.ok(classHtml.includes(`data-warrior-spec-tab="${specialization.id}"`));
      else if (item.id === 'shaman') assert.ok(classHtml.includes(`data-shaman-spec-tab="${specialization.id}"`));
      else if (item.id === 'mage') assert.ok(classHtml.includes(`data-mage-spec-tab="${specialization.id}"`));
      else if (item.id === 'hunter') assert.ok(classHtml.includes(`data-hunter-spec-tab="${specialization.id}"`));
      else {
        assert.ok(classHtml.includes(href));
        assert.equal(route(href).view, 'wow-build-detail');
      }
    }
  }
  assert.equal(wowPack.classes.length, 9);
  for (const item of wowPack.classes) {
    const levelingSource = wowPack.sources.find(source => source.id === item.starterGuide.sourceId);
    assert.ok(levelingSource?.url.includes('/wow-forever/'), `non-Forever source for ${item.id}`);
    assert.equal(levelingSource.gameVersion, 'World of Warcraft: Forever');
    assert.ok(item.starterGuide.confidence && item.starterGuide.classMilestones && item.starterGuide.gear);
  }
  assert.equal(route('#game/world-of-warcraft/classes/nonexistent').view, 'missing');
  assert.ok(render(route('#game/world-of-warcraft/leveling')).includes('Zephras Isle'));
  assert.ok(render(route('#game/world-of-warcraft/leveling')).includes('Skyborne characters'));
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const zephras = wowPack.zones.find(zone => zone.id === 'zephras-isle');
  const riverglades = wowPack.zones.find(zone => zone.id === 'riverglades');
  assert.equal(wowModule.matchesWowZoneFilters(zephras, 'Alliance', 8), true);
  assert.equal(wowModule.matchesWowZoneFilters(zephras, 'Horde', 20), false);
  assert.equal(wowModule.matchesWowZoneFilters(riverglades, 'Alliance', 60), true, 'unknown ranges remain visible');
  const memoryStorage = new Map();
  const storage = { getItem: key => memoryStorage.get(key) ?? null, setItem: (key, value) => memoryStorage.set(key, String(value)), removeItem: key => memoryStorage.delete(key) };
  const shamanProfile = { characterName: 'Mira', faction: 'Horde', race: 'Tauren', classId: 'shaman', specializationId: 'enhancement', currentLevel: 17, playstyle: 'solo-leveling', currentZone: 'the-barrens' };
  assert.equal(wowModule.saveWowProfile(shamanProfile, storage), true);
  assert.deepEqual(JSON.parse(JSON.stringify(wowModule.loadWowProfile(storage))), { ...shamanProfile, talentBuildId: '' });
  assert.equal(wowModule.saveWowProfile({ ...shamanProfile, currentLevel: 61 }, storage), false);
  assert.deepEqual(JSON.parse(JSON.stringify(wowModule.loadWowProfile({ getItem() { throw new Error('blocked'); } }))), {});
  const checks = { 'shaman:call-fire': true };
  assert.equal(wowModule.saveWowGuideProgress(checks, storage), true);
  assert.deepEqual(JSON.parse(JSON.stringify(wowModule.loadWowGuideProgress(storage))), checks);
  assert.equal(wowModule.saveWowGuideProgress(checks, { setItem() { throw new Error('blocked'); } }), false);
  const dungeonSelection = wowModule.getWowDungeonSuggestions(wowPack.dungeons, 14);
  assert.deepEqual(dungeonSelection.current.map(item => item.id), ['hall-of-thanes']);
  assert.equal(wowModule.getWowDungeonSuggestions(wowPack.dungeons, 1).upcoming[0].id, 'hall-of-thanes');
  const personalized = wowModule.renderWowPage({ view: 'wow-journey' }, wowPack, String, wowArtwork, shamanProfile, checks);
  assert.ok(personalized.includes('Mira') && personalized.includes('Level 17'));
  assert.ok(personalized.includes('Call of Fire') && personalized.includes('Tauren'));
  assert.ok(personalized.includes('Hall of Thanes') && personalized.includes('Reset checklist'));
  assert.ok(personalized.includes('data-wow-progress-id="shaman:call-fire" checked'));
  const fallbackJourney = wowModule.renderWowPage({ view: 'wow-journey' }, wowPack, String, null, shamanProfile);
  assert.ok(fallbackJourney.includes('wow-class-art-fallback'));
  assert.ok(render(route('#game/world-of-warcraft/tier-lists')).includes('Rankings under review'));
  assert.equal(route('#game/world-of-warcraft/build-finder').view, 'wow-build-finder');
  const finderModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const tankPaths = finderModule.renderWowBuildResults(wowPack, { classId: 'warrior', playstyle: 'dungeon-tank', specialization: 'all' }, String);
  assert.ok(tankPaths.includes('Protection'));
  assert.ok(!tankPaths.includes('Fury'));
  assert.ok(tankPaths.includes('not complete talent builds'));
  const soloPaths = finderModule.renderWowBuildResults(wowPack, { classId: 'warrior', playstyle: 'solo-leveling', level: '18', specialization: 'all', faction: 'Alliance' }, String);
  assert.ok(soloPaths.includes('Arms'));
  assert.ok(soloPaths.includes('No evidence-backed build mapping'));
  assert.ok(soloPaths.includes('At level 18'));
  assert.ok(soloPaths.includes('Human, Dwarf, Gnome, Night Elf, Skyborne'));
  assert.equal(wowPack.buildProfiles.length, 0, 'no unverified point-by-point builds are presented');
  assert.ok(wowPack.classes.every(item => item.specializations.length === 3 && wowPack.sources.some(source => source.id === item.sourceId)));
  assert.ok(wowPack.talentSystem.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.ok(wowPack.classes.every(item => item.specializations.every(spec => wowPack.sources.some(source => source.id === spec.sourceId))));
  assert.ok(render(route('#game/world-of-warcraft/talent-planner')).includes('data-wow-talent-planner'));
  assert.ok(render(route('#game/world-of-warcraft/talent-planner')).includes('Shaman'), 'the planner has a usable default class selection');
  assert.ok(render(route('#game/world-of-warcraft/dungeons-raids')).includes('Hall of Thanes'));
  assert.ok(render(route('#game/world-of-warcraft/dungeons-raids')).includes('13–18'));
  assert.ok(render(route('#game/world-of-warcraft/dungeons-raids')).includes('Dungeons &amp; Raids') || render(route('#game/world-of-warcraft/dungeons-raids')).includes('Dungeons & Raids'));
  assert.equal(wowPack.dungeons.length, 9);
  assert.ok(wowPack.dungeons.every(dungeon => dungeon.minLevel >= 13 && dungeon.maxLevel <= 60 && wowPack.sources.some(source => source.id === dungeon.sourceId)));
  for (const category of ['gear-professions', 'beginner-guides']) assert.ok(render(route(`#game/world-of-warcraft/${category}`)).includes('Guide in preparation'));
  assert.equal(route('#game/world-of-warcraft/my-journey').view, 'wow-journey');
  const journey = render(route('#game/world-of-warcraft/my-journey'));
  assert.ok(journey.includes('Save my character') && journey.includes('Choose a class, faction and level above'));
  assert.equal(render(route('#game/world-of-warcraft/leveling')).includes('Levels null'), false);
});

test('WoW guide hub uses three distinct supplied illustrations without changing guide destinations', async () => {
  const landing = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft'));
  const cards = [...landing.matchAll(/<a class="wow-home-destination" href="([^"]+)"[\s\S]*?<\/a>/g)];
  assert.equal(cards.length, 3);
  const images = [];
  const expected = [
    ['Leveling Guides', 'Find the best zones and routes for your next adventure.', 'wow-leveling', 'leveling', 'assets/images/wow-forever/guide-leveling-landscape.png', 1024, 831],
    ['Dungeon Guides', 'Prepare for dungeons, complete questlines and discover rewards.', 'wow-dungeons', 'dungeons-raids', 'assets/images/wow-forever/guide-dungeon-entrance.png', 640, 360],
    ['Tier Lists', 'Compare classes, specializations and available recommendations.', 'wow-tier-lists', 'tier-lists', 'assets/images/wow-forever/guide-tier-list-classes.png', 540, 180]
  ];
  let index = 0;
  for (const [card, target] of cards) {
    const [title, description, view, artworkKey, source, width, height] = expected[index++];
    assert.ok(card.includes(`<h3>${title}</h3>`));
    assert.ok(card.includes(`<p>${description}</p>`));
    assert.equal(h.app.readRoute(target).view, view);
    assert.match(card, /class="wow-home-destination-media[^\"]*"[^>]*aria-hidden="true"/, 'the title labels the link while its artwork is decorative');
    assert.equal((card.match(/<img\b/g) || []).length, 1, 'one image per card, without collages');
    assert.ok(card.includes(`src="${source}"`));
    assert.ok(card.includes(`width="${width}" height="${height}"`), 'image attributes preserve the supplied dimensions');
    assert.match(card, /class="wow-home-destination-scene"[^>]*alt=""[^>]*loading="lazy"[^>]*data-home-art-image/);
    assert.match(card, /data-home-art-fallback hidden>Artwork unavailable/);
    const metadata = wowArtwork.guideCards[artworkKey];
    assert.equal(metadata.src, source);
    assert.equal(metadata.originalWidth, width);
    assert.equal(metadata.originalHeight, height);
    assert.match(metadata.provenance, /User-provided illustration/);
    assert.match(metadata.usageStatus, /rights unverified/);
    for (const [, path] of card.matchAll(/<img[^>]*src="([^"]+)"/g)) {
      images.push(path);
      assert.match(path, /^assets\/images\/(home|wow-forever)\/.*\.(png|jpg)$/);
      assert.ok((await readFile(resolve(root, 'dist', path))).length > 0, `${path} exists locally`);
    }
    assert.doesNotMatch(card, /<svg\b|https?:\/\/|<button\b|tabindex="-1"/, 'cards contain no substitute SVG art, hotlinks or nested controls');
    assert.doesNotMatch(card, /wow-home-media-(icons|token|icon)|wow-home-destination-fallback-icon|wow-forever-banner\.png|Eingefügtes Bild \(4\)\.png/, 'placeholder icons, repeated hero artwork and the unused fourth image are absent');
  }
  assert.deepEqual(images, expected.map(([, , , , source]) => source));
  assert.equal(new Set(images).size, 3, 'each visual is unique');
  const portalStyles = await readFile(resolve(root, 'dist/css/portal.css'), 'utf8');
  assert.match(portalStyles, /\.wow-home-destination-media\s*\{[^}]*position:absolute;[^}]*inset:0;[^}]*height:100%/s, 'guide artwork covers the full card behind the caption');
  assert.match(portalStyles, /\.wow-home-destination-scene\s*\{[^}]*object-fit:cover;[^}]*object-position:center/s, 'all supplied scenes use a centered cover crop');
});

test('WoW guide images render when the optional artwork manifest cannot load', async () => {
  const local = await harness(null, 'available', ['world-of-warcraft-forever-artwork.json']);
  const landing = local.app.renderPage(local.app.readRoute('#game/world-of-warcraft'));
  assert.equal((landing.match(/class="wow-home-destination-scene"/g) || []).length, 3);
  for (const filename of ['guide-leveling-landscape.png', 'guide-dungeon-entrance.png', 'guide-tier-list-classes.png']) {
    assert.ok(landing.includes(`src="assets/images/wow-forever/${filename}"`));
  }
  assert.doesNotMatch(landing, /class="wow-home-destination-media is-fallback"/);
});

test('WoW Forever race, class icon, talent planner, storage, and share data stay valid', async () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  assert.equal(wowClientData.classes.length, 9);
  assert.equal(wowClientData.races.length, 10);
  assert.equal(wowClientData.iconAudit.talentRecords, 467);
  assert.equal(wowClientData.iconAudit.talentsWithLocalIcons, 467);
  assert.equal(wowClientData.iconAudit.brokenTalentIconPaths, 0);
  assert.equal(wowClientData.iconAudit.unverifiedTalentRecords, 0);

  const classOverview = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes'));
  assert.equal((classOverview.match(/class="wow-class-card"/g) || []).length, wowPack.classes.length);
  assert.equal((classOverview.match(/class="wow-class-card-art"/g) || []).length, wowPack.classes.length);
  assert.equal((classOverview.match(/class="wow-class-card-emblem"/g) || []).length, wowPack.classes.length);
  assert.ok(classOverview.includes('wow-class-card-copy') && classOverview.includes('wow-class-card-link'));
  const portalStyles = await readFile(resolve(root, 'dist/css/portal.css'), 'utf8');
  assert.match(portalStyles, /\.wow-class-card\s*\{[^}]*grid-template-rows:11\.5rem 1fr/s);
  assert.match(portalStyles, /\.wow-class-card-art\s*>\s*img\s*\{[^}]*object-fit:cover/s);
  assert.match(portalStyles, /\.wow-class-card-icon\s*\{[^}]*width:2\.7rem;[^}]*height:2\.7rem/s);

  for (const classRecord of wowClientData.classes) {
    assert.ok(classRecord.icon, `class emblem missing for ${classRecord.name}`);
    assert.ok(await readFile(resolve(root, 'dist', classRecord.icon)));
    assert.equal(classRecord.trees.length, 3, `${classRecord.name} should have three trees`);
    const detail = h.app.renderPage(h.app.readRoute(`#game/world-of-warcraft/classes/${classRecord.id}`));
    assert.ok(detail.includes(classRecord.icon), `${classRecord.name} class guide should use its emblem`);
    for (const tree of classRecord.trees) {
      assert.ok(tree.talents.length > 0);
      const names = new Set(tree.talents.map(talent => talent.name));
      for (const talent of tree.talents) {
        assert.ok(talent.id && talent.row >= 1 && talent.column >= 1);
        assert.equal(talent.rankEffects.length, talent.maxRank, `${talent.name} rank effects`);
        assert.equal(talent.confirmedRanks.length, talent.maxRank, `${talent.name} confirmed ranks`);
        assert.ok(talent.icon && await readFile(resolve(root, 'dist', talent.icon)), `missing local talent icon ${talent.iconToken}`);
        assert.ok(!talent.prerequisite || names.has(talent.prerequisite), `stale prerequisite ${talent.prerequisite}`);
      }
    }
  }

  const raceCombinations = wowPack.raceCombinations;
  for (const race of wowClientData.races) {
    const baseName = race.name.replace(/ \([^)]*\)$/, '');
    const official = raceCombinations[race.faction]?.[baseName];
    assert.ok(official, `missing official race matrix record ${race.faction} ${baseName}`);
    assert.deepEqual([...race.classes].sort(), [...official].sort(), `${race.name} Forever class access`);
    const route = h.app.readRoute(`#game/world-of-warcraft/races/${race.id}`);
    assert.equal(route.view, 'wow-race');
    const page = h.app.renderPage(route);
    assert.ok(page.includes(race.name) && page.includes('Racial abilities'));
    for (const ability of race.abilities) assert.ok(page.includes(ability.name.replaceAll("'", '&#39;')), `${race.name} racial ability missing from its detail route: ${ability.name}`);
  }
  const racePage = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/races'));
  assert.equal((racePage.match(/data-wow-race-card/g) || []).length, 10);
  const skyborne = wowClientData.races.find(race => race.id === 'skyborne-windshaper');
  assert.equal(skyborne.icon, '', 'unavailable icon has an explicit fallback path');
  assert.ok(h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/races/skyborne-windshaper')).includes('wow-race-emblem is-fallback'));
  for (const faction of ['Alliance', 'Horde']) {
    for (const classRecord of wowPack.classes) {
      const options = wowModule.getWowRaceOptions(wowClientData, faction, classRecord.name);
      assert.deepEqual(options.map(race => race.name).sort(), Object.entries(raceCombinations[faction]).filter(([, names]) => names.includes(classRecord.name)).map(([name]) => name === 'Skyborne' ? `${name} (${faction === 'Alliance' ? 'High Order' : 'Windshaper'})` : name).sort());
    }
  }

  assert.equal(wowModule.availableWowTalentPoints(9, 0), 0);
  assert.equal(wowModule.availableWowTalentPoints(10, 0), 1);
  assert.equal(wowModule.availableWowTalentPoints(5, 5), 1);
  assert.equal(wowModule.availableWowTalentPoints(60, 5), 51);
  const warrior = wowClientData.classes.find(record => record.id === 'warrior');
  const arms = warrior.trees.find(tree => tree.id === 'arms');
  const child = arms.talents.find(talent => talent.prerequisite);
  const prerequisite = arms.talents.find(talent => talent.name === child.prerequisite);
  const blocked = wowModule.adjustWowTalentRank(warrior, {}, child.id, 1, 51);
  assert.match(blocked.error, new RegExp(child.prerequisite));
  let allocation = {};
  for (let rank = 0; rank < prerequisite.maxRank; rank++) {
    const result = wowModule.adjustWowTalentRank(warrior, allocation, prerequisite.id, 1, 51);
    assert.equal(result.error, '');
    allocation = result.allocation;
  }
  const unlocked = wowModule.adjustWowTalentRank(warrior, allocation, child.id, 1, 51);
  assert.equal(unlocked.error, '');
  assert.equal(wowModule.validateWowTalentAllocation(warrior, unlocked.allocation, 51).valid, true);
  assert.match(wowModule.adjustWowTalentRank(warrior, unlocked.allocation, prerequisite.id, -1, 51).error, /Remove points/);
  let capped = { [prerequisite.id]: prerequisite.maxRank };
  assert.match(wowModule.adjustWowTalentRank(warrior, capped, prerequisite.id, 1, 51).error, /maximum rank/);
  const tooMany = { [prerequisite.id]: prerequisite.maxRank, stale: 100 };
  assert.equal(wowModule.validateWowTalentAllocation(warrior, tooMany, 1).valid, false);

  const memory = new Map();
  const storage = { getItem: key => memory.get(key) || null, setItem: (key, value) => memory.set(key, String(value)), removeItem: key => memory.delete(key) };
  const profileKey = wowModule.WOW_PROFILE_STORAGE_KEY;
  storage.setItem(profileKey, JSON.stringify({ characterName: 'Old save', faction: 'Horde', race: 'Skyborne', classId: 'shaman', specializationId: 'enhancement', currentLevel: 12, playstyle: 'solo-leveling', currentZone: 'zephras-isle' }));
  const migrated = wowModule.loadWowProfile(storage);
  assert.equal(migrated.characterName, 'Old save');
  assert.equal(migrated.currentLevel, 12);
  assert.equal(migrated.talentBuildId, '');
  assert.equal(wowModule.saveWowProfile({ ...migrated, talentBuildId: 'stable-build-id' }, storage), true);
  assert.equal(wowModule.loadWowProfile(storage).talentBuildId, 'stable-build-id');

  const build = { id: 'stable-build-id', name: 'Arms draft', classId: 'warrior', specializationId: 'arms', level: 60, talentedRank: 0, allocation: unlocked.allocation, dataVersion: wowClientData.clientBuild };
  assert.equal(wowModule.saveWowTalentBuild(build, storage), true);
  assert.equal(wowModule.loadWowTalentBuilds(storage)[0].id, build.id);
  assert.equal(wowModule.loadWowTalentBuilds(storage)[0].specializationId, 'arms');
  assert.equal(wowModule.saveWowTalentBuild({ ...build, name: 'Arms draft edited' }, storage), true);
  assert.equal(wowModule.loadWowTalentBuilds(storage).length, 1, 'saving edits to a stable build ID replaces that record');
  assert.equal(wowModule.loadWowTalentBuilds(storage)[0].name, 'Arms draft edited');
  wowModule.saveWowTalentDraft({ classId: 'warrior', level: 60, talentedRank: 0, allocation: unlocked.allocation, name: 'Arms draft edited', editingBuildId: build.id }, storage);
  assert.equal(wowModule.loadWowTalentDraft(storage).editingBuildId, build.id, 'the editor keeps the saved record ID across reloads');
  const shared = wowModule.encodeWowTalentBuild(build);
  assert.deepEqual(JSON.parse(JSON.stringify(wowModule.decodeWowTalentBuild(shared, wowClientData))), JSON.parse(JSON.stringify({ classId: 'warrior', specializationId: 'arms', level: 60, talentedRank: 0, allocation: unlocked.allocation, mode: 'custom', guidedBuildId: '' })));
  assert.equal(wowModule.decodeWowTalentBuild(encodeURIComponent(JSON.stringify({ version: 'stale', classId: 'warrior' })), wowClientData), null);
  assert.equal(wowModule.decodeWowTalentBuild('%7Bbad-json', wowClientData), null);
  assert.equal(wowModule.deleteWowTalentBuild(build.id, storage), true);
  assert.equal(wowModule.loadWowTalentBuilds(storage).length, 0);
  assert.equal(wowModule.saveWowTalentBuild(build, { setItem() { throw new Error('denied'); } }), false);
  assert.equal(wowModule.loadWowTalentBuilds({ getItem() { throw new Error('denied'); } }).length, 0);

  h.context.localStorage.setItem(wowModule.WOW_TALENT_BUILDS_STORAGE_KEY, JSON.stringify([build]));
  assert.equal(wowModule.loadWowTalentBuilds(h.context.localStorage).length, 1);
  wowModule.saveWowTalentDraft({ classId: 'warrior', level: 60, talentedRank: 0, allocation: {}, name: '' }, h.context.localStorage);
  const planner = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/talent-planner'));
  assert.ok(planner.includes('data-wow-talent-add') && planner.includes('data-wow-talent-remove'));
  assert.ok(planner.includes('data-wow-talent-save') && planner.includes('data-wow-talent-load'));
  assert.ok(planner.includes('data-wow-talent-level-slider'), 'the planner exposes a keyboard-accessible leveling slider');
  assert.ok(planner.includes('data-wow-talent-spec') && planner.includes('Previous level') && planner.includes('Next level'));
  assert.equal((planner.match(/class="wow-talent-tree"/g) || []).length, 3, 'the planner renders all three recorded class trees');
  assert.match(planner, /grid-row:\d+;grid-column:\d+/, 'talent placement uses recorded grid coordinates');
  assert.ok(planner.includes('wow-talent-rank'), 'each talent node displays its current and maximum ranks above its icon');
  assert.ok(planner.includes('Copy share link') && planner.includes('does not verify per-row point gates'));
  assert.match(portalStyles, /\.wow-game-icon\s*\{[^}]*aspect-ratio:1;[^}]*object-fit:contain/s, 'WoW icon frames stay square and preserve the full image');
  assert.match(portalStyles, /\.wow-talent-icon\s*\{[^}]*width:2\.9rem;[^}]*height:2\.9rem/s, 'talent icons stay at a fixed game-icon size');
  assert.ok(h.app.readRoute(`#game/world-of-warcraft/talent-planner/${shared}`).sharedBuildToken);
  assert.equal(h.app.readRoute('#game/world-of-warcraft/races/not-a-race').view, 'missing');
});

test('WoW specialization heroes keep game icons separate from original artwork', async () => {
  const portalStyles = await readFile(resolve(root, 'dist/css/portal.css'), 'utf8');
  const shamanElemental = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/builds/shaman/elemental'));
  assert.ok(shamanElemental.includes('assets/images/wow-forever/elemental-shaman.svg'), 'Elemental selects its dedicated storm art');
  assert.ok(shamanElemental.includes('Open Manual Talent Planner'), 'Elemental has a manual-planning action because it has no verified guided route');
  assert.doesNotMatch(shamanElemental, /data-wow-build-id="bm-shaman-enhancement-solo-10-30"/);
  assert.ok(shamanElemental.includes('wow-class-emblem-large') && shamanElemental.includes('wow-specialization-icon'));
  assert.match(portalStyles, /\.wow-build-artwork\s*\{[^}]*width:100%;[^}]*height:100%;[^}]*object-fit:contain/s);
  assert.match(portalStyles, /\.wow-class-emblem-large\s*\{[^}]*width:4rem;[^}]*height:4rem;[^}]*object-fit:contain/s);
  assert.match(portalStyles, /\.wow-specialization-icon\s*\{[^}]*width:2\.9rem;[^}]*height:2\.9rem;[^}]*aspect-ratio:1/s);
  assert.doesNotMatch(portalStyles, /\.wow-build-hero\s+img\s*\{/, 'decorative art sizing must not target nested functional icons');
  for (const classRecord of wowPack.classes) {
    for (const spec of classRecord.specializations) {
      const html = h.app.renderPage(h.app.readRoute(`#game/world-of-warcraft/builds/${classRecord.id}/${spec.id}`));
      assert.ok(html.includes(spec.name), `${classRecord.name} ${spec.name} route renders`);
      assert.ok(html.includes('wow-specialization-icon'), `${classRecord.name} ${spec.name} has its tree emblem`);
      assert.ok(html.includes(`data-wow-build-class="${classRecord.id}"`) && html.includes(`data-wow-build-spec="${spec.id}"`), `${classRecord.name} ${spec.name} has a context-aware talent action`);
      assert.doesNotMatch(html, /wow-build-artwork[^>]+src="assets\/images\/wow-forever\/icons\//, `${classRecord.name} ${spec.name} uses decorative art, not an enlarged game icon`);
    }
  }
  const restoration = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/builds/shaman/restoration'));
  assert.ok(restoration.includes('assets/images/wow-forever/restoration-shaman.svg'));
});

test('WoW class and specialization pages link related guide cards only to implemented sibling routes', () => {
  const sectionLinks = html => {
    const section = html.match(/<section class="wow-related-guides"[\s\S]*?<\/section>/)?.[0];
    assert.ok(section, 'page renders the reusable Related Guides section');
    const links = [...section.matchAll(/<a class="wow-related-guide-card" href="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(links).size, links.length, 'the section does not repeat destinations');
    assert.ok(section.includes('wow-related-guide-copy') && section.includes('Browse the existing zone directory'));
    for (const href of links) assert.notEqual(h.app.readRoute(href).view, 'missing', `unimplemented related route: ${href}`);
    return { section, links };
  };

  for (const classRecord of wowPack.classes) {
    const classHtml = h.app.renderPage(h.app.readRoute(`#game/world-of-warcraft/classes/${classRecord.id}`));
    if (['warrior', 'mage', 'hunter'].includes(classRecord.id)) assert.doesNotMatch(classHtml, /class="wow-related-guides"/);
    else if (classRecord.id === 'mage') assert.doesNotMatch(classHtml, /class="wow-related-guides"/);
    else {
      const classSection = sectionLinks(classHtml);
      assert.ok(classSection.links.includes('#game/world-of-warcraft/talent-planner'));
      const classPlannerAnchor = classSection.section.match(/<a class="wow-related-guide-card" href="#game\/world-of-warcraft\/talent-planner"([^>]*)>/)?.[1] || '';
      assert.match(classPlannerAnchor, new RegExp(`data-wow-build-class="${classRecord.id}"`), 'planner link carries the relevant class selection');
      assert.ok(classSection.links.includes('#game/world-of-warcraft/leveling'));
      assert.ok(!classSection.links.includes(`#game/world-of-warcraft/classes/${classRecord.id}`), 'class overview does not link to itself');
      for (const spec of classRecord.specializations) assert.ok(classSection.links.includes(`#game/world-of-warcraft/builds/${classRecord.id}/${spec.id}`));
    }

    for (const spec of classRecord.specializations) {
      const specRoute = h.app.readRoute(`#game/world-of-warcraft/builds/${classRecord.id}/${spec.id}`);
      const specSection = sectionLinks(h.app.renderPage(specRoute));
      assert.ok(specSection.links.includes(`#game/world-of-warcraft/classes/${classRecord.id}`));
      assert.ok(specSection.links.includes('#game/world-of-warcraft/talent-planner'));
      const plannerAnchor = specSection.section.match(/<a class="wow-related-guide-card" href="#game\/world-of-warcraft\/talent-planner"([^>]*)>/)?.[1] || '';
      assert.match(plannerAnchor, new RegExp(`data-wow-build-spec="${spec.id}"`), 'planner link carries the current specialization');
      assert.ok(specSection.links.includes('#game/world-of-warcraft/leveling'));
      assert.ok(!specSection.links.includes(`#game/world-of-warcraft/builds/${classRecord.id}/${spec.id}`), 'specialization pages do not link to themselves');
      for (const otherSpec of classRecord.specializations.filter(item => item.id !== spec.id)) {
        assert.ok(specSection.links.includes(`#game/world-of-warcraft/builds/${classRecord.id}/${otherSpec.id}`));
      }
    }
  }
});

test('Enhancement Shaman has a sourced, playable guide with honest talent and art fallbacks', async () => {
  const route = h.app.readRoute('#game/world-of-warcraft/builds/shaman/enhancement');
  assert.equal(route.view, 'wow-build-detail');
  assert.equal(route.classRecord.id, 'shaman');
  assert.equal(route.specialization.id, 'enhancement');
  const html = h.app.renderPage(route);
  for (const section of ['Second-monitor reference', 'Switch to Play Mode', 'Enhancement at a glance', 'Solo leveling', 'Talent milestones', 'Live combat reference', 'Totems & utility', 'Leveling stat guide', 'Shaman totem quests', 'Faction areas and dungeon options', 'Level 60 priority reference']) assert.ok(html.includes(section), section);
  for (const talent of ['Shamanistic Focus', 'Stormstrike', 'Improved Stormstrike', 'Mindfulness', 'Water Shield', 'Maelstrom Weapon']) assert.ok(html.includes(talent), talent);
  for (const ability of ['Rockbiter Weapon', 'Windfury Weapon', 'Earth Shock', 'Fire Nova', 'Healing Wave', 'Totemic Recall']) assert.ok(html.includes(ability), ability);
  for (const milestone of wowPack.enhancementGuide.talentMilestones) assert.ok(html.includes(`data-enhancement-milestone="${milestone.level}"`));
  assert.ok(html.includes('Rank not specified in the source text'));
  assert.ok(html.includes('Provisional') && html.includes('beta testing ended at level 30'));
  assert.ok(html.includes('data-wow-play-mode hidden') && html.includes('data-wow-play-mode-toggle'));
  assert.ok(html.includes('Call of Earth') && html.includes('Call of Fire') && html.includes('Call of Water') && html.includes('Call of Air'));
  assert.ok(html.includes('Ragefire Chasm') && html.includes('Hall of Thanes'));
  assert.ok(html.includes('Stormstrike anchors the rotation'));
  for (const id of wowPack.enhancementGuide.sourceIds) {
    const source = wowPack.sources.find(item => item.id === id);
    assert.ok(source, `missing source ${id}`);
    assert.equal(source.gameVersion, 'World of Warcraft: Forever');
    assert.ok(source.updatedDate && source.confidence && source.url.startsWith('https://'));
  }
  assert.equal(wowPack.enhancementGuide.level60Builds.every(build => build.status === 'provisional'), true);
  assert.equal(wowPack.enhancementGuide.levelRangeDisclosure.includes('without assigning unsupported level bands'), true);
  for (const item of wowArtwork.records) {
    assert.ok(item.provenance && item.usage);
    assert.ok(await readFile(resolve(root, 'dist', item.src)));
  }
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const fallback = wowModule.renderWowPage(route, wowPack, String, null);
  assert.ok(fallback.includes('enhancement-art-fallback'));
  assert.equal(fallback.includes('src=""'), false);
  for (const href of ['#game/world-of-warcraft/classes/shaman', '#game/world-of-warcraft/talent-planner', '#game/world-of-warcraft/leveling', '#game/world-of-warcraft/dungeons-raids']) assert.notEqual(h.app.readRoute(href).view, 'missing', href);
});

test('guided Enhancement build resolves complete source-supported progression and defers uncertain Stormstrike timing', () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const route = wowGuidedData.builds.find(build => build.id === 'bm-shaman-enhancement-solo-10-30');
  assert.ok(route);
  const validation = wowModule.validateWowGuidedBuild(route, wowClientData);
  assert.equal(validation.valid, true, validation.issues.join('; '));
  const snapshot = level => wowModule.resolveWowGuidedBuild(route, wowClientData, level);
  const talentId = name => wowClientData.classes.find(item => item.id === 'shaman').trees.flatMap(tree => tree.talents).find(talent => talent.name === name).id;
  assert.equal(snapshot(10).total, 1);
  assert.equal(snapshot(14).allocation[talentId('Thundering Strikes')], 5);
  assert.equal(snapshot(20).allocation[talentId('Shamanistic Focus')], 1);
  assert.equal(snapshot(38).total, 29);
  assert.equal(snapshot(40).allocation[talentId('Stormstrike')], undefined, 'Stormstrike is not placed before the tooltip level');
  assert.equal(snapshot(43).allocation[talentId('Stormstrike')], 1);
  assert.equal(snapshot(60).total, 51);
  assert.equal(route.talentOrder.length, 51, 'the route records every rank in order through level 60');
  const invalid = structuredClone(route);
  invalid.talentOrder[0] = 'missing-talent';
  assert.equal(wowModule.validateWowGuidedBuild(invalid, wowClientData).valid, false);
  const missingLevel = structuredClone(route);
  missingLevel.talentOrder.splice(1, 1);
  assert.equal(wowModule.validateWowGuidedBuild(missingLevel, wowClientData).valid, false);
  const noPrerequisiteTalents = wowClientData.classes.find(item => item.id === 'shaman').trees.flatMap(tree => tree.talents).filter(talent => !talent.prerequisite);
  const respecBuild = {
    ...route,
    levelRange: { from: 10, through: 12 },
    coverage: { ...route.coverage, highestDocumentedLevel: 12 },
    allocations: [10, 11, 12].map((level, index) => ({ level, talentId: noPrerequisiteTalents[index + 1].id, rankAdded: 1 })),
    respecEvents: [{ level: 11, toAllocation: { [noPrerequisiteTalents[0].id]: 1 }, reason: 'Switch to a recorded test distribution.' }]
  };
  assert.equal(wowModule.validateWowGuidedBuild(respecBuild, wowClientData).valid, true);
  const respecState = wowModule.resolveWowGuidedBuild(respecBuild, wowClientData, 11);
  assert.ok(respecState.respecAtRequestedLevel);
  assert.equal(respecState.respecAtRequestedLevel.oldAllocation[noPrerequisiteTalents[1].id], 1);
  assert.equal(respecState.respecAtRequestedLevel.newAllocation[noPrerequisiteTalents[0].id], 1);
  assert.equal(respecState.allocation[noPrerequisiteTalents[1].id], undefined, 'a respec removes the prior allocation');
  assert.equal(respecState.allocation[noPrerequisiteTalents[2].id], 1, 'the point recorded at the respec level is applied after the reset');
  assert.ok(wowGuidedData.builds.filter(build => !build.companionOnly).every(build => build.classId === 'shaman'), 'only planner-supported routes appear in the shared talent planner catalog');
});

test('guided planner renders its controls, progression, level state, and guide navigation', () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  h.context.localStorage.removeItem(wowModule.WOW_TALENT_DRAFT_STORAGE_KEY);
  const route = wowGuidedData.builds[0];
  const resolved = wowModule.resolveWowGuidedBuild(route, wowClientData, 15);
  assert.equal(resolved.changesAtRequestedLevel[0].talentId, 'shaman-enhancement-mental-dexterity');
  const html = wowModule.renderWowPage({ view: 'wow-talents' }, wowPack, String, wowArtwork, { classId: 'shaman', specializationId: 'enhancement', currentLevel: 15 }, {}, wowClientData, wowGuidedData);
  assert.match(html, /Guided Leveling/);
  assert.match(html, /Custom Build/);
  assert.match(html, /At level 15, this build adds/);
  assert.match(html, /Next recommended talent/);
  assert.match(html, /data-wow-guided-level="15"/);
  assert.match(html, /data-wow-talent-level-slider/);
  assert.match(html, /data-guided-allocation=/);
  assert.match(html, /Copy this guided build link/);
  assert.match(html, /class="wow-next-recommended-panel"/);
  assert.match(html, /Next recommended talent · Level 16/);
  assert.match(html, /Mental Dexterity/);
  assert.match(html, /Rank 2\/3/);
  const nextTalentRecord = wowClientData.classes.find(item => item.id === 'shaman').trees.flatMap(tree => tree.talents).find(talent => talent.name === 'Mental Dexterity');
  assert.ok(html.includes(nextTalentRecord.icon), 'the panel uses the recorded local talent icon');
  assert.ok(html.includes(nextTalentRecord.rankEffects[1]), 'the panel explains the documented next-rank effect');
  assert.equal((html.match(/class="wow-talent-tree"/g) || []).length, 3);
  h.context.localStorage.removeItem(wowModule.WOW_TALENT_DRAFT_STORAGE_KEY);
  const completed = wowModule.renderWowPage({ view: 'wow-talents' }, wowPack, String, wowArtwork, { classId: 'shaman', specializationId: 'enhancement', currentLevel: 60 }, {}, wowClientData, wowGuidedData);
  assert.match(completed, /51 \/ 51/);
  assert.doesNotMatch(completed, /route ends at level 30; later points are not projected/);
  h.context.localStorage.removeItem(wowModule.WOW_TALENT_DRAFT_STORAGE_KEY);
  const unsupported = wowModule.renderWowPage({ view: 'wow-talents' }, wowPack, String, wowArtwork, { classId: 'warrior', specializationId: 'arms', currentLevel: 20 }, {}, wowClientData, wowGuidedData);
  assert.match(unsupported, /No automatic build is currently available for Warrior/);
  assert.doesNotMatch(unsupported, /class="wow-next-recommended-panel"/, 'the automatic next-talent panel does not alter custom mode');
  const guide = wowModule.renderWowPage({ view: 'wow-build-detail', classRecord: wowPack.classes.find(item => item.id === 'shaman'), specialization: wowPack.classes.find(item => item.id === 'shaman').specializations.find(item => item.id === 'enhancement') }, wowPack, String, wowArtwork, { currentLevel: 15 }, {}, wowClientData, wowGuidedData);
  assert.match(guide, /Follow Leveling Build/);
  assert.match(guide, /data-wow-build-id="bm-shaman-enhancement-solo-10-30"/);
  assert.match(guide, /Current allocation:/);
  assert.match(guide, /Next recommended talent:/);
});

test('talent draft migration and guided share state preserve custom allocations', () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) || null, setItem: (key, value) => memory.set(key, String(value)) };
  memory.set(wowModule.WOW_TALENT_DRAFT_STORAGE_KEY, JSON.stringify({ classId: 'shaman', specializationId: 'enhancement', level: 18, allocation: { keep: 1 }, name: 'Existing custom' }));
  const migrated = wowModule.loadWowTalentDraft(storage);
  assert.equal(migrated.mode, 'custom');
  assert.deepEqual(JSON.parse(JSON.stringify(migrated.allocation)), { keep: 1 });
  wowModule.saveWowTalentDraft({ ...migrated, mode: 'guided', guidedBuildId: wowGuidedData.builds[0].id }, storage);
  assert.deepEqual(JSON.parse(JSON.stringify(wowModule.loadWowTalentDraft(storage).allocation)), { keep: 1 });
  const point = wowModule.resolveWowGuidedBuild(wowGuidedData.builds[0], wowClientData, 20);
  const token = wowModule.encodeWowTalentBuild({ dataVersion: wowClientData.clientBuild, classId: 'shaman', specializationId: 'enhancement', level: 20, allocation: point.allocation, mode: 'guided', guidedBuildId: wowGuidedData.builds[0].id });
  const restored = wowModule.decodeWowTalentBuild(token, wowClientData);
  assert.equal(restored.mode, 'guided');
  assert.equal(restored.guidedBuildId, wowGuidedData.builds[0].id);
  assert.equal(wowModule.validateWowTalentAllocation(wowClientData.classes.find(item => item.id === 'shaman'), restored.allocation, 11).valid, true);
});

test('WoW dungeon preparation routes, quest relationships, faction filtering, local progress and missing data', async () => {
  const h = await harness();
  for (const id of ['shadowfang-keep', 'wailing-caverns', 'ruins-of-lordaeron', 'hall-of-thanes', 'deadmines']) {
    assert.equal(h.app.readRoute(`#game/world-of-warcraft/dungeons/${id}`).view, 'wow-dungeon-prep');
  }
  const prep = h.modules.get(resolve(root, 'dist/js/wow-dungeon-prep.js')).namespace;
  assert.deepEqual(prep.filterDungeonQuests(dungeonPrepData.dungeons.find(item => item.id === 'shadowfang-keep'), 'Alliance'), []);
  assert.equal(prep.countDocumentedRewardItems({ rewards: 'Ironforge Greathammer; Deepblaze; Calibrated Blunderbuss' }), 3);
  assert.equal(prep.countDocumentedRewardItems({ rewards: 'No gear reward' }), 0);
  const ruins = dungeonPrepData.dungeons.find(item => item.id === 'ruins-of-lordaeron');
  const allianceQuests = prep.filterDungeonQuests(ruins, 'Alliance');
  assert.ok(allianceQuests.every(item => item.factions.includes('Alliance')));
  assert.deepEqual(ruins.quests.find(item => item.id === 'ruins-new-plague').prerequisites, ['A Recipe For Death']);
  assert.deepEqual(ruins.quests.find(item => item.id === 'ruins-wrath').prerequisites, ['Rear Guard Patrol']);
  assert.equal(dungeonPrepData.dungeons.find(item => item.id === 'deadmines').quests.find(item => item.id === 'dm-testing-wells').stage, 'OUTDOOR PREREQUISITE');
  assert.equal(dungeonPrepData.dungeons.find(item => item.id === 'wailing-caverns').quests.find(item => item.id === 'wc-smart-drinks').kind, 'outdoor');
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  assert.equal(prep.saveDungeonPrepProgress({ 'deadmines:dm-testing-wells': true, 'unrelated:key': true }, storage), true);
  assert.deepEqual(JSON.parse(JSON.stringify(prep.loadDungeonPrepProgress(storage))), { 'deadmines:dm-testing-wells': true, 'unrelated:key': true });
  assert.equal(prep.saveDungeonPrepProgress({ x: true }, { setItem() { throw new Error('blocked'); } }), false);
  assert.ok(prep.renderWowDungeonPrep({ dungeonId: 'unknown' }, dungeonPrepData, String).includes('Dungeon preparation unavailable'));
  assert.ok(prep.renderWowDungeonPrep({ dungeonId: 'hall-of-thanes' }, dungeonPrepData, String).includes('Alliance · Shaman · Level 21'));
  assert.ok(prep.renderWowDungeonPrep({ dungeonId: 'hall-of-thanes' }, dungeonPrepData, String).includes('Old Ironforge Incursion'));
  const allianceWailing = prep.filterDungeonQuests(dungeonPrepData.dungeons.find(item => item.id === 'wailing-caverns'), 'Alliance');
  assert.ok(allianceWailing.some(item => item.id === 'wc-smart-drinks'));
  assert.ok(!allianceWailing.some(item => item.id === 'wc-leaders'));
  const deadminesPage = prep.renderWowDungeonPrep({ dungeonId: 'deadmines' }, dungeonPrepData, String);
  assert.ok(deadminesPage.includes('Staff of Westfall'));
  assert.ok(deadminesPage.includes('Why it may help a Shaman'));
  assert.ok(!deadminesPage.includes('Arugal Must Die'));
  const deadmines = dungeonPrepData.dungeons.find(item => item.id === 'deadmines');
  const allianceDeadmines = prep.filterDungeonQuests(deadmines, 'Alliance');
  assert.deepEqual(allianceDeadmines.map(item => item.id), ['dm-testing-wells', 'dm-defias-brotherhood', 'dm-collecting-memories', 'dm-underground-assault', 'dm-red-silk-bandanas', 'dm-oh-brother', 'dm-unsent-letter']);
  assert.equal(prep.filterDungeonQuests(deadmines, 'Horde').length, 0);
  const wells = deadmines.quests.find(item => item.id === 'dm-testing-wells');
  assert.deepEqual(wells.stageDetails.map(step => step.name), ['Testing the Wells', 'Murloc Gills', 'The State of the Mines', 'Moonbrook Espionage', 'Explosive Consultation', 'A Dynamite Plan', 'Detonation at a Distance', 'Detonation at a Distance', 'Explosive Consultation', 'Destruction in Deadmines', 'Destruction in Deadmines']);
  const stormwindConsultation = wells.stageDetails[4];
  assert.equal(stormwindConsultation.name, 'Explosive Consultation');
  assert.equal(stormwindConsultation.startingLocation, 'Sentinel Hill, Westfall');
  assert.equal(stormwindConsultation.where, 'Dwarven District, Stormwind');
  assert.equal(wells.stageDetails[5].prerequisites[0], 'Explosive Consultation');
  assert.equal(wells.stageDetails[8].stepNote, 'Return to Alba Fairmoon');
  assert.deepEqual(wells.stageDetails.slice(6, 8).map(step => step.stepNote), ['First step', 'Second step']);
  assert.match(wells.raceNote, /excluding Humans/);
  const brotherhood = deadmines.quests.find(item => item.id === 'dm-defias-brotherhood');
  assert.deepEqual(brotherhood.stageDetails.map(step => step.name), Array(7).fill('The Defias Brotherhood'));
  assert.deepEqual(brotherhood.stageDetails.map(step => step.stepNote), ['First step', "Wiley's Note", 'Stormwind report lead', 'Report to Master Mathias Shaw', 'Messenger report', 'Defias Traitor escort', 'Final VanCleef quest']);
  assert.equal(brotherhood.stageDetails.at(-1).next, null);
  assert.equal(deadmines.quests.find(item => item.id === 'dm-unsent-letter').stage, 'TURN IN AFTER DUNGEON');
  assert.equal(prep.countDocumentedRewardItems(brotherhood), 3);
  assert.equal(prep.countDocumentedRewardItems(wells), 0);
  assert.ok(deadminesPage.includes('Dungeon drops (not quest rewards)'));
  assert.ok(deadminesPage.includes('The Unsent Letter for a pre-run pickup'));
  assert.ok(deadminesPage.includes('data-count-ready'));
});

test('leveling companion updates its level, specialization, and tab and persists the selection', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const talentClass = wowClientData.classes.find(item => item.id === 'warrior');
  const guideData = { classRecord: warrior, guide: warrior.starterGuide, zones: wowPack.zones, dungeons: wowPack.dungeons, warriorLeveling: wowPack.warriorLeveling, warriorCombat: wowPack.warriorCombat, combatCatalog: wowClientData, warriorProfessions: wowPack.warriorProfessions, warriorEquipment: wowPack.warriorEquipment, dungeonPreparation: dungeonPrepData, sources: wowPack.sources, talentClass };
  const stored = new Map();
  const handlers = {};
  const attributes = new Map();
  const levelInput = { value: '1', matches: selector => selector === '[data-companion-level-input]', setAttribute: (name, value) => attributes.set(name, value) };
  const levelOutput = { value: '1', textContent: '1' };
  const levelBadge = { textContent: 'Level 1' };
  const previousLevelButton = { disabled: true, dataset: { companionLevelStep: '-1' } };
  const nextLevelButton = { disabled: false, dataset: { companionLevelStep: '1' } };
  const specializationSelect = { value: 'fury', matches: selector => selector === '[data-companion-spec]' };
  const panel = { innerHTML: '', setAttribute: (name, value) => attributes.set(name, value), querySelectorAll: () => [] };
  const status = { textContent: '' };
  const tabs = ['overview', 'stats', 'talents', 'gear', 'leveling', 'dungeons', 'professions', 'combat'].map(tab => ({ dataset: { companionTab: tab }, tabIndex: -1, attributes: new Map(), setAttribute(name, value) { this.attributes.set(name, value); }, focus() {} }));
  const companion = {
    dataset: {},
    querySelector(selector) {
      return ({ '[data-companion-level-input]': levelInput, '[data-companion-level]': levelOutput, '[data-companion-level-badge]': levelBadge, '[data-companion-level-step="-1"]': previousLevelButton, '[data-companion-level-step="1"]': nextLevelButton, '[data-companion-spec]': specializationSelect, '[data-companion-panel]': panel, '[data-companion-status]': status })[selector];
    },
    querySelectorAll: () => tabs,
    addEventListener: (type, handler) => { handlers[type] = handler; }
  };
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  companionModule.initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'warrior', currentLevel: 1, selectedSpecialization: 'fury', guideData, progressionEngine: { builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild, availablePoints: wowModule.availableWowTalentPoints, validate: wowModule.validateWowTalentAllocation }, storage: { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) } });

  levelInput.value = '20';
  handlers.input({ target: levelInput });
  assert.equal(levelOutput.value, '20');
  assert.equal(levelBadge.textContent, 'Level 20');
  assert.equal(previousLevelButton.disabled, false);
  assert.equal(nextLevelButton.disabled, false);
  assert.ok(panel.innerHTML.includes('Fury · Level 20'));
  assert.ok(panel.innerHTML.includes('Dual Wield training at level 20'));
  assert.ok(panel.innerHTML.includes('Ruins of Lordaeron · levels 15–20'));
  handlers.click({ target: { closest: selector => selector === '[data-companion-level-step]' ? previousLevelButton : null } });
  assert.equal(levelInput.value, '19');
  assert.equal(levelOutput.value, '19');
  assert.equal(levelBadge.textContent, 'Level 19');
  assert.ok(panel.innerHTML.includes('Fury · Level 19'));
  handlers.click({ target: { closest: selector => selector === '[data-companion-level-step]' ? nextLevelButton : null } });
  assert.equal(levelInput.value, '20');
  assert.equal(levelBadge.textContent, 'Level 20');
  assert.ok(panel.innerHTML.includes('Fury · Level 20'));

  specializationSelect.value = 'arms';
  handlers.change({ target: specializationSelect });
  assert.ok(panel.innerHTML.includes('Arms · Overview'));
  assert.ok(panel.innerHTML.includes('two-handed weapon'));
  assert.ok(!panel.innerHTML.includes('two-weapon path'));

  const talentsTab = tabs.find(tab => tab.dataset.companionTab === 'talents');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? talentsTab : null } });
  assert.equal(talentsTab.attributes.get('aria-selected'), 'true');
  assert.ok(panel.innerHTML.includes('Arms talent tree · Level 20'));
  assert.ok(!panel.innerHTML.includes('wow-companion-build-source'));
  assert.ok(panel.innerHTML.includes('Improved Rend'));
  assert.ok(panel.innerHTML.includes('3/3'));
  const saved = companionModule.loadCompanionState('warrior', {}, warrior.specializations, { getItem: key => stored.get(key) || null });
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), { classId: 'warrior', level: 20, specializationId: 'arms', tab: 'talents', selectedTalentId: '', faction: 'Alliance' });
  const gearTab = tabs.find(tab => tab.dataset.companionTab === 'gear');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? gearTab : null } });
  assert.equal(gearTab.attributes.get('aria-selected'), 'true');
  assert.ok(panel.innerHTML.includes('Arms · Weapons &amp; Gear'));
  assert.ok(panel.innerHTML.includes('Level 20 · verified records only'));
  assert.ok(panel.innerHTML.includes('What should I equip?'));
  assert.ok(panel.innerHTML.includes('Two-handed weapon'));
  assert.ok(panel.innerHTML.includes('Heavy Copper Maul'));
  assert.ok(panel.innerHTML.includes('Upcoming · Available at Level 26'));
  assert.ok(panel.innerHTML.includes('weapon DPS'));
  assert.ok(panel.innerHTML.includes('Defender of Dalaran'));
  const accessoryFilter = { dataset: { companionGearFilter: 'accessory' } };
  handlers.click({ target: { closest: selector => selector === '[data-companion-gear-filter]' ? accessoryFilter : null } });
  assert.ok(panel.innerHTML.includes('data-companion-gear-filter="accessory" aria-pressed="true"'));
  assert.ok(panel.innerHTML.includes('Raptor Hide Cloak'));
  assert.ok(!panel.innerHTML.includes('Serpent&#39;s Shoulders'));
  const armorFilter = { dataset: { companionGearFilter: 'armor' } };
  handlers.click({ target: { closest: selector => selector === '[data-companion-gear-filter]' ? armorFilter : null } });
  assert.ok(panel.innerHTML.includes('Serpent&#39;s Shoulders'));
  assert.ok(!panel.innerHTML.includes('Seal of Sylvanas'));
  const weaponFilter = { dataset: { companionGearFilter: 'weapon' } };
  handlers.click({ target: { closest: selector => selector === '[data-companion-gear-filter]' ? weaponFilter : null } });
  assert.ok(panel.innerHTML.includes('data-companion-gear-filter="weapon" aria-pressed="true"'));
  assert.ok(panel.innerHTML.includes('Defender of Dalaran'));
  levelInput.value = '26';
  handlers.input({ target: levelInput });
  assert.ok(panel.innerHTML.includes('Arms · Weapons &amp; Gear · Level 26'));
  assert.ok(panel.innerHTML.includes('Available at Level 26'));
  assert.ok(panel.innerHTML.includes('data-companion-gear-filter="weapon" aria-pressed="true"'), 'filter choice persists as the level changes');
  levelInput.value = '20';
  handlers.input({ target: levelInput });

  const combatTab = tabs.find(tab => tab.dataset.companionTab === 'combat');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? combatTab : null } });
  assert.ok(panel.innerHTML.includes('data-combat-specialization="arms"'));
  specializationSelect.value = 'fury';
  handlers.change({ target: specializationSelect });
  assert.ok(panel.innerHTML.includes('data-combat-specialization="fury"'), 'combat panel updates immediately when specialization changes');
  assert.ok(panel.innerHTML.includes('Fury') && !panel.innerHTML.includes('data-combat-specialization="arms"'));
  specializationSelect.value = 'arms';
  handlers.change({ target: specializationSelect });
  assert.ok(panel.innerHTML.includes('data-combat-specialization="arms"'));

  const levelingTabAfterCombat = tabs.find(tab => tab.dataset.companionTab === 'leveling');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? levelingTabAfterCombat : null } });
  const savedTask = { matches: selector => selector === '[data-warrior-checklist-task]', dataset: { warriorChecklistTask: 'milestone-10-class-quest' }, checked: true };
  handlers.change({ target: savedTask });
  assert.ok(panel.innerHTML.includes('data-warrior-checklist-task="milestone-10-class-quest" checked'));
  const factionSelectAfterCombat = { value: 'Horde', matches: selector => selector === '[data-companion-faction]' };
  handlers.change({ target: factionSelectAfterCombat });
  assert.ok(panel.innerHTML.includes('<h5>The Barrens</h5>') && panel.innerHTML.includes('data-warrior-checklist-task="milestone-10-class-quest" checked'), 'faction changes update recommendations and preserve checklist progress');
  specializationSelect.value = 'fury';
  handlers.change({ target: specializationSelect });
  assert.ok(panel.innerHTML.includes('Fury · damage and Rage focus'), 'specialization changes update leveling focus');
  assert.ok(panel.innerHTML.includes('data-warrior-checklist-task="milestone-10-class-quest" checked'), 'specialization changes preserve checklist progress');
  assert.ok(stored.has(companionModule.WARRIOR_CHECKLIST_STORAGE_KEY), 'checklist saves use the existing Warrior storage key');
  specializationSelect.value = 'arms';
  handlers.change({ target: specializationSelect });

  const statsTab = tabs.find(tab => tab.dataset.companionTab === 'stats');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? statsTab : null } });
  assert.equal(statsTab.attributes.get('aria-selected'), 'true');
  assert.ok(panel.innerHTML.includes('Arms · Stats &amp; Attributes'));
  assert.ok(panel.innerHTML.includes('data-stats-specialization="arms"'));
  assert.ok(panel.innerHTML.includes('Arms · Leveling priorities (1–59)'));
  assert.ok(panel.innerHTML.includes('Weapon DPS'));
  assert.ok(panel.innerHTML.includes('Strength'));
  assert.ok(panel.innerHTML.includes('Defense'));
  assert.ok(panel.innerHTML.includes('Bars show ordering, not numerical stat weights.'));
  assert.ok(panel.innerHTML.includes('What should I upgrade next?'));
  assert.equal((panel.innerHTML.match(/<details class="wow-stat-explanation">/g) || []).length, 3);
  assert.ok(panel.innerHTML.includes('<summary>Hit, Expertise and target level</summary>'), 'native details summaries provide keyboard-expandable explanations');
  assert.ok(!panel.innerHTML.includes('foreverdb.net/stats'), 'Warrior Stats citations are not repeated in the visible tab');
  assert.ok(warrior.statsGuide.sourceIds.every(id => wowPack.sources.some(source => source.id === id)), 'Stats attribution remains in the guide data');
  specializationSelect.value = 'fury';
  handlers.change({ target: specializationSelect });
  assert.ok(panel.innerHTML.includes('data-stats-specialization="fury"'));
  assert.ok(panel.innerHTML.includes('Fury · Dual-wield leveling priorities (20–59)'));
  assert.ok(panel.innerHTML.includes('extra 19% miss chance'));
  specializationSelect.value = 'protection';
  handlers.change({ target: specializationSelect });
  assert.ok(panel.innerHTML.includes('data-stats-specialization="protection"'));
  assert.ok(panel.innerHTML.includes('Protection · Leveling and dungeon tank priorities'));
  assert.ok(panel.innerHTML.includes('Threat &amp; damage'));
  assert.ok(panel.innerHTML.includes('Survival'));
  assert.ok(panel.innerHTML.includes('Block Value'));
  const statRows = panel.innerHTML.match(/<li class="wow-stat-row" data-stat-id="[^"]+">[\s\S]*?<\/li>/g) || [];
  assert.equal(statRows.length, 11, 'all Warrior stats render as consistent icon rows');
  assert.equal((panel.innerHTML.match(/<svg viewBox="0 0 24 24" focusable="false"/g) || []).length, 11);
  assert.ok(panel.innerHTML.includes('class="wow-stat-symbol is-strength"'));
  assert.ok(panel.innerHTML.includes('class="wow-stat-symbol is-agility"'));
  assert.ok(panel.innerHTML.includes('class="wow-stat-symbol is-block-value"'));
  assert.ok(!panel.innerHTML.includes('class="wow-stat-row"><img'), 'unrelated ability artwork is not used as stat icons');
  assert.ok(panel.innerHTML.includes('Bars show ordering, not numerical stat weights.'));
  assert.equal((panel.innerHTML.match(/class="wow-stat-priority-rank"/g) || []).length, 7);
  assert.ok(panel.innerHTML.indexOf('Expertise') < panel.innerHTML.indexOf('Hit Chance'));
  assert.match(portalStyles, /\.wow-stat-rows \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(portalStyles, /\.wow-stat-order-bar > span \{ display:block; height:100%;/);
  specializationSelect.value = 'arms';
  handlers.change({ target: specializationSelect });

  const levelingTab = tabs.find(tab => tab.dataset.companionTab === 'leveling');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? levelingTab : null } });
  assert.ok(panel.innerHTML.includes('Arms leveling · Level 20'));
  assert.ok(panel.innerHTML.includes('Where should I go now?'));
  assert.ok(panel.innerHTML.includes('The Barrens') && !panel.innerHTML.includes('<h5>Westfall</h5>'));
  levelInput.value = '35';
  handlers.input({ target: levelInput });
  assert.equal(levelBadge.textContent, 'Level 35');
  assert.ok(panel.innerHTML.includes('Arms leveling · Level 35'));
  assert.ok(panel.innerHTML.includes('<h5>Riverglades</h5>'));
  levelInput.value = '20';
  handlers.input({ target: levelInput });
  const factionSelect = { value: 'Horde', matches: selector => selector === '[data-companion-faction]' };
  handlers.change({ target: factionSelect });
  assert.ok(panel.innerHTML.includes('<h5>The Barrens</h5>'));
  assert.ok(!panel.innerHTML.includes('<h5>Westfall</h5>'));
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? statsTab : null } });
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? levelingTab : null } });
  assert.ok(panel.innerHTML.includes('<option value="Horde" selected>Horde</option>'), 'faction is retained when switching guide tabs');
  const factionSaved = companionModule.loadCompanionState('warrior', {}, warrior.specializations, { getItem: key => stored.get(key) || null });
  assert.equal(factionSaved.faction, 'Horde');
  const professionsTab = tabs.find(tab => tab.dataset.companionTab === 'professions');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? professionsTab : null } });
  assert.ok(panel.innerHTML.includes('Mining + Blacksmithing'));
  assert.ok(panel.innerHTML.includes('Mining + Engineering'));
  assert.ok(panel.innerHTML.includes('Character level 20'));
  assert.ok(panel.innerHTML.includes('Blacksmithing skill is unverified'));
  assert.ok(panel.innerHTML.includes('12 × Copper Bar'));
  assert.ok(panel.innerHTML.includes('Minimum Blacksmithing skill is unverified'));
  const engineeringChoice = { dataset: { professionChoice: 'mining-engineering' } };
  handlers.click({ target: { closest: selector => selector === '[data-profession-choice]' ? engineeringChoice : null } });
  assert.ok(panel.innerHTML.includes('data-profession-choice="mining-engineering" aria-pressed="true"'));
  assert.ok(panel.innerHTML.includes('data-profession-choice="mining-blacksmithing" aria-pressed="false"'));
  levelInput.value = '35';
  handlers.input({ target: levelInput });
  assert.ok(panel.innerHTML.includes('Arms · Professions · Level 35'));
  assert.ok(panel.innerHTML.includes('Available now · character level met'));
  specializationSelect.value = 'protection';
  handlers.change({ target: specializationSelect });
  assert.ok(panel.innerHTML.includes('Protection · Professions · Level 35'));
  assert.ok(panel.innerHTML.includes('Protection · armor and preparation'));
  assert.ok(!panel.innerHTML.includes('Arms · weapon progression'));
  assert.ok(panel.innerHTML.includes('mining-engineering" aria-pressed="true"'), 'pairing choice remains independent of specialization changes');

  levelInput.value = '20';
  handlers.input({ target: levelInput });
  specializationSelect.value = 'arms';
  handlers.change({ target: specializationSelect });
  const dungeonsTab = tabs.find(tab => tab.dataset.companionTab === 'dungeons');
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? dungeonsTab : null } });
  const completedRun = { checked: true, dataset: { dungeonTask: 'deadmines:run' }, matches: selector => selector === '[data-dungeon-task]' };
  handlers.change({ target: completedRun });
  assert.match(panel.innerHTML, /data-dungeon-task="deadmines:run" checked/);
  assert.deepEqual(JSON.parse(stored.get(companionModule.WARRIOR_DUNGEON_PROGRESS_STORAGE_KEY)), { 'deadmines:run': true });
  levelInput.value = '25';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /data-dungeon-task="deadmines:run" checked/, 'level changes preserve checked dungeon tasks');
  specializationSelect.value = 'protection';
  handlers.change({ target: specializationSelect });
  assert.match(panel.innerHTML, /data-dungeon-task="deadmines:run" checked/, 'specialization changes preserve checked dungeon tasks');
});

test('Mage Professions opens on first click and shares sourced comparisons, level gates and responsive accessible controls', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const mage = wowPack.classes.find(item => item.id === 'mage');
  const reference = wowPack.mageProfessions;
  const knownSources = new Set(wowPack.sources.map(source => source.id));
  const guideData = { classRecord: mage, mageProfessions: reference, sources: wowPack.sources };
  assert.deepEqual(reference.combinations.map(pair => pair.id), [
    'tailoring-enchanting', 'herbalism-alchemy', 'mining-engineering', 'skinning-leatherworking',
    'herbalism-mining', 'mining-skinning', 'herbalism-skinning'
  ]);
  for (const pair of reference.combinations) {
    assert.ok(pair.details.length >= 4, `${pair.name} explains fit and trade-offs`);
    assert.ok(pair.sourceIds.length && pair.sourceIds.every(id => knownSources.has(id)), `${pair.name} preserves source metadata`);
  }

  for (const specializationId of ['arcane', 'fire', 'frost']) for (const level of [15, 35, 60]) {
    const state = { classId: 'mage', level, specializationId, tab: 'professions' };
    const panel = module.getCompanionPanel(state, guideData);
    assert.equal(panel.warriorProfessionGuide.recommendation, 'tailoring-enchanting');
    assert.equal(panel.warriorProfessionGuide.specialization, mage.specializations.find(spec => spec.id === specializationId).name);
    assert.equal(panel.warriorProfessionGuide.level, level);
    const html = module.renderLevelingCompanion({
      classId: 'mage', currentLevel: level, selectedSpecialization: specializationId, guideData,
      storage: { getItem: key => key.endsWith(':mage') ? JSON.stringify({ ...state, faction: 'Alliance' }) : null }
    });
    assert.match(html, new RegExp(`${specializationId[0].toUpperCase()}${specializationId.slice(1)} · Professions · Level ${level}`));
    assert.match(html, /data-warrior-professions/);
    assert.match(html, /class="wow-warrior-profession-card/);
    assert.match(html, /data-profession-pair="tailoring-enchanting"/);
    assert.match(html, /aria-pressed="true" aria-label="Select Tailoring \+ Enchanting/);
    assert.match(html, /Recommended now/);
    assert.match(html, /Leveling, crafting and trade-off details/);
    assert.match(html, /<h4>Profession rank requirements<\/h4>/);
    assert.match(html, /Crafting character level/);
    assert.match(html, /Forever client/);
    assert.match(html, /do not document a profession bonus or recipe unique to a Mage specialization/i, 'the same sourced profession guidance applies to each Mage specialization');
    assert.doesNotMatch(html, /Warrior craft and equipment records/);
  }

  const handlers = {};
  const storageValues = new Map([['bm-wow-leveling-companion-v1:mage', JSON.stringify({ level: 15, faction: 'Alliance', tab: 'professions', specializationId: 'arcane' })]]);
  const storage = { getItem: key => storageValues.get(key) || null, setItem: (key, value) => storageValues.set(key, String(value)) };
  const attributes = new Map();
  const levelInput = { value: '15', matches: selector => selector === '[data-companion-level-input]', setAttribute: (name, value) => attributes.set(name, value) };
  const levelOutput = { value: '15', textContent: '15' };
  const levelBadge = { textContent: 'Level 15' };
  const specializationSelect = { value: 'arcane', matches: selector => selector === '[data-companion-spec]' };
  const status = { textContent: '' };
  const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming']
    .map(tab => ({ dataset: { companionTab: tab }, setAttribute(name, value) { attributes.set(`${tab}:${name}`, value); } }));
  const panelElement = { innerHTML: '', setAttribute(name, value) { attributes.set(`panel:${name}`, value); }, querySelectorAll: () => [] };
  const companion = {
    dataset: {}, querySelectorAll: () => tabs,
    querySelector(selector) { return ({ '[data-companion-level-input]': levelInput, '[data-companion-level]': levelOutput, '[data-companion-level-badge]': levelBadge, '[data-companion-level-step="-1"]': null, '[data-companion-level-step="1"]': null, '[data-companion-spec]': specializationSelect, '[data-companion-panel]': panelElement, '[data-companion-status]': status })[selector]; },
    addEventListener(type, handler) { handlers[type] = handler; }
  };
  panelElement.innerHTML = module.renderLevelingCompanion({ classId: 'mage', currentLevel: 15, selectedSpecialization: 'arcane', guideData, storage });
  module.initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'mage', currentLevel: 15, selectedSpecialization: 'arcane', guideData, storage });
  assert.match(panelElement.innerHTML, /data-profession-pair="tailoring-enchanting"/, 'saved Professions tab renders immediately without a second click');
  const alternativeButton = { dataset: { professionChoice: 'herbalism-alchemy' } };
  handlers.click({ target: { closest: selector => selector === '[data-profession-choice]' ? alternativeButton : null } });
  assert.match(panelElement.innerHTML, /data-profession-pair="herbalism-alchemy"[^>]*><button[^>]*aria-pressed="true"/);
  specializationSelect.value = 'frost';
  handlers.change({ target: specializationSelect });
  assert.match(panelElement.innerHTML, /Frost · Professions · Level 15/);
  assert.match(panelElement.innerHTML, /data-profession-pair="herbalism-alchemy"[^>]*><button[^>]*aria-pressed="true"/, 'manual comparison stays selected across spec changes');
  levelInput.value = '35';
  handlers.input({ target: levelInput });
  assert.match(panelElement.innerHTML, /Frost · Professions · Level 35/);
  assert.match(panelElement.innerHTML, /Level 35 · met/, 'profession rank gates update with the character level');
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-profession-details summary:focus-visible/, 'shared expandable detail summaries have keyboard focus styling');
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-profession-choice { min-height:48px;/, 'shared profession choices provide a touch-size target');
  assert.match(portalStyles, /@media\(max-width:620px\)[\s\S]*?\.wow-class-guide \.wow-warrior-profession-combinations \{ grid-template-columns:minmax\(0,1fr\); \}/, 'the shared profession comparison grid collapses to one mobile column');
  assert.match(appSource, /mageProfessions: wowData\.mageProfessions/);
  assert.match(wowPageSource, /mageProfessions: data\.mageProfessions/);
});

test('Paladin Professions renders sourced specialization pairings, level bands, crafted gear and shared comparison controls', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const paladin = wowPack.classes.find(item => item.id === 'paladin');
  const reference = wowPack.paladinProfessions;
  const knownSources = new Set(wowPack.sources.map(source => source.id));
  const guideData = {
    classRecord: paladin,
    paladinProfessions: reference,
    paladinEquipment: wowPack.paladinEquipment,
    sources: wowPack.sources
  };
  assert.deepEqual(reference.combinations.map(pair => pair.id), [
    'mining-blacksmithing', 'blacksmithing-alchemy', 'herbalism-mining', 'engineering-mining'
  ]);
  for (const pair of reference.combinations) {
    assert.equal(pair.details.length, 4, `${pair.name} compares leveling, craft/gather fit, consumables or gear, and gold trade-offs`);
    assert.ok(pair.sourceIds.length && pair.sourceIds.every(id => knownSources.has(id)), `${pair.name} retains attribution`);
  }
  assert.ok(reference.craftExamples.every(item => item.sourceIds.length && item.sourceIds.every(id => knownSources.has(id))));

  const bandCases = [
    [15, '1-20'], [30, '21-40'], [50, '41-59'], [60, '60']
  ];
  for (const specializationId of ['holy', 'protection', 'retribution']) for (const [level, band] of bandCases) {
    const state = { classId: 'paladin', level, specializationId, faction: 'Alliance', tab: 'professions' };
    const panel = module.getCompanionPanel(state, guideData);
    const professionGuide = panel.warriorProfessionGuide;
    assert.ok(professionGuide, `${specializationId} opens the shared Professions panel`);
    assert.equal(professionGuide.recommendation, 'mining-blacksmithing');
    assert.equal(professionGuide.level, level);
    assert.equal(professionGuide.specializationId, specializationId);
    assert.match(professionGuide.activity, new RegExp(band === '60' ? 'At level 60' : 'leveling|level', 'i'));
    assert.ok(professionGuide.recipes.every(recipe => recipe.specializations.includes(specializationId)), 'crafted examples follow selected specialization');
    for (const recipe of professionGuide.recipes) assert.ok(recipe.relatedEquipment, `${recipe.name} links to its existing Paladin gear record`);
    const html = module.renderLevelingCompanion({
      classId: 'paladin', currentLevel: level, selectedSpecialization: specializationId, guideData,
      storage: { getItem: key => key.endsWith(':paladin') ? JSON.stringify(state) : null }
    });
    assert.match(html, new RegExp(`${paladin.specializations.find(spec => spec.id === specializationId).name} · Professions · Level ${level}`));
    assert.match(html, /data-warrior-professions[^>]*data-specialization=/);
    assert.match(html, /class="wow-warrior-profession-card/);
    assert.match(html, /data-profession-pair="mining-blacksmithing"/);
    assert.match(html, /aria-pressed="true" aria-label="Select Mining \+ Blacksmithing/);
    assert.match(html, /Gathering, crafting, specialization and gold details/);
    assert.match(html, /<h4>Profession rank requirements<\/h4>/);
    assert.match(html, /Artisan<small>Cap 300<\/small>/);
    assert.match(html, /The reviewed Forever overview confirms these camp effects/);
    assert.match(html, /Paladin craft and equipment records/);
    assert.match(html, new RegExp(reference.specializationGuidance[specializationId].title));
    if (specializationId === 'protection') assert.match(html, /Recipe materials are not recorded/i, 'Sageblade material requirements remain explicitly unknown');
    else assert.match(html, /Heavy Thorium Bar/);
    if (level === 15) assert.match(html, /class="wow-warrior-profession-recipe is-upcoming"/, 'higher-level recipes remain listed as upcoming');
    if (level === 60) assert.match(html, /class="wow-warrior-profession-recipe is-available"/, 'level-60 recipes update to currently available');
    assert.doesNotMatch(html, /Warrior craft and equipment records/);
  }

  const holy60 = module.getCompanionPanel({ classId: 'paladin', level: 60, specializationId: 'holy', faction: 'Alliance', tab: 'professions' }, guideData).warriorProfessionGuide;
  assert.deepEqual(holy60.recipes.map(recipe => recipe.name), ['Evergreen Shield']);
  const protection59 = module.getCompanionPanel({ classId: 'paladin', level: 59, specializationId: 'protection', faction: 'Alliance', tab: 'professions' }, guideData).warriorProfessionGuide;
  assert.deepEqual(protection59.recipes.map(recipe => recipe.name), ['Sageblade', 'Evergreen Shield']);
  const retribution60 = module.getCompanionPanel({ classId: 'paladin', level: 60, specializationId: 'retribution', faction: 'Alliance', tab: 'professions' }, guideData).warriorProfessionGuide;
  assert.deepEqual(retribution60.recipes.map(recipe => recipe.name), ['Forest Defender’s Axe']);

  const switched = module.changeCompanionSpecialization({ classId: 'paladin', level: 37, specializationId: 'holy', faction: 'Horde', tab: 'professions' }, 'protection', paladin.specializations);
  assert.equal(switched.level, 37);
  assert.equal(switched.specializationId, 'protection');
  assert.equal(switched.faction, 'Horde');
  assert.equal(module.getCompanionPanel(switched, guideData).warriorProfessionGuide.specialization, 'Protection');

  assert.match(appSource, /paladinProfessions: wowData\.paladinProfessions/);
  assert.match(wowPageSource, /paladinProfessions: data\.paladinProfessions/);
});

test('Hunter Professions uses shared cards, verified pairings and recipes, and updates by level and specialization', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const hunter = wowPack.classes.find(item => item.id === 'hunter');
  const reference = wowPack.hunterProfessions;
  const knownSources = new Set(wowPack.sources.map(source => source.id));
  const guideData = { classRecord: hunter, hunterProfessions: reference, sources: wowPack.sources };
  assert.ok(reference, 'Hunter profession records are loaded');
  assert.deepEqual(reference.recommendations['beast-mastery'], reference.recommendations.marksmanship);
  assert.deepEqual(reference.recommendations['beast-mastery'], reference.recommendations.survival,
    'the source recommends the same Hunter pairings and does not establish spec-specific bonuses');
  for (const pair of reference.combinations) {
    assert.equal(pair.details.length, 4, `${pair.name} compares gathering/crafting, leveling or gear, utility, and trade-offs`);
    assert.ok(pair.sourceIds.length && pair.sourceIds.every(id => knownSources.has(id)), `${pair.name} attribution resolves`);
  }
  for (const recipe of reference.craftExamples) {
    assert.ok(recipe.sourceIds.length && recipe.sourceIds.every(id => knownSources.has(id)), `${recipe.name} attribution resolves`);
    assert.equal(recipe.characterLevelRequired, null, `${recipe.name} does not invent a character-level gate`);
  }
  assert.ok(reference.craftExamples.some(recipe => recipe.name.startsWith('Crafted Light Shot')));
  assert.ok(reference.craftExamples.some(recipe => recipe.name.startsWith('Swiftfeather Arrow')));
  assert.ok(reference.craftExamples.some(recipe => recipe.name === 'Rough Boomstick'));
  assert.match(reference.craftStatus, /No profession-crafted pet food recipe/);
  for (const specialization of Object.values(reference.specializationGuidance)) {
    assert.ok(specialization.sourceIds.every(id => knownSources.has(id)));
  }
  for (const task of reference.checklistTasks) assert.ok(task.sourceIds.every(id => knownSources.has(id)));

  const bandCases = [[15, '1-20'], [30, '21-40'], [50, '41-59'], [60, '60']];
  for (const specialization of hunter.specializations) for (const [level, band] of bandCases) {
    const state = { classId: 'hunter', level, specializationId: specialization.id, faction: 'Alliance', tab: 'professions' };
    const panel = module.getCompanionPanel(state, guideData);
    const guide = panel.warriorProfessionGuide;
    assert.ok(guide, `${specialization.id} opens the shared Professions panel`);
    assert.equal(guide.recommendation, level < 60 ? 'skinning-leatherworking' : 'mining-engineering');
    assert.equal(guide.activity, reference.activityNotes[band]);
    assert.equal(guide.specializationGuidance, reference.specializationGuidance[specialization.id]);
    assert.equal(guide.level, level);
    assert.ok(guide.recipes.every(recipe => recipe.specializations.includes(specialization.id)));

    const storage = { getItem: key => key === 'bm-wow-leveling-companion-v1:hunter' ? JSON.stringify(state) : null };
    const html = module.renderLevelingCompanion({
      classId: 'hunter', currentLevel: level, selectedSpecialization: specialization.id, guideData, storage
    });
    assert.match(html, new RegExp(`${specialization.name} · Professions · Level ${level}`));
    assert.match(html, /data-warrior-professions[^>]*data-specialization=/, 'uses the shared profession renderer markup');
    assert.match(html, /class="wow-warrior-profession-card/);
    assert.match(html, /data-profession-pair="skinning-leatherworking"/);
    assert.match(html, /Hunter leveling, supplies and trade-off details/);
    assert.match(html, /<h4>Profession rank requirements<\/h4>/);
    assert.match(html, /Artisan<small>Cap 300<\/small>/);
    assert.match(html, /Hunter craft and equipment records/);
    assert.match(html, /data-profession-recipe="hunter-craft-rough-boomstick"/);
    assert.match(html, /Copper Tube/);
    assert.match(html, /Character-level requirement not verified/);
    assert.match(html, /data-hunter-profession-checklist/);
    assert.match(html, /data-leveling-checklist-task="hunter-professions-stock-ammo"/);
    assert.doesNotMatch(html, /Warrior camp benefits|Shaman camp benefits|Mage craft and equipment records/);
  }

  const changedAt60 = module.getCompanionPanel({ classId: 'hunter', level: 60, specializationId: 'survival', tab: 'professions' }, guideData).warriorProfessionGuide;
  assert.equal(changedAt60.recommendation, 'mining-engineering', 'the level-60 recommendation replaces the leveling pair');
  const changedAt59 = module.getCompanionPanel({ classId: 'hunter', level: 59, specializationId: 'survival', tab: 'professions' }, guideData).warriorProfessionGuide;
  assert.equal(changedAt59.recommendation, 'skinning-leatherworking', 'the leveling pair remains selected below 60');

  const switched = module.changeCompanionSpecialization({ classId: 'hunter', level: 37, specializationId: 'beast-mastery', faction: 'Horde', tab: 'professions' }, 'survival', hunter.specializations);
  assert.equal(switched.level, 37, 'specialization switching preserves character level');
  assert.equal(switched.specializationId, 'survival');
  assert.equal(switched.faction, 'Horde');
  assert.equal(module.getCompanionPanel(switched, guideData).warriorProfessionGuide.specialization, 'Survival');

  const checklistStorage = new Map();
  const storage = { getItem: key => checklistStorage.get(key) ?? null, setItem: (key, value) => checklistStorage.set(key, value) };
  assert.equal(module.saveWarriorChecklistProgress(['hunter-professions-stock-ammo'], storage, 'hunter'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'hunter'))), ['hunter-professions-stock-ammo']);
  const savedState = { classId: 'hunter', level: 37, specializationId: 'survival', faction: 'Horde', tab: 'professions' };
  const savedHtml = module.renderLevelingCompanion({ classId: 'hunter', currentLevel: 37, selectedSpecialization: 'survival', guideData,
    storage: { getItem: key => key === 'bm-wow-leveling-companion-v1:hunter' ? JSON.stringify(savedState) : checklistStorage.get(key) ?? null }
  });
  assert.match(savedHtml, /data-leveling-checklist-task="hunter-professions-stock-ammo" checked/,
    'the existing Hunter checklist storage preserves a completed profession task');

  assert.match(appSource, /hunterProfessions: wowData\.hunterProfessions/);
  assert.match(wowPageSource, /hunterProfessions: data\.hunterProfessions/);
});

test('Shaman profession recommendations follow specialization and levels 15, 30, 45 and 60', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shaman = wowPack.classes.find(item => item.id === 'shaman');
  const guideData = { classRecord: shaman, shamanProfessions: wowPack.shamanProfessions };
  const expected = {
    elemental: ['herbalism-alchemy', 'herbalism-alchemy', 'mining-engineering', 'mining-engineering'],
    enhancement: ['skinning-leatherworking', 'skinning-leatherworking', 'mining-blacksmithing', 'mining-blacksmithing'],
    restoration: ['herbalism-alchemy', 'herbalism-alchemy', 'herbalism-alchemy', 'herbalism-alchemy']
  };
  for (const [index, level] of [15, 30, 45, 60].entries()) {
    for (const specializationId of ['elemental', 'enhancement', 'restoration']) {
      const panel = module.getCompanionPanel({ classId: 'shaman', level, specializationId, faction: 'Alliance', tab: 'professions' }, guideData);
      assert.ok(panel.warriorProfessionGuide, `${specializationId} at ${level}: ${panel.heading}; keys ${Object.keys(panel).join(',')}`);
      assert.equal(panel.warriorProfessionGuide.recommendation, expected[specializationId][index]);
      assert.equal(panel.warriorProfessionGuide.level, level);
      assert.equal(panel.warriorProfessionGuide.specializationId, specializationId);
      assert.equal(panel.warriorProfessionGuide.reference.rankGates.length, 4);
    }
  }
  assert.equal(wowPack.shamanProfessions.combinations.length, 7);
  assert.ok(wowPack.shamanProfessions.combinations.every(pair => pair.levelingBenefit && pair.healingBenefit && pair.goldPotential && pair.tradeoff && pair.sourceIds.length));
  assert.equal(wowPack.shamanProfessions.craftExamples.length, 0, 'no recipe, materials or gear should be invented without a verified Shaman craft record');
  for (const level of [15, 35, 60]) for (const specializationId of ['elemental', 'enhancement', 'restoration']) {
    const html = module.renderLevelingCompanion({
      classId: 'shaman', currentLevel: level, selectedSpecialization: specializationId,
      guideData, storage: { getItem: () => JSON.stringify({ level, specializationId, tab: 'professions' }) }
    });
    assert.ok(html.includes(`data-specialization="${specializationId}"`), `${specializationId} profession view at ${level}`);
    assert.match(html, /wow-guide-details wow-warrior-profession-details wow-shaman-profession-details"><summary>Leveling, dungeon and trade-off details/);
    assert.match(html, /<dt>Gathering and gold<\/dt>/);
    assert.match(html, /wow-shaman-profession-rank/);
    assert.ok(html.includes('Recommended now'), 'the selected pairing is visibly identified');
  }
});

test('Warrior profession guidance filters craft status by level and changes by specialization', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = { classRecord: warrior, warriorProfessions: wowPack.warriorProfessions, warriorEquipment: wowPack.warriorEquipment, sources: wowPack.sources };
  for (const level of [15, 35, 60]) for (const specializationId of ['arms', 'fury', 'protection']) {
    const html = companionModule.renderLevelingCompanion({
      classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId, guideData,
      storage: { getItem: () => JSON.stringify({ level, specializationId, tab: 'professions' }) }
    });
    assert.ok(html.includes(`data-specialization="${specializationId}"`), `${specializationId} profession content updates at ${level}`);
    assert.ok(html.includes('What should I work on now?') && html.includes('Artisan'), 'rank and level progression is present');
    assert.ok(html.includes('Copper Bar') && html.includes('Weak Flux') && html.includes('Light Leather'), 'known recipe materials render');
    assert.ok(html.includes('Blacksmithing skill is unverified') && html.includes('yellow at 80'), 'minimum crafting skill is not confused with skill-up range');
    assert.ok(html.includes('Two-Hand') && html.includes('10.8 DPS') && html.includes('Crafted with Blacksmithing'), 'craft links to existing equipment stats and acquisition');
    assert.ok(html.includes('wow-warrior-profession-recipe is-available') && html.includes('Available now · character level met'), `level ${level} makes the level-11 craft available`);
    assert.ok(!html.includes('Recipe source and materials are not recorded'));
    const expectedHeading = { arms: 'Arms · weapon progression', fury: 'Fury · damage and supplies', protection: 'Protection · armor and preparation' }[specializationId];
    assert.ok(html.includes(expectedHeading), `${specializationId} guidance is distinct at ${level}`);
  }
  assert.equal(wowPack.warriorProfessions.craftExamples[0].professionSkillRequired, null, 'unverified minimum skill stays unknown');
  assert.equal(wowPack.warriorProfessions.craftExamples[0].skillUpThreshold, 80, 'verified yellow skill-up point is a separate field');
  assert.ok(wowPack.warriorProfessions.craftExamples[0].sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.ok(Object.values(wowPack.warriorProfessions.specializationGuidance).flatMap(entry => entry.sourceIds).every(id => wowPack.sources.some(source => source.id === id)));
});

test('Warrior Stats use sourced, level-aware priorities and explanations for each specialization', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = { classRecord: warrior, sources: wowPack.sources };
  const render = (level, specializationId) => companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId, guideData,
    storage: { getItem: () => JSON.stringify({ level, specializationId, tab: 'stats' }) }
  });
  const priorities = (html) => [...html.matchAll(/class="wow-stat-priority-label">([^<]+)/g)].map(match => match[1]);
  const expected = {
    arms: {
      15: ['Two-handed Weapon DPS', 'Hit Chance', 'Expertise', 'Critical Strike &amp; Agility', 'Strength &amp; Attack Power'],
      35: ['Two-handed Weapon DPS', 'Hit Chance', 'Expertise', 'Critical Strike &amp; Agility', 'Strength &amp; Attack Power'],
      60: ['Two-handed Weapon DPS', 'Hit Chance', 'Expertise', 'Critical Strike', 'Strength']
    },
    fury: {
      15: ['Best available weapon', 'Hit Chance', 'Expertise', 'Strength &amp; Attack Power', 'Critical Strike &amp; Agility'],
      35: ['Both weapon DPS', 'Hit Chance', 'Expertise', 'Strength &amp; Attack Power', 'Critical Strike &amp; Agility'],
      60: ['Both weapon DPS', 'Hit Chance', 'Expertise', 'Critical Strike', 'Strength']
    },
    protection: {
      15: ['Weapon DPS', 'Hit &amp; Expertise', 'Strength &amp; Attack Power', 'Agility &amp; Critical Strike', 'Armor &amp; Stamina', 'Defense, Dodge, Parry &amp; Block', 'Block Value'],
      35: ['Weapon DPS', 'Hit &amp; Expertise', 'Strength &amp; Attack Power', 'Agility &amp; Critical Strike', 'Armor &amp; Stamina', 'Defense, Dodge, Parry &amp; Block', 'Block Value'],
      60: ['Expertise', 'Hit Chance', 'Agility', 'Strength', 'Stamina', 'Stamina', 'Armor', 'Agility', 'Avoidance', 'Defense']
    }
  };
  for (const level of [15, 35, 60]) for (const specializationId of ['arms', 'fury', 'protection']) {
    const html = render(level, specializationId);
    assert.ok(html.includes(`data-stats-specialization="${specializationId}" data-stats-level="${level}"`), `${specializationId} Stats update to level ${level}`);
    assert.deepEqual(priorities(html), expected[specializationId][level], `${specializationId} priority order at level ${level}`);
    assert.ok(html.includes('What should I upgrade next?') && html.includes('When it matters:'), `${specializationId} stat explanations render at level ${level}`);
    assert.ok(level === 60 ? /level-60 (?:raid-)?boss (?:references|contexts)/.test(html) : html.includes('No universal leveling'), `${specializationId} labels applicable or unverified thresholds at level ${level}`);
  }
  const furyBeforeDualWield = render(15, 'fury');
  assert.ok(furyBeforeDualWield.includes('no off-hand priority applies yet'));
  const furyAfterDualWield = render(35, 'fury');
  assert.ok(furyAfterDualWield.includes('fast off-hand') && furyAfterDualWield.includes('slower main hand'));
  assert.ok(warrior.statsGuide.priorities.arms.leveling.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.ok(warrior.statsGuide.priorities.fury.beforeDualWield.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.ok(warrior.statsGuide.priorities.protection.leveling.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
});

test('Shaman Stats update specialization and level, explain stats, use dedicated SVG icons, and handle missing data', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shaman = wowPack.classes.find(item => item.id === 'shaman');
  const guideData = { classRecord: shaman, sources: wowPack.sources };
  const render = (level, specializationId, record = shaman) => module.renderLevelingCompanion({
    classId: 'shaman', currentLevel: level, selectedSpecialization: specializationId, guideData: { classRecord: record, sources: wowPack.sources },
    storage: { getItem: () => JSON.stringify({ level, specializationId, tab: 'stats' }) }
  });
  const labels = (html) => [...html.matchAll(/class="wow-stat-priority-label">([^<]+)/g)].map(match => match[1]);
  const expected = {
    elemental: { 15: 'Elemental · Solo leveling priorities (1–20)', 35: 'Elemental · Solo leveling priorities (21–40)', 45: 'Elemental · Solo leveling priorities (41–59)', 60: 'Elemental · Level 60 spell DPS' },
    enhancement: { 15: 'Enhancement · Solo leveling priorities (1–20)', 35: 'Enhancement · Solo leveling priorities (21–40)', 45: 'Enhancement · Solo leveling priorities (41–59)', 60: 'Enhancement · Level 60 melee DPS' },
    restoration: { 15: 'Restoration · Leveling and dungeon healing (1–20)', 35: 'Restoration · Leveling and dungeon healing (21–40)', 45: 'Restoration · Leveling and dungeon healing (41–59)', 60: 'Restoration · Level 60 dungeon and raid healing' }
  };
  for (const level of [15, 35, 45, 60]) for (const specializationId of ['elemental', 'enhancement', 'restoration']) {
    const html = render(level, specializationId);
    assert.ok(html.includes(`data-stats-specialization="${specializationId}" data-stats-level="${level}"`));
    assert.ok(html.includes(expected[specializationId][level]), `${specializationId} profile updates at ${level}`);
    assert.ok(html.includes('Shaman attributes') && html.includes('When it matters:'));
    assert.ok(html.includes('What should I upgrade next?') && html.includes('Mechanics &amp; context'));
    assert.ok(!html.includes('foreverdb.net/stats'), 'citations stay in source metadata, not repetitive visible labels');
  }
  assert.deepEqual(labels(render(15, 'elemental')).slice(0, 3), ['Spell Damage', 'Critical Strike', 'Hit Chance']);
  assert.deepEqual(labels(render(15, 'enhancement')).slice(0, 3), ['Weapon DPS', 'Intellect', 'Strength']);
  assert.deepEqual(labels(render(60, 'restoration')).slice(0, 3), ['Healing Power', 'Critical Strike', 'Intellect']);
  assert.ok(render(35, 'elemental').includes('general leveling order'), 'range-specific labels do not imply unverified band-specific weights');
  const allIds = shaman.statsGuide.attributes.map(stat => stat.id);
  for (const stat of shaman.statsGuide.attributes) {
    assert.ok(stat.summary && stat.when && stat.sourceIds?.length, `${stat.name} has explanation and attribution`);
    assert.ok(wowPack.sources.some(source => source.id === stat.sourceIds[0]), `${stat.name} source exists`);
  }
  assert.ok(shaman.statsGuide.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  const icons = render(60, 'enhancement');
  for (const id of allIds) assert.ok(icons.includes(`class="wow-stat-symbol is-${id}"`), `${id} has a matching inline SVG stat icon`);
  assert.equal((icons.match(/class="wow-stat-row"/g) || []).length, allIds.length);
  assert.equal((icons.match(/class="wow-stat-symbol is-missing"/g) || []).length, 0);
  assert.ok(!icons.includes('<img'), 'stat rows do not use unrelated spell artwork');
  const restorationLeveling = render(15, 'restoration');
  assert.ok(restorationLeveling.includes('no verified ranking') && !restorationLeveling.includes('wow-stat-priority-rank'), 'unranked Restoration leveling options are not displayed as a stat order');
  const missing = render(35, 'elemental', { ...shaman, statsGuide: undefined });
  assert.ok(missing.includes('Not yet documented for Shaman Elemental.'));
  assert.ok(!missing.includes('data-stats-specialization=') && !missing.includes('wow-stat-row'));
  assert.ok(guideData.classRecord.statsGuide.priorities.elemental.leveling.items.length > 0, 'specialization switching reads each independent profile');
});

test('Mage Stats use source-backed leveling bands and level-60 priorities in the shared renderer', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const mage = wowPack.classes.find(item => item.id === 'mage');
  const guideData = { classRecord: mage, sources: wowPack.sources };
  const render = (level, specializationId) => module.renderLevelingCompanion({
    classId: 'mage', currentLevel: level, selectedSpecialization: specializationId, guideData,
    storage: { getItem: () => JSON.stringify({ level, specializationId, faction: 'Alliance', tab: 'stats' }) }
  });
  const labels = html => {
    const ranked = [...html.matchAll(/class="wow-stat-priority-label">([^<]+)/g)].map(match => match[1]);
    if (ranked.length) return ranked;
    const options = html.match(/class="wow-stat-priority-group"><h4>[^<]+<\/h4><ul>(.*?)<\/ul>/)?.[1] || '';
    return [...options.matchAll(/<li>([^<]+)/g)].map(match => match[1]);
  };
  const expectedLeveling = {
    arcane: ['Spell Power', 'Intellect', 'Spirit', 'Critical Strike', 'Stamina'],
    fire: ['Spell Power', 'Critical Strike', 'Intellect', 'Spirit', 'Stamina'],
    frost: ['Spell Power / Frost Damage', 'Intellect', 'Spirit', 'MP5', 'Stamina']
  };
  const expectedLevel60 = {
    arcane: ['Hit Chance', 'Spell Power / Arcane Damage', 'Critical Strike', 'Intellect', 'Spirit', 'MP5'],
    fire: ['Hit Chance', 'Spell Power / Fire Damage', 'Critical Strike', 'Intellect', 'Spirit', 'MP5'],
    frost: ['Hit Chance', 'Spell Power / Frost Damage', 'Critical Strike', 'Intellect', 'MP5', 'Spirit']
  };
  const bandNames = { 15: '1–20', 35: '21–40', 50: '41–59' };
  for (const specializationId of ['arcane', 'fire', 'frost']) {
    for (const level of [15, 35, 50]) {
      const html = render(level, specializationId);
      assert.match(html, new RegExp(`data-stats-specialization="${specializationId}" data-stats-level="${level}"`));
      assert.ok(html.includes(`${specializationId[0].toUpperCase()}${specializationId.slice(1)} · ${specializationId === 'frost' ? 'Leveling gear options' : 'Leveling priorities'} (${bandNames[level]})`));
      assert.deepEqual(labels(html), expectedLeveling[specializationId], `${specializationId} leveling options at ${level}`);
      assert.match(html, /What should I upgrade next\?/);
      assert.match(html, /When it matters:/);
      assert.match(html, /Mechanics &amp; context/);
      assert.match(html, /no verified ranking|Bars show ordering, not numerical stat weights/i);
    }
    const level60 = render(60, specializationId);
    assert.match(level60, new RegExp(`data-stats-specialization="${specializationId}" data-stats-level="60"`));
    assert.deepEqual(labels(level60), expectedLevel60[specializationId], `${specializationId} level-60 order`);
    assert.match(level60, /The guide’s 17% Hit reference applies to level-63 raid bosses/);
    assert.match(level60, /Mage attributes/);
    assert.equal((level60.match(/class="wow-stat-row"/g) || []).length, 8);
  }

  const arcane = render(35, 'arcane');
  const fire = render(35, 'fire');
  const frost = render(35, 'frost');
  assert.match(arcane, /Arcane’s Meditation and Mage Armor can support Spirit-based Mana regeneration/);
  assert.match(fire, /Fire talents interact with spell criticals through effects such as Heating Up and Ignite/);
  assert.match(frost, /Frost talents and frozen-target interactions can increase the value of spell crit/);
  assert.match(frost, /Leveling options · no verified ranking/);
  assert.doesNotMatch(frost, /class="wow-stat-priority-rank"/);
  const frost60 = render(60, 'frost');
  assert.match(frost60, /Provisional guide order · not verified in-game/);
  assert.match(frost60, /Frost endgame order remains provisional/);
  assert.doesNotMatch(frost60, /class="wow-stat-priority-rank"/);

  const statIds = mage.statsGuide.attributes.map(stat => stat.id);
  assert.deepEqual(statIds, ['spell-power', 'hit-chance', 'critical-strike', 'intellect', 'spirit', 'mp5', 'haste', 'stamina']);
  for (const stat of mage.statsGuide.attributes) {
    assert.ok(stat.summary && stat.sourceIds?.length, `${stat.name} has an explanation and source`);
    assert.ok(stat.whenBySpecialization?.arcane && stat.whenBySpecialization?.fire && stat.whenBySpecialization?.frost, `${stat.name} explains spec relevance`);
    assert.ok(stat.sourceIds.every(id => wowPack.sources.some(source => source.id === id)), `${stat.name} sources resolve`);
  }
  for (const id of statIds) assert.match(render(60, 'arcane'), new RegExp(`class="wow-stat-symbol is-${id}"`));
  assert.ok(mage.statsGuide.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.ok(mage.statsGuide.upgradeSourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.doesNotMatch(render(15, 'arcane'), /foreverdb\.net\/stats|Source ↗/);
  assert.match(render(15, 'arcane'), /Arcane · Stats &amp; Attributes · Level 15/);
});

test('Paladin Stats use sourced specialization guidance, level bands and shared icons', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const paladin = wowPack.classes.find(item => item.id === 'paladin');
  const guideData = { classRecord: paladin, sources: wowPack.sources };
  const render = (level, specializationId) => module.renderLevelingCompanion({
    classId: 'paladin', currentLevel: level, selectedSpecialization: specializationId,
    guideData,
    storage: { getItem: key => key.endsWith(':paladin') ? JSON.stringify({ level, faction: 'Alliance', specializationId, tab: 'stats' }) : null }
  });
  const sourceIds = new Set(wowPack.sources.map(source => source.id));
  const statsGuide = paladin.statsGuide;
  assert.ok(statsGuide, 'Paladin Stats data is attached without replacing other class or Paladin guide sections');
  assert.ok(statsGuide.sourceIds.every(id => sourceIds.has(id)));
  for (const specializationId of ['holy', 'protection', 'retribution']) {
    const priority = statsGuide.priorities[specializationId];
    assert.ok(priority.leveling && priority.level60, `${specializationId} has separate leveling and level-60 profiles`);
    assert.ok(priority.leveling.sourceIds.every(id => sourceIds.has(id)));
    assert.ok(priority.level60.sourceIds.every(id => sourceIds.has(id)));
  }
  const profileLabels = {
    holy: 'Leveling recommendations',
    protection: 'Leveling priorities',
    retribution: 'Leveling priorities'
  };
  for (const [level, band] of [[15, '1–20'], [30, '21–40'], [50, '41–59']]) {
    for (const specializationId of ['holy', 'protection', 'retribution']) {
      const html = render(level, specializationId);
      const name = specializationId[0].toUpperCase() + specializationId.slice(1);
      assert.match(html, new RegExp(`data-stats-specialization="${specializationId}" data-stats-level="${level}"`));
      assert.ok(html.includes(`${name} · ${profileLabels[specializationId]} (${band})`), `${specializationId} shows its ${band} advice`);
      assert.match(html, /Paladin attributes/);
      assert.match(html, /What should I upgrade next\?/);
    }
  }
  assert.match(render(15, 'holy'), /Healing in dungeons/);
  assert.match(render(15, 'holy'), /Questing/);
  assert.match(render(50, 'protection'), /no verified leveling weights/i);
  assert.match(render(50, 'retribution'), /no separate stat weights are verified/i);
  assert.match(render(60, 'holy'), /Holy · Level 60 healing starting order/);
  assert.match(render(60, 'protection'), /Protection · Level 60 balanced tank starting order/);
  assert.match(render(60, 'retribution'), /Retribution · Level 60 melee damage starting order/);
  assert.match(render(60, 'protection'), /Spell Power/);
  assert.match(render(60, 'retribution'), /Expertise for the target/);
  assert.match(render(60, 'holy'), /MP5 is another sustained-Mana option/);
  assert.doesNotMatch(render(60, 'retribution'), /17%|8%|6\.5%/, 'the guide does not display uncontextualized numerical thresholds');

  for (const stat of statsGuide.attributes) {
    assert.ok(stat.summary && stat.when && stat.sourceIds?.length, `${stat.name} has an explanation and source attribution`);
    assert.ok(stat.sourceIds.every(id => sourceIds.has(id)), `${stat.name} source IDs resolve`);
    for (const specializationId of ['holy', 'protection', 'retribution']) assert.ok(stat.whenBySpecialization?.[specializationId], `${stat.name} explains its ${specializationId} relevance`);
  }
  const icons = render(60, 'protection');
  for (const stat of statsGuide.attributes) assert.match(icons, new RegExp(`class="wow-stat-symbol is-${stat.id}"`), `${stat.id} reuses a shared icon`);
  assert.equal((icons.match(/class="wow-stat-symbol is-missing"/g) || []).length, 0);
  assert.match(render(35, 'holy'), /data-stats-specialization="holy" data-stats-level="35"/, 'the guide rerenders for the selected level and specialization');
});

test('shared Stats rows keep icons, labels and descriptions in readable responsive columns', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const classes = ['warrior', 'shaman', 'mage', 'paladin'];
  const levels = [15, 35, 60];
  for (const classId of classes) {
    const classRecord = wowPack.classes.find(record => record.id === classId);
    for (const specialization of classRecord.specializations) for (const level of levels) {
      const html = module.renderLevelingCompanion({
        classId, currentLevel: level, selectedSpecialization: specialization.id,
        guideData: { classRecord },
        storage: { getItem: key => key.endsWith(`:${classId}`)
          ? JSON.stringify({ level, faction: 'Alliance', specializationId: specialization.id, tab: 'stats' }) : null }
      });
      assert.match(html, new RegExp(`data-stats-specialization="${specialization.id}" data-stats-level="${level}"`), `${classId} ${specialization.id} level ${level} renders the selected profile`);
      assert.match(html, /<li class="wow-stat-row" data-stat-id="[^"]+"><span class="wow-stat-symbol is-[^"]+"[^>]*><svg[\s\S]*?<\/svg><\/span><strong>[^<]+<\/strong><span><span>[^<]+<\/span>/,
        `${classId} ${specialization.id} level ${level} keeps icon, stat name and description in their shared row structure`);
    }
  }

  assert.match(portalStyles, /\.wow-stat-row \{[^}]*grid-template-columns:2\.35rem minmax\(7\.5rem,max-content\) minmax\(0,1fr\)/,
    'the stat-name track keeps its intrinsic width instead of shrinking as a small fractional column');
  assert.match(portalStyles, /\.wow-stat-row strong \{[^}]*min-width:max-content;[^}]*white-space:nowrap; word-break:normal; overflow-wrap:normal/,
    'stat labels retain their intrinsic width and cannot break into narrow character columns');
  assert.match(portalStyles, /@media\(max-width:760px\) \{[\s\S]*?\.wow-class-guide \.wow-leveling-companion\[data-guide-design-standard="universal"\] \.wow-stat-row \{ grid-template-columns:2\.35rem minmax\(0,1fr\)/,
    'narrow layouts stack the stat name and description next to the icon');
  assert.match(portalStyles, /\.wow-class-guide \.wow-leveling-companion\[data-guide-design-standard="universal"\] \.wow-stat-row strong,\.wow-class-guide \.wow-leveling-companion\[data-guide-design-standard="universal"\] \.wow-stat-row > span:last-child \{[^}]*word-break:normal; overflow-wrap:normal/,
    'ordinary stat labels wrap at word boundaries');
});

test('unranked Stats recommendations do not receive the ranked three-column row grid', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const paladin = wowPack.classes.find(record => record.id === 'paladin');
  const render = (specializationId, level) => module.renderLevelingCompanion({
    classId: 'paladin', currentLevel: level, selectedSpecialization: specializationId,
    guideData: { classRecord: paladin },
    storage: { getItem: key => key.endsWith(':paladin')
      ? JSON.stringify({ level, faction: 'Alliance', specializationId, tab: 'stats' }) : null }
  });
  const holy = render('holy', 15);
  assert.match(holy, /<section class="wow-stat-priority-group"><h4>Healing in dungeons<\/h4><ul><li>Healing Power<\/li><li>Intellect<\/li>/,
    'Holy leveling recommendations are the renderer’s plain unranked list items');
  assert.match(holy, /<section class="wow-stat-priority-group"><h4>Questing<\/h4><ul><li>Strength<\/li><li>Weapon DPS<\/li>/,
    'the second Holy recommendation card uses the same unranked list structure');
  assert.doesNotMatch(holy, /<ul><li><span class="wow-stat-priority-rank"/,
    'unranked options do not receive ranked-row markup');
  for (const [specializationId, level, label] of [
    ['protection', 35, 'Leveling priorities'], ['retribution', 60, 'Level 60 melee damage starting order']
  ]) {
    assert.match(render(specializationId, level), new RegExp(`${specializationId === 'retribution' ? 'Retribution' : 'Protection'} · ${label}`),
      `${specializationId} keeps its own recommendation heading and selected level`);
  }

  assert.match(portalStyles, /\.wow-stat-priority-group ol > li \{[^}]*grid-template-columns:1\.65rem minmax\(6rem,\.8fr\) minmax\(3\.5rem,1fr\)/,
    'only ranked ordered-list entries receive the rank, label and order-bar grid');
  assert.doesNotMatch(portalStyles, /\.wow-stat-priority-group li \{[^}]*grid-template-columns:/,
    'no broad list-item selector can force unranked labels into the rank column');
  assert.match(portalStyles, /\.wow-stat-priority-group ul > li \{[^}]*overflow-wrap:normal; word-break:normal/,
    'unranked recommendation options use a readable wrapping card rule');
});

test('the class guide requests the current versioned shared stylesheet', async () => {
  const document = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  assert.match(document, /<link rel="stylesheet" href="css\/portal\.css\?v=hunter-talent-icons-20261217">/,
    'shared talent-tree icon styles use the current stylesheet URL');
});

test('Warrior profession guidance uses loaded Forever records and explains when that data is missing', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const html = companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: 18, selectedSpecialization: 'fury',
    guideData: { classRecord: warrior },
    storage: { getItem: () => JSON.stringify({ level: 18, specializationId: 'fury', tab: 'professions' }) }
  });
  assert.match(html, /Fury · Professions · Level 18/);
  assert.match(html, /Verified Warrior profession data is not loaded/);
  assert.doesNotMatch(html, /Mining \+ Blacksmithing/);
  assert.match(appSource, /warriorProfessions:\s*wowData\.warriorProfessions/, 'interactive app setup passes the structured profession records');
  assert.ok(wowPack.warriorProfessions.sourceIds.every(id => wowPack.sources.some(source => source.id === id)), 'underlying profession attributions resolve');
  assert.ok(wowPack.warriorProfessions.combinations.some(pair => pair.id === 'mining-engineering'));
});

test('Warrior and Shaman use the same class-guide renderers at levels 15, 35 and 60', async () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const rendererSource = await readFile(resolve(root, 'dist/js/wow-leveling-companion.js'), 'utf8');
  const warrior = wowPack.classes.find(record => record.id === 'warrior');
  const shaman = wowPack.classes.find(record => record.id === 'shaman');
  const shamanData = companion.buildShamanGuideData({
    classRecord: shaman, wowData: wowPack, clientData: wowClientData, dungeonPreparation: dungeonPrepData
  });
  const warriorData = {
    classRecord: warrior, specializationGuides: warrior.specializationGuides,
    warriorEquipment: wowPack.warriorEquipment, warriorLeveling: wowPack.warriorLeveling,
    warriorProfessions: wowPack.warriorProfessions, dungeons: wowPack.dungeons,
    dungeonIndex: wowPack.warriorLeveling.dungeons, dungeonPreparation: dungeonPrepData,
    sources: wowPack.sources
  };
  for (const [rendererName, call] of [
    ['renderEquipmentRecommendationCard', 'renderEquipmentRecommendationCard(item'],
    ['renderLevelingZoneCard', 'renderLevelingZoneCard(zone'],
    ['renderDungeonRecommendationCard', 'renderDungeonRecommendationCard(dungeon'],
    ['renderProfessionComparisonCard', 'renderProfessionComparisonCard(pair']
  ]) assert.ok(rendererSource.includes(call), `${rendererName} is a shared renderer used by class guides`);

  const tabMarkers = {
    gear: /class="wow-warrior-gear-item/,
    leveling: /class="wow-warrior-level-zone/,
    dungeons: /class="wow-warrior-dungeon-card/,
    professions: /class="wow-warrior-profession-card/
  };
  for (const level of [15, 35, 60]) for (const [classId, specs, guideData] of [
    ['warrior', ['arms', 'fury', 'protection'], warriorData],
    ['shaman', ['elemental', 'enhancement', 'restoration'], shamanData]
  ]) for (const specializationId of specs) for (const [tab, marker] of Object.entries(tabMarkers)) {
    const storage = { getItem: key => key.endsWith(classId === 'warrior' ? ':warrior' : `:shaman:${specializationId}`)
      ? JSON.stringify({ level, faction: 'Alliance', tab, specializationId }) : null };
    const html = companion.renderLevelingCompanion({ classId, currentLevel: level, selectedSpecialization: specializationId, guideData, storage });
    assert.match(html, marker, `${classId} ${specializationId} ${tab} has a shared card at level ${level}`);
    assert.match(html, /data-class-id="(?:warrior|shaman)"/);
  }
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-gear-group \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/, 'the shared gear cards use the desktop grid');
  assert.match(portalStyles, /@media\(max-width:760px\) \{[\s\S]*?\.wow-class-guide \.wow-warrior-gear-group \{ grid-template-columns:minmax\(0,1fr\); \}/, 'shared gear cards collapse to one column on mobile');
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-dungeon-grid \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test('Warrior, Shaman and Mage share one guide shell, control scale, and responsive card contracts', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const classSpecs = {
    warrior: ['arms', 'fury', 'protection'],
    shaman: ['elemental', 'enhancement', 'restoration'],
    mage: ['arcane', 'fire', 'frost'],
    paladin: ['holy', 'protection', 'retribution']
  };
  for (const [classId, specializationIds] of Object.entries(classSpecs)) for (const level of [15, 35, 60]) for (const specializationId of specializationIds) {
    const classRecord = wowPack.classes.find(record => record.id === classId);
    const html = companion.renderLevelingCompanion({
      classId, currentLevel: level, selectedSpecialization: specializationId,
      guideData: { classRecord }, storage: { getItem: () => null }
    });
    assert.match(html, /class="wow-leveling-companion[^\"]*" data-guide-design-standard="universal"/);
    assert.equal((html.match(/role="tab"/g) || []).length, 9, `${classId} has the same nine guide tabs`);
    assert.match(html, new RegExp(`value="${level}"[^>]*data-companion-level-input`));
    assert.match(html, /data-companion-level-step="-1"/);
    assert.match(html, /data-companion-level-step="1"/);
    assert.match(html, new RegExp(`value="${specializationId}" selected`));
  }
  assert.match(portalStyles, /\.wow-class-guide \[data-guide-design-standard="universal"\] \.wow-companion-panel \{ color:#d3dee7; font-size:1rem; line-height:1\.58; \}/);
  assert.match(portalStyles, /\.wow-class-guide \[data-guide-design-standard="universal"\] \.wow-companion-tabs \[role="tab"\] \{ min-height:44px;/);
  assert.match(portalStyles, /\.wow-class-guide \.wow-leveling-companion\[data-guide-design-standard="universal"\] \.wow-warrior-combat-step-content > p[^\{]*\{ font-size:1rem; line-height:1\.55; \}/, 'the shared Combat renderer has readable body text for all classes');
  assert.match(portalStyles, /\.wow-class-guide \.wow-leveling-companion\[data-guide-design-standard="universal"\] \.wow-warrior-overview-points li \{ font-size:1rem; line-height:1\.58; \}/, 'the shared Overview renderer uses the guide reading scale');
  assert.match(portalStyles, /@media\(max-width:760px\)[\s\S]*?\.wow-class-guide \.wow-warrior-gear-group \{ grid-template-columns:minmax\(0,1fr\); \}/);
  assert.match(portalStyles, /@media\(max-width:760px\)[\s\S]*?\.wow-class-guide \.wow-warrior-dungeon-grid \{ grid-template-columns:1fr; \}/);
});

test('Warrior leveling guide filters faction zones, updates by level, shows upcoming ranges, and handles missing data', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = { classRecord: warrior, warriorLeveling: wowPack.warriorLeveling };
  const render = (level, faction, specializationId = 'arms', guide = warrior.specializationGuides.arms.sections.leveling) => companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId,
    guideData: { ...guideData, specializationGuides: warrior.specializationGuides },
    storage: { getItem: () => JSON.stringify({ level, faction, tab: 'leveling', specializationId }) }
  });

  const allianceAt20 = render(20, 'Alliance');
  assert.match(allianceAt20, /Westfall/);
  assert.match(allianceAt20, /Wetlands/);
  assert.doesNotMatch(allianceAt20, /<h5>The Barrens<\/h5>/, 'Horde-only zones are filtered out');
  assert.match(allianceAt20, /Duskwood/);
  assert.match(allianceAt20, /wow-warrior-level-zone is-upcoming/);
  assert.match(allianceAt20, /Shadowfang Keep/);
  assert.match(allianceAt20, /Arms · solo and two-handed weapon focus/);
  assert.match(allianceAt20, /Before moving on/);
  assert.match(allianceAt20, /Alliance level 20 armor chain/);
  assert.doesNotMatch(allianceAt20, /Horde level 20 armor chain/);
  assert.match(allianceAt20, /Bartleby/);
  assert.match(allianceAt20, /Vorlus Vilehoof/);

  const hordeAt20 = render(20, 'Horde');
  assert.match(hordeAt20, /<h5>The Barrens<\/h5>/);
  assert.match(hordeAt20, /Silverpine Forest/);
  assert.doesNotMatch(hordeAt20, /<h5>Westfall<\/h5>/, 'Alliance-only zones are filtered out');
  assert.match(hordeAt20, /Horde level 20 armor chain/);
  assert.doesNotMatch(hordeAt20, /Alliance level 20 armor chain/);
  assert.match(hordeAt20, /Path of Defense/);
  assert.match(hordeAt20, /Ulag the Cleaver/);
  assert.match(hordeAt20, /The Affray on Fray Island/);

  const lowerLevel = render(8, 'Alliance');
  assert.match(lowerLevel, /Level 8/);
  assert.match(lowerLevel, /<h5>Elwynn Forest<\/h5>/);
  assert.match(lowerLevel, /Source-recommended range begins at level 10/);
  const laterLevel = render(35, 'Horde');
  assert.match(laterLevel, /Level 35/);
  assert.match(laterLevel, /<h5>Riverglades<\/h5>/);
  assert.match(laterLevel, /The Drowned City/);

  const missingRanges = companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: 60, selectedSpecialization: 'arms',
    guideData: { classRecord: warrior, specializationGuides: warrior.specializationGuides, warriorLeveling: { zones: [], dungeons: [] } },
    storage: { getItem: () => JSON.stringify({ level: 60, faction: 'Alliance', tab: 'leveling', specializationId: 'arms' }) }
  });
  assert.match(missingRanges, /No faction-matched zone with a verified level range is recorded/);
  assert.match(missingRanges, /No verified dungeon range is recorded for this level/);
  assert.match(missingRanges, /Leveling Checklist/);
  assert.ok(wowPack.warriorLeveling.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.ok(wowPack.warriorLeveling.dungeonSourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  for (const guidance of Object.values(wowPack.warriorLeveling.specializationGuidance)) assert.ok(guidance.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  for (const milestones of Object.values(wowPack.warriorLeveling.specializationMilestones)) for (const milestone of milestones) assert.ok(milestone.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  for (const milestone of wowPack.warriorLeveling.questMilestones) assert.ok(milestone.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.match(appSource, /guideData:\s*\{[\s\S]*?warriorLeveling:\s*wowData\.warriorLeveling/, 'browser rerender initialization receives the same structured data as initial render');

  for (const level of [10, 20, 34, 45, 60]) for (const specializationId of ['arms', 'fury', 'protection']) for (const faction of ['Alliance', 'Horde']) {
    const result = render(level, faction, specializationId);
    assert.match(result, /class="wow-warrior-level-zone is-current"/, `${specializationId} ${faction} has matching zones at level ${level}`);
    assert.match(result, /<h4>Recommended now <span>Level /, `${specializationId} has level-specific zone recommendations at ${level}`);
    if (level < 60) assert.match(result, /class="wow-warrior-level-zone is-upcoming"/, `${specializationId} ${faction} has upcoming zones at level ${level}`);
    else assert.match(result, /No upcoming faction-matched zone range is recorded/, 'level 60 does not invent a future zone');
    if (level < 13) assert.match(result, /No verified dungeon range is recorded for this level/, `${specializationId} ${faction} gets an honest no-match at level ${level}`);
    else assert.match(result, /class="wow-warrior-dungeon-list"/, `${specializationId} ${faction} has relevant dungeons at level ${level}`);
    assert.match(result, new RegExp(`${specializationId === 'arms' ? 'two-handed weapon' : specializationId === 'fury' ? 'damage and Rage focus' : 'defense and dungeon tanking'}`, 'i'), `${specializationId} has distinct leveling guidance`);
  }
  assert.match(render(34, 'Alliance', 'arms'), /milestone-arms-sweeping-strikes/);
  assert.match(render(34, 'Alliance', 'fury'), /milestone-fury-gore-drinker/);
  assert.match(render(34, 'Alliance', 'protection'), /milestone-protection-vanguard/);
});

test('Warrior Arms, Fury and Protection milestones cover the sourced 10–60 progression', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = { classRecord: warrior, specializationGuides: warrior.specializationGuides, warriorLeveling: wowPack.warriorLeveling };
  const expectations = {
    arms: ['arms-improved-overpower', 'arms-spearing-strike', 'arms-sweeping-strikes', 'arms-recklessness', 'arms-reckless-swings'],
    fury: ['fury-gore-drinker', 'fury-whirlwind', 'fury-flurry', 'fury-bloodthirst', 'fury-improved-berserker-rage', 'fury-deflection', 'fury-improved-charge', 'fury-recklessness', 'fury-improved-tactical-mastery', 'fury-anger-management', 'fury-improved-bloodrage', 'fury-enrage'],
    protection: ['protection-revenge', 'protection-shield-block', 'protection-vanguard', 'protection-shield-slam', 'protection-recklessness', 'protection-reckless-swings']
  };
  for (const [specializationId, ids] of Object.entries(expectations)) {
    const milestones = wowPack.warriorLeveling.specializationMilestones[specializationId];
    for (const id of ids) {
      const milestone = milestones.find(item => item.id === id);
      assert.ok(milestone, `${specializationId} contains ${id}`);
      assert.ok(milestone.sourceIds.every(sourceId => wowPack.sources.some(source => source.id === sourceId)), `${id} source attribution resolves`);
      if (id.includes('improved-overpower') || id.endsWith('spearing-strike') || /recklessness|reckless-swings|improved-berserker-rage|deflection|improved-charge|improved-tactical-mastery|anger-management|improved-bloodrage|enrage/.test(id)) {
        assert.ok(milestone.verificationDate && milestone.verificationStatus, `${id} retains verification metadata`);
      }
    }
  }
  for (const level of [10, 20, 30, 40, 50, 60]) for (const specializationId of ['arms', 'fury', 'protection']) {
    const storage = { getItem: key => key.endsWith(':warrior') ? JSON.stringify({ level, faction: 'Alliance', tab: 'leveling', specializationId }) : null };
    const html = module.renderLevelingCompanion({ classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId, guideData, storage });
    assert.match(html, /id="warrior-companion-tab-leveling"[^>]*aria-selected="true"/, `${specializationId} selects the leveling tab at level ${level}`);
    for (const id of expectations[specializationId]) assert.ok(html.includes(`data-warrior-checklist-task="milestone-${id}"`), `${specializationId} milestone ${id} remains in the level-filtered checklist at ${level}`);
    const otherSpecs = Object.keys(expectations).filter(spec => spec !== specializationId);
    for (const otherSpec of otherSpecs) for (const id of expectations[otherSpec]) assert.ok(!html.includes(`data-warrior-checklist-task="milestone-${id}"`), `${specializationId} does not receive ${otherSpec} milestone ${id}`);
  }
});

test('Warrior checklist progress is separate, persistent, manually checked, and grouped by level', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const key = module.WARRIOR_CHECKLIST_STORAGE_KEY;
  const storage = { values: new Map(), getItem(name) { return this.values.get(name) ?? null; }, setItem(name, value) { this.values.set(name, String(value)); } };
  const tasks = [
    { id: 'quest-10', level: 10, category: 'class-quest' },
    { id: 'dungeon-12', level: 12, maxLevel: 18, category: 'dungeon' },
    { id: 'weapon-20', level: 20, category: 'equipment' }
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(module.groupWarriorChecklistTasks(tasks, 12, [], 'all'))), {
    available: ['dungeon-12'].map(id => tasks.find(task => task.id === id)),
    upcoming: [tasks[2]], completed: [tasks[0]]
  });
  assert.deepEqual(JSON.parse(JSON.stringify(module.calculateWarriorChecklistProgress(tasks, ['quest-10']))), { completed: 1, total: 3, percent: 33 });
  assert.deepEqual(JSON.parse(JSON.stringify(module.calculateWarriorChecklistProgress(tasks, []))), { completed: 0, total: 3, percent: 0 }, 'level alone never increases manual completion progress');
  assert.equal(storage.values.has('bm-wow-leveling-companion-v1:warrior'), false, 'checklist state uses its own key and does not alter talents or companion preferences');
  storage.setItem('bm-wow-leveling-companion-v1:warrior', JSON.stringify({ level: 1, faction: 'Alliance', tab: 'leveling', specializationId: 'arms' }));
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = { classRecord: warrior, specializationGuides: warrior.specializationGuides, warriorLeveling: wowPack.warriorLeveling };
  const render = level => {
    storage.setItem('bm-wow-leveling-companion-v1:warrior', JSON.stringify({ level, faction: 'Alliance', tab: 'leveling', specializationId: 'arms' }));
    return module.renderLevelingCompanion({ classId: 'warrior', currentLevel: level, selectedSpecialization: 'arms', guideData, storage });
  };
  assert.match(render(9), /Available Now/);
  assert.doesNotMatch(render(9), /data-warrior-checklist-task="milestone-10-class-quest" checked/);
  assert.equal(module.saveWarriorChecklistProgress(['milestone-10-class-quest'], storage), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage))), ['milestone-10-class-quest']);
  assert.match(render(10), /data-warrior-checklist-task="milestone-10-class-quest" checked/, 'only the manually saved task remains checked when level changes');
  assert.match(render(10), /<small>Completed · Complete the Defensive Stance class quest/);
  const laterLevel = render(20);
  assert.match(laterLevel, /data-warrior-checklist-task="milestone-12-ability-unlock"><span/);
  assert.match(laterLevel, /Earlier level · not checked off/, 'an old unchecked task is not presented as completed');
  const tracker = render(10);
  assert.match(tracker, /<details class="wow-warrior-checklist-group is-available" data-checklist-section="available" open>/, 'Available Now starts expanded and remains a native keyboard-accessible disclosure');
  assert.match(tracker, /<details class="wow-warrior-checklist-group is-upcoming" data-checklist-section="upcoming">/);
  assert.match(tracker, /<details class="wow-warrior-checklist-group is-completed" data-checklist-section="completed">/);
  assert.match(tracker, /1 \/ \d+ tasks complete/);
  assert.match(render(10), /value="class-quest"/);
  assert.match(render(10), /value="dungeon"/);
});

test('shared checklist task labels use a full-width text column for Warrior, Shaman, Mage and Paladin', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const detailedChecklistClasses = new Set(['shaman', 'mage', 'paladin']);
  const guideData = {
    warriorLeveling: wowPack.warriorLeveling,
    shamanLeveling: wowPack.shamanLeveling,
    mageLeveling: wowPack.mageLeveling,
    paladinLeveling: wowPack.paladinLeveling,
    paladinEquipment: wowPack.paladinEquipment,
    sources: wowPack.sources,
    dungeons: wowPack.dungeons
  };

  for (const classId of ['warrior', 'shaman', 'mage', 'paladin']) {
    const classRecord = wowPack.classes.find(record => record.id === classId);
    const specializationId = classRecord.specializations[0].id;
    const html = module.renderLevelingCompanion({
      classId, currentLevel: 15, selectedSpecialization: specializationId,
      guideData: { ...guideData, classRecord, specializationGuides: classRecord.specializationGuides },
      storage: { getItem: key => key.endsWith(`:${classId}`) ? JSON.stringify({ level: 15, faction: 'Alliance', specializationId, tab: 'leveling' }) : null }
    });
    assert.match(html, /data-checklist-section="available" open/);
    assert.match(html, /data-checklist-section="upcoming"/);
    assert.match(html, /data-checklist-section="completed"/);
    if (detailedChecklistClasses.has(classId)) {
      assert.match(html, /<label><input type="checkbox"[^>]*><span class="wow-warrior-checklist-copy">/,
        `${classId} task text follows the checkbox directly, with no empty icon column`);
    } else {
      assert.match(html, /<label><input type="checkbox"[^>]*><span class="wow-warrior-checklist-icon"[^>]*><\/span><span class="wow-warrior-checklist-copy">/,
        'Warrior retains its intentional icon column');
    }
  }

  assert.match(portalStyles, /\.wow-warrior-checklist-item\.wow-shaman-checklist-item label\s*\{[^}]*grid-template-columns:1\.35rem minmax\(0,1fr\)[^}]*align-items:start/,
    'shared detailed checklist items reserve one column for the checkbox and give the rest to task text');
  assert.match(portalStyles, /\.wow-shaman-checklist-copy\s*\{[^}]*word-break:normal[^}]*overflow-wrap:normal/,
    'ordinary task text wraps at word boundaries');
  assert.match(portalStyles, /\.wow-warrior-checklist-group\s*\{[^}]*min-width:0/,
    'expandable checklist groups can shrink to their parent card without fixed heights');
});

test('Warrior class quests filter by faction, specialization and level while preserving checklist IDs', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const records = wowPack.warriorLeveling.classQuests;
  const equipment = [...wowPack.warriorEquipment.items, ...warrior.specializationGuides.arms.sections.gear.equipmentGuide.items];
  assert.ok(records.length >= 8, 'the class quest path covers early stance unlocks through level 60');
  for (const quest of records) {
    assert.ok(quest.sourceUrl && quest.verificationDate && quest.verificationStatus, `${quest.id} retains attribution and reliability metadata`);
    assert.ok(quest.sourceIds.every(id => wowPack.sources.some(source => source.id === id)), `${quest.id} source IDs resolve`);
    for (const itemId of quest.itemIds) assert.ok(equipment.some(item => item.id === itemId && item.questIds?.includes(quest.id)), `${quest.id} links reward ${itemId} to a canonical equipment record`);
  }
  const allianceAtTen = records.filter(quest => quest.factions.includes('Alliance'));
  const hordeAtTen = records.filter(quest => quest.factions.includes('Horde'));
  assert.ok(allianceAtTen.some(quest => quest.id === 'class-quest-10-alliance' && quest.routeOptions.some(route => route.npc === 'Harry Burlguard')));
  assert.ok(hordeAtTen.some(quest => quest.id === 'class-quest-10-horde' && quest.routeOptions.some(route => route.npc === 'Veteran Uzzek')));
  assert.ok(allianceAtTen.find(quest => quest.id === 'class-quest-10-alliance').routeOptions.some(route => route.location.includes('Skyborne')));
  const source = { classRecord: warrior, warriorLeveling: wowPack.warriorLeveling, warriorEquipment: wowPack.warriorEquipment, dungeons: wowPack.dungeons, sources: wowPack.sources, dungeonPreparation: dungeonPrepData };
  for (const faction of ['Alliance', 'Horde']) for (const specializationId of ['arms', 'fury', 'protection']) for (const level of [10, 20, 30, 40, 60]) {
    const storage = { getItem: key => key.endsWith(':warrior') ? JSON.stringify({ level, faction, specializationId, tab: 'leveling' }) : null };
    const html = module.renderLevelingCompanion({ classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId, guideData: source, storage });
    assert.match(html, /Quest route, objectives and rewards/, `${faction} ${specializationId} sees expanded quest guidance at ${level}`);
    assert.match(html, /data-warrior-checklist-task="milestone-10-class-quest"/, 'existing level-10 checklist task ID remains compatible');
    assert.match(html, /class="wow-warrior-checklist-group is-(?:available|upcoming|completed)"/, 'quest checklist retains available/upcoming/completed group states');
    if (level === 10) assert.match(html, /Upcoming · Optional Fire Hardened Mail chain|Upcoming · Optional Brutal Armor chain/, 'level-20 faction chain appears as upcoming');
    if (level === 20) assert.match(html, /Recommended now · Optional Fire Hardened Mail chain|Recommended now · Optional Brutal Armor chain/, 'the matching level-20 faction chain becomes available');
    if (level === 20) assert.ok(faction === 'Alliance' ? !html.includes('Path of Defense') : !html.includes('Fire Hardened Mail'), `${faction} does not see the other faction's class armor chain`);
    if (level === 60 && specializationId !== 'protection') assert.doesNotMatch(html, /Codex of Defense/, `${specializationId} does not see the Protection-specific book reward`);
  }
  const stored = { getItem: key => key === module.WARRIOR_CHECKLIST_STORAGE_KEY ? JSON.stringify(['milestone-10-class-quest'])
    : key.endsWith(':warrior') ? JSON.stringify({ level: 20, faction: 'Alliance', tab: 'leveling', specializationId: 'arms' }) : null };
  const persisted = module.renderLevelingCompanion({ classId: 'warrior', currentLevel: 20, selectedSpecialization: 'arms', guideData: source, storage: stored });
  assert.match(persisted, /data-warrior-checklist-task="milestone-10-class-quest" checked/, 'legacy checklist data remains checked after quest detail expansion');

  const protectionAt54 = module.buildWarriorDungeonPreparation({ level: 54, specializationId: 'protection', faction: 'Alliance' }, source);
  const furyAt54 = module.buildWarriorDungeonPreparation({ level: 54, specializationId: 'fury', faction: 'Alliance' }, source);
  const sunkenTemple = protectionAt54.available.find(dungeon => dungeon.name === 'Sunken Temple');
  assert.ok(sunkenTemple.quests.some(quest => quest.classQuestId === 'class-quest-50-voodoo-feathers'), 'Sunken Temple references the Warrior Voodoo Feathers quest');
  const razorfen = module.buildWarriorDungeonPreparation({ level: 29, specializationId: 'protection', faction: 'Alliance' }, source).available.find(dungeon => dungeon.name === 'Razorfen Kraul');
  assert.ok(razorfen.quests.some(quest => quest.classQuestId === 'class-quest-20-alliance'), 'Razorfen Kraul links the Alliance Warrior armor chain');
  const direMaul = protectionAt54.available.find(dungeon => dungeon.name === 'Dire Maul East');
  assert.ok(direMaul.quests.some(quest => quest.classQuestId === 'class-quest-54-codex-of-defense'));
  assert.ok(!furyAt54.available.find(dungeon => dungeon.name === 'Dire Maul East').quests.some(quest => quest.classQuestId === 'class-quest-54-codex-of-defense'), 'specialization-specific recommendations respect the selected specialization');
});

test('Shaman leveling routes and totem quests filter by faction, level and specialization', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shaman = wowPack.classes.find(record => record.id === 'shaman');
  const guideData = {
    classRecord: shaman,
    shamanGuide: wowPack.shamanGuide,
    shamanLeveling: wowPack.shamanLeveling,
    shamanCombat: wowPack.shamanCombat,
    shamanEquipment: wowPack.shamanEquipment,
    dungeons: [...wowPack.dungeons, ...dungeonPrepData.dungeons],
    sources: wowPack.sources
  };
  const storage = { values: new Map(), getItem(key) { return this.values.get(key) ?? null; }, setItem(key, value) { this.values.set(key, String(value)); } };
  const render = (level, faction, specializationId) => {
    storage.setItem(`bm-wow-leveling-companion-v1:shaman:${specializationId}`, JSON.stringify({ level, faction, tab: 'leveling', specializationId }));
    return module.renderLevelingCompanion({
      classId: 'shaman', currentLevel: level, selectedSpecialization: specializationId,
      guideData, storage
    });
  };

  assert.deepEqual(wowPack.shamanLeveling.routes.map(route => [route.minLevel, route.maxLevel]).filter((range, index, all) => all.findIndex(item => item.join('-') === range.join('-')) === index),
    [[1, 10], [11, 20], [21, 30], [31, 40], [41, 50], [51, 60]], 'route data covers each requested level band');
  for (const level of [10, 15, 20, 30, 35, 40, 50, 60]) for (const faction of ['Alliance', 'Horde']) for (const spec of ['elemental', 'enhancement', 'restoration']) {
    const html = render(level, faction, spec);
    assert.match(html, new RegExp(`data-leveling-class="shaman"`));
    assert.match(html, /Mana pacing|two-handed melee progression|group healing and slower solo play/);
    assert.match(html, /Track milestones manually; level eligibility does not mean a quest is complete/);
    assert.match(html, /class="wow-warrior-checklist wow-shaman-checklist"/);
    assert.match(html, /class="wow-checklist-group-title">Available now<\/span><span class="wow-checklist-group-count">\d+ tasks?<\/span>/);
    assert.match(html, /Show tasks<select/);
    assert.match(html, /tasks complete · \d+%<\/span><progress/);
    assert.match(html, /class="[^"]*wow-shaman-checklist-item[^"]*"[^>]*><label><input type="checkbox"/);
    assert.ok(html.indexOf('Shaman leveling planner') < html.indexOf('Recommended now'), 'the current level plan and faction appear before zone cards');
    assert.match(html, /Current zone band/);
    assert.match(html, /Travel note/);
    assert.match(html, /Focus for this band/);
    assert.match(html, /Before moving on/);
    assert.match(html, /Linked quests, gear and dungeons/);
    assert.match(html, /data-companion-tab="gear"/);
    assert.match(html, /data-companion-tab="dungeons"/);
    assert.ok(html.indexOf('Recommended now') < html.indexOf('Shaman Leveling Checklist'), 'current zone recommendations precede checklist details');
    assert.match(html, /data-quest-kind="totem"/, 'totem quest tasks are identified separately in the checklist');
    assert.match(html, /wow-shaman-quest-kind is-totem">Totem quest/);
    assert.match(html, /<summary>Travel and progression details<\/summary>/, 'zone travel and progression details are expandable');
    assert.match(html, /class="wow-warrior-level-zone-options wow-shaman-zone-options" aria-label="Zone options in this level band"><li>[^<]+<\/li>/, 'source zone options render as individual list items');
    assert.doesNotMatch(html, /Feralas · Tanaris · The Hinterlands/, 'multiple zone names are not concatenated into a route heading');
    assert.doesNotMatch(html, /data-warrior-checklist-task="shaman-quest-[^"]+" checked/, 'eligible Shaman quests are never auto-completed');
    assert.match(html, new RegExp(`${spec === 'restoration' ? 'Restoration' : spec === 'elemental' ? 'Elemental' : 'Enhancement'} · Levels ${level <= 20 ? '1–20' : level <= 40 ? '21–40' : level < 60 ? '41–59' : '60–60'}`));
    const panel = module.getCompanionPanel({ classId: 'shaman', faction, specializationId: spec, level, tab: 'leveling' }, guideData).warriorLeveling;
    assert.equal(panel.levelBand.minLevel, level <= 20 ? 1 : level <= 40 ? 21 : level < 60 ? 41 : 60);
    assert.ok(panel.levelBandGuidance.text && panel.levelBandGuidance.preparation);
    assert.ok(panel.levelBandGuidance.quests.every(quest => quest.factions.includes(faction)));
    assert.ok(panel.levelBandGuidance.equipment.every(item => item.specializations.includes(spec) && (!item.faction || item.faction === faction)));
    assert.ok(panel.levelBandGuidance.dungeons.every(dungeon => dungeon.minLevel <= dungeon.maxLevel));
    assert.ok(panel.routeStops.length, `route stops are recorded at level ${level} for ${faction}`);
    assert.ok(panel.routeStops.every(stop => stop.factions.includes(faction) && stop.hub && stop.questNote && stop.travelAdvice && stop.moveOnWhen));
    assert.ok(panel.routeStops.every(stop => stop.classQuests.every(quest => quest.factions.includes(faction))));
    assert.ok(panel.routeStops.every(stop => stop.quests.every(quest => !quest.faction || quest.faction === faction)));
    assert.ok(panel.routeStops.every(stop => stop.equipment.every(item => !item.faction || item.faction === faction)));
  }
  assert.match(portalStyles, /:is\(\.wow-shaman-companion,\.wow-mage-companion\) \.wow-shaman-leveling \{ gap:1rem; color:#e3eaf0; font:400 1rem\/1\.58 system-ui,sans-serif; \}/);
  assert.match(portalStyles, /\.wow-shaman-leveling \.wow-warrior-leveling-section > h4 \{[^}]*font-size:1\.3rem/);
  assert.match(portalStyles, /\.wow-shaman-plan-facts span \{ color:#d5dfe6; font-size:16px;/);
  assert.match(portalStyles, /\.wow-shaman-leveling \.wow-shaman-leveling-linked-details > summary \{ display:flex; align-items:center; min-height:44px;/);
  assert.match(portalStyles, /\.wow-shaman-leveling \.wow-warrior-level-zone h5 \{[^}]*font-size:1\.2rem/);
  assert.match(portalStyles, /\.wow-shaman-leveling \.wow-shaman-checklist-item label \{[^}]*align-items:start[^}]*min-height:0/);
  assert.match(portalStyles, /@media\(max-width:760px\) \{\s*:is\(\.wow-shaman-companion,\.wow-mage-companion\) \.wow-shaman-leveling \.wow-warrior-level-zones \{ grid-template-columns:1fr; \}/);
  assert.match(portalStyles, /\.wow-shaman-leveling :is\([^}]+summary\):focus-visible \{ outline:2px solid #a8d5fa/);
  for (const band of wowPack.shamanLeveling.levelBands) for (const [spec, rec] of Object.entries(band.specializations)) {
    assert.ok(rec.sourceIds?.length || band.sourceIds.length, `${band.minLevel}-${band.maxLevel} ${spec} recommendation retains source attribution`);
    assert.ok(rec.questIds.every(id => wowPack.shamanLeveling.classQuests.some(quest => quest.id === id)), 'quest references resolve to canonical Shaman quest records');
    assert.ok(rec.equipmentIds.every(id => wowPack.shamanEquipment.items.some(item => item.id === id)), 'equipment references resolve to canonical item records');
    assert.ok(rec.dungeonIds.every(id => wowPack.shamanLeveling.dungeons.some(dungeon => dungeon.id === id)), 'dungeon references resolve to canonical dungeon records');
  }
  const shamanRouteStops = wowPack.shamanLeveling.routeStops;
  const recordedDungeons = new Set([...wowPack.dungeons, ...dungeonPrepData.dungeons, ...wowPack.shamanLeveling.dungeons].map(dungeon => dungeon.id));
  assert.ok(shamanRouteStops.every(stop => stop.dungeonIds.every(id => recordedDungeons.has(id))), 'route dungeon links resolve to existing records');
  assert.ok(shamanRouteStops.every(stop => stop.equipmentIds.every(id => wowPack.shamanEquipment.items.some(item => item.id === id))), 'route equipment links resolve to existing Shaman records');
  assert.ok(shamanRouteStops.every(stop => stop.questReferenceIds.every(id => wowPack.shamanEquipment.questReferences.some(quest => quest.id === id))), 'route quest links resolve to existing quest records');
  assert.ok(wowPack.shamanLeveling.sourceIds.every(id => wowPack.sources.some(source => source.id === id)), 'route source metadata resolves');
  assert.ok(!shamanRouteStops.some(stop => stop.factions.includes('Alliance') && stop.races?.includes('Skyborne')), 'Skyborne Shaman starting route is Horde only');
  assert.ok(shamanRouteStops.some(stop => stop.id === 'zephras-isle' && stop.factions.includes('Horde') && stop.races?.includes('Skyborne')));
  const alliance = render(20, 'Alliance', 'restoration');
  const alliancePanel = module.getCompanionPanel({ classId: 'shaman', faction: 'Alliance', specializationId: 'restoration', level: 20, tab: 'leveling' }, guideData).warriorLeveling;
  assert.equal(alliancePanel.faction, 'Alliance');
  assert.ok(alliancePanel.levelBandGuidance.equipment.some(item => item.id === 'shaman-staff-of-westfall'));
  assert.ok(!alliancePanel.levelBandGuidance.equipment.some(item => item.id === 'shaman-crescent-staff'));
  assert.match(alliance, /Hervdana Saegrund/);
  assert.match(alliance, /Westfall/);
  assert.doesNotMatch(alliance, /Brine/);
  const horde = render(20, 'Horde', 'enhancement');
  assert.equal(module.getCompanionPanel({ classId: 'shaman', faction: 'Horde', specializationId: 'enhancement', level: 20, tab: 'leveling' }, guideData).warriorLeveling.faction, 'Horde');
  assert.match(horde, /Brine/);
  assert.match(horde, /Silverpine Forest/);
  assert.doesNotMatch(horde, /Hervdana Saegrund/);
  const enhancement = module.getCompanionPanel({ classId: 'shaman', faction: 'Horde', specializationId: 'enhancement', level: 30, tab: 'leveling' }, guideData).warriorLeveling;
  const elemental = module.getCompanionPanel({ classId: 'shaman', faction: 'Horde', specializationId: 'elemental', level: 30, tab: 'leveling' }, guideData).warriorLeveling;
  assert.ok(enhancement.levelBandGuidance.equipment.some(item => item.specializations.includes('enhancement')));
  assert.ok(elemental.levelBandGuidance.equipment.every(item => item.specializations.includes('elemental')));
  assert.notEqual(enhancement.levelBandGuidance.text, elemental.levelBandGuidance.text, 'specialization selection updates the recommendations');
  assert.match(render(30, 'Alliance', 'elemental'), /shaman-quest-call-of-air/);
  assert.match(render(40, 'Horde', 'enhancement'), /Razorfen Kraul/);
  assert.match(render(50, 'Alliance', 'restoration'), /Sunken Temple/);
  assert.match(render(60, 'Horde', 'enhancement'), /Scholomance/i);

  const elementalMilestones = module.getCompanionPanel({ classId: 'shaman', faction: 'Alliance', specializationId: 'elemental', level: 52, tab: 'leveling' }, guideData).warriorLeveling.checklistTasks;
  const enhancementMilestones = module.getCompanionPanel({ classId: 'shaman', faction: 'Horde', specializationId: 'enhancement', level: 52, tab: 'leveling' }, guideData).warriorLeveling.checklistTasks;
  const restorationMilestones = module.getCompanionPanel({ classId: 'shaman', faction: 'Horde', specializationId: 'restoration', level: 52, tab: 'leveling' }, guideData).warriorLeveling.checklistTasks;
  assert.ok(elementalMilestones.some(task => task.id === 'shaman-elemental-level-40-lightning-mastery'));
  assert.ok(!elementalMilestones.some(task => task.id === 'shaman-restoration-level-40-riptide' || task.id === 'shaman-enhancement-level-40-farseer'));
  assert.ok(enhancementMilestones.some(task => task.id === 'shaman-enhancement-level-40-farseer'));
  assert.ok(!enhancementMilestones.some(task => task.id === 'shaman-elemental-level-40-lightning-mastery' || task.id === 'shaman-restoration-level-40-riptide'));
  assert.ok(restorationMilestones.some(task => task.id === 'shaman-restoration-level-40-riptide'));
  assert.ok(!restorationMilestones.some(task => task.id === 'shaman-elemental-level-40-lightning-mastery' || task.id === 'shaman-enhancement-level-40-farseer'));

  for (const quest of wowPack.shamanLeveling.classQuests) {
    assert.ok(quest.sourceIds.every(id => wowPack.sources.some(source => source.id === id)), `${quest.id} source IDs resolve`);
    assert.ok(quest.verificationDate && quest.verificationStatus, `${quest.id} preserves verification metadata`);
    for (const combatId of quest.combatIds || []) assert.ok(wowPack.shamanCombat.totems.some(totem => totem.id === combatId), `${quest.id} links to canonical Combat & Totems record ${combatId}`);
    for (const itemId of quest.rewardsEquipmentIds) {
      const equipment = wowPack.shamanEquipment.items.find(item => item.id === itemId);
      assert.ok(equipment && quest.questReferenceIds.some(id => equipment.questIds?.includes(id)), `${quest.id} links to canonical equipment ${itemId}`);
    }
    for (const dungeonId of quest.dungeonIds || []) {
      assert.ok(dungeonPrepData.dungeons.some(dungeon => dungeon.id === dungeonId), `${quest.id} links to recorded dungeon ${dungeonId}`);
    }
  }
  assert.equal(wowPack.shamanLeveling.classQuests.find(quest => quest.id === 'the-tempests-weapons').recommendedCompletionLevel, 40);
  assert.deepEqual(wowPack.shamanLeveling.classQuests.find(quest => quest.id === 'call-of-earth').factions, ['Alliance', 'Horde']);
  assert.ok(wowPack.shamanLeveling.classQuests.some(quest => quest.name === 'Mastering the Elements' && quest.factions.includes('Alliance')));
  assert.ok(wowPack.shamanLeveling.classQuests.some(quest => quest.name === 'Elemental Mastery' && quest.factions.includes('Horde')));
  assert.ok(wowPack.shamanLeveling.classQuests.some(quest => quest.name === 'Da Voodoo'));
  assert.ok(wowPack.shamanLeveling.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  const linkedQuests = new Set(wowPack.shamanLeveling.classQuests.flatMap(quest => quest.questReferenceIds));
  const relatedDungeons = [...wowPack.dungeons, ...dungeonPrepData.dungeons];
  for (const dungeon of wowPack.shamanLeveling.dungeons) {
    const record = relatedDungeons.find(item => item.id === dungeon.id);
    if (record) assert.ok(record.name, `${dungeon.id} uses its canonical dungeon record`);
    for (const questId of dungeon.questIds) assert.ok(linkedQuests.has(questId) || wowPack.shamanEquipment.questReferences.some(quest => quest.id === questId), `${dungeon.id} quest ${questId} resolves to Shaman quest or equipment data`);
  }
  assert.deepEqual(wowPack.shamanLeveling.classQuests.find(quest => quest.id === 'the-tempests-weapons').dungeonNames, ['Razorfen Kraul'], 'do not create a dungeon link when this wiki has no matching preparation record');
  assert.match(appSource, /buildShamanGuideData\(\{/);
});

test('Shaman checklist progress persists under its own class key and remains manual across levels', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const storage = { values: new Map(), getItem(key) { return this.values.get(key) ?? null; }, setItem(key, value) { this.values.set(key, String(value)); } };
  const taskId = 'shaman-quest-call-of-fire';
  const stepId = 'shaman-quest-call-of-fire:step:materials';
  assert.equal(module.saveWarriorChecklistProgress([taskId, stepId], storage, 'shaman'), true);
  assert.equal(module.SHAMAN_CHECKLIST_STORAGE_KEY, 'bm-shaman-leveling-checklist-v1');
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'shaman'))), [taskId, stepId]);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'warrior'))), []);
  assert.equal(storage.values.has(module.WARRIOR_CHECKLIST_STORAGE_KEY), false);
  assert.equal(module.saveWarriorChecklistProgress([taskId], storage, 'warrior'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'shaman'))), [taskId, stepId], 'Warrior progress writes cannot overwrite Shaman progress');
  const shaman = wowPack.classes.find(record => record.id === 'shaman');
  const level38 = module.loadCompanionState('shaman', { level: 38, faction: 'Alliance', specializationId: 'elemental', tab: 'leveling' }, shaman.specializations, storage, false);
  const switched = module.changeCompanionSpecialization(level38, 'restoration', shaman.specializations, storage);
  assert.equal(switched.level, 38, 'specialization switching preserves the selected level');
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'shaman'))), [taskId, stepId], 'spec switching does not change Shaman checklist progress');
  storage.setItem('bm-wow-leveling-companion-v1:shaman:elemental', JSON.stringify({ level: 20, faction: 'Alliance', tab: 'leveling', specializationId: 'elemental' }));
  const rendered = module.renderLevelingCompanion({ classId: 'shaman', currentLevel: 20, selectedSpecialization: 'elemental', guideData: { classRecord: shaman, shamanLeveling: wowPack.shamanLeveling }, storage });
  assert.match(rendered, new RegExp(`data-warrior-checklist-task="${taskId}"[^>]* checked`), 'quest completion is restored after a refresh');
  assert.match(rendered, new RegExp(`data-warrior-checklist-task="${stepId}"[^>]* checked`), 'individual step progress is restored after a refresh');
  assert.match(rendered, /class="wow-checklist-group-count">\d+ tasks?<\/span>/, 'checklist group counts use readable task labels');
});

test('Warrior dungeon preparation filters by level, changes with specialization, and saves checklist independently', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = {
    classRecord: warrior,
    specializationGuides: warrior.specializationGuides,
    warriorLeveling: wowPack.warriorLeveling,
    warriorEquipment: wowPack.warriorEquipment,
    dungeons: wowPack.dungeons,
    sources: wowPack.sources,
    dungeonPreparation: dungeonPrepData
  };
  const atLevel = module.buildWarriorDungeonPreparation({ level: 18, specializationId: 'arms', faction: 'Alliance' }, guideData);
  assert.ok(atLevel.available.some(dungeon => dungeon.name === 'Hall of Thanes'));
  assert.ok(atLevel.comingUp.some(dungeon => dungeon.name === 'Shadowfang Keep'));
  assert.ok(!atLevel.available.some(dungeon => dungeon.name === 'Blackfathom Deeps'), 'a dungeon outside the verified range is not recommended yet');
  const horde = module.buildWarriorDungeonPreparation({ level: 22, specializationId: 'arms', faction: 'Horde' }, guideData);
  const alliance = module.buildWarriorDungeonPreparation({ level: 22, specializationId: 'arms', faction: 'Alliance' }, guideData);
  assert.ok(horde.available.find(dungeon => dungeon.name === 'Shadowfang Keep').quests.length > 0);
  assert.equal(alliance.available.find(dungeon => dungeon.name === 'Shadowfang Keep').quests.length, 0, 'quest records follow the selected faction');
  assert.match(alliance.available.find(dungeon => dungeon.name === 'Deadmines').entrance, /Moonbrook/);

  const arms = module.buildWarriorDungeonPreparation({ level: 30, specializationId: 'arms', faction: 'Alliance' }, guideData);
  const fury = module.buildWarriorDungeonPreparation({ level: 30, specializationId: 'fury', faction: 'Alliance' }, guideData);
  const protection = module.buildWarriorDungeonPreparation({ level: 30, specializationId: 'protection', faction: 'Alliance' }, guideData);
  assert.equal(arms.preparation.label, 'DPS preparation');
  assert.match(arms.preparation.advice, /two-handed weapon/);
  assert.equal(fury.preparation.label, 'DPS preparation');
  assert.match(fury.preparation.advice, /Dual Wield/);
  assert.equal(protection.preparation.label, 'Tank preparation');
  assert.match(module.buildWarriorDungeonPreparation({ level: 13, specializationId: 'protection', faction: 'Alliance' }, guideData).preparation.advice, /strongest current two-handed weapon/);
  assert.match(protection.preparation.advice, /one-handed weapon and shield/);
  assert.ok(fury.available.find(dungeon => dungeon.name === 'Razorfen Kraul').equipment.some(item => item.name === 'Pronged Reaver'));
  assert.ok(protection.available.find(dungeon => dungeon.name === 'Blackfathom Deeps').equipment.some(item => item.name === 'Darkwater Talwar'));
  const darkwater = protection.available.find(dungeon => dungeon.name === 'Blackfathom Deeps').equipment.find(item => item.name === 'Darkwater Talwar');
  assert.equal(darkwater.boss, 'Lady Sarevess');
  assert.equal(darkwater.slot, 'Main Hand');
  assert.ok(darkwater.stats.some(stat => stat.includes('17.0')), JSON.stringify(darkwater));
  assert.deepEqual(darkwater.specializations, ['protection']);
  assert.equal(darkwater.equipmentId, 'darkwater-talwar');
  const armsDrops = arms.available.find(dungeon => dungeon.name === 'Blackfathom Deeps').equipment;
  assert.ok(armsDrops.some(item => item.name === 'Strike of the Hydra' && /Aku.?mai/.test(item.boss) && item.slot === 'Two-Hand'));

  const gearRecords = [...wowPack.warriorEquipment.items, ...warrior.specializationGuides.arms.sections.gear.equipmentGuide.items];
  for (const drop of dungeonPrepData.warriorPreparation.equipmentDrops) {
    assert.ok(wowPack.warriorEquipment.items.some(item => item.id === drop.id), `${drop.name} reuses a canonical Warrior equipment ID`);
  }
  for (const level of [15, 20, 35, 45, 60]) for (const specializationId of ['arms', 'fury', 'protection']) {
    const view = module.buildWarriorDungeonPreparation({ level, specializationId, faction: 'Alliance' }, guideData);
    assert.ok(view.level === level && view.specializationId === specializationId);
    if ([15, 35, 60].includes(level)) {
      const stateStorage = { getItem: () => JSON.stringify({ level, faction: 'Alliance', tab: 'dungeons', specializationId }) };
      const html = module.renderLevelingCompanion({ classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId, guideData, storage: stateStorage });
      assert.match(html, /<article class="wow-warrior-dungeon-card[^\"]*"><details class="wow-warrior-dungeon-details"><summary>/, `${specializationId} Warrior dungeon cards render at level ${level}`);
      assert.match(html, /<section class="wow-warrior-dungeon-checklist" aria-label="[^"]+ preparation checklist">/, 'Warrior checklist stays alongside the expandable dungeon details');
    }
    for (const dungeon of [...view.available, ...view.comingUp]) {
      const linkedIds = dungeon.equipment.map(item => item.equipmentId);
      assert.equal(linkedIds.length, new Set(linkedIds).size, `${dungeon.name} avoids duplicate loot records`);
      for (const item of dungeon.equipment) {
        assert.ok(item.equipmentId && gearRecords.some(record => record.id === item.equipmentId), `${item.name} links to an equipment record`);
        assert.ok(item.specializations.includes(specializationId), `${item.name} is suitable for ${specializationId}`);
        assert.ok(!item.faction || item.faction === view.faction, `${item.name} matches the selected faction`);
      }
    }
  }
  const cityFury = module.buildWarriorDungeonPreparation({ level: 35, specializationId: 'fury', faction: 'Alliance' }, guideData)
    .available.find(dungeon => dungeon.id === 'drowned-city');
  const bloodslash = cityFury.equipment.find(item => item.equipmentId === 'bloodslash-axe');
  assert.equal(bloodslash.boss, 'Zul’Alai');
  assert.equal(bloodslash.slot, 'One-Hand');
  assert.equal(bloodslash.requiredLevel, 34);
  const kroldokProtection = module.buildWarriorDungeonPreparation({ level: 45, specializationId: 'protection', faction: 'Horde' }, guideData)
    .available.find(dungeon => dungeon.id === 'kroldok-stronghold');
  assert.ok(kroldokProtection.equipment.some(item => item.equipmentId === 'kroldok-warplate-chest' && item.boss === 'Nar’gurk'));
  const arms60 = module.buildWarriorDungeonPreparation({ level: 60, specializationId: 'arms', faction: 'Alliance' }, guideData);
  assert.ok(arms60.available.find(dungeon => dungeon.id === 'shapers-terrace').equipment.some(item => item.equipmentId === 'hammer-of-thundering-hooves'));
  const fury60 = module.buildWarriorDungeonPreparation({ level: 60, specializationId: 'fury', faction: 'Alliance' }, guideData);
  assert.ok(fury60.available.find(dungeon => dungeon.id === 'shapers-terrace').equipment.some(item => item.equipmentId === 'cinderedge-crescent'));
  const protection60 = module.buildWarriorDungeonPreparation({ level: 60, specializationId: 'protection', faction: 'Alliance' }, guideData);
  assert.ok(protection60.available.find(dungeon => dungeon.id === 'shapers-terrace').equipment.some(item => item.equipmentId === 'raptorscale-bulwark'));
  const allianceHall = module.buildWarriorDungeonPreparation({ level: 20, specializationId: 'fury', faction: 'Alliance' }, guideData)
    .available.find(dungeon => dungeon.id === 'hall-of-thanes');
  const hordeHall = module.buildWarriorDungeonPreparation({ level: 20, specializationId: 'fury', faction: 'Horde' }, guideData)
    .available.find(dungeon => dungeon.id === 'hall-of-thanes');
  assert.ok(allianceHall.equipment.some(item => item.equipmentId === 'durgen-crescent-axe'));
  assert.ok(!hordeHall.equipment.some(item => item.equipmentId === 'durgen-crescent-axe'));

  const storage = { values: new Map(), getItem(name) { return this.values.get(name) ?? null; }, setItem(name, value) { this.values.set(name, String(value)); } };
  const key = module.WARRIOR_DUNGEON_PROGRESS_STORAGE_KEY;
  const progress = { 'deadmines:run': true, 'deadmines:quests': false, 'deadmines:gear': true };
  assert.equal(module.saveWarriorDungeonProgress(progress, storage), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorDungeonProgress(storage))), progress);
  assert.equal(storage.values.has(module.WARRIOR_CHECKLIST_STORAGE_KEY), false, 'dungeon completion uses a separate key from the leveling checklist');

  storage.setItem('bm-wow-leveling-companion-v1:warrior', JSON.stringify({ level: 18, faction: 'Alliance', tab: 'dungeons', specializationId: 'arms' }));
  const rendered = module.renderLevelingCompanion({ classId: 'warrior', currentLevel: 18, selectedSpecialization: 'arms', guideData, storage });
  assert.match(rendered, /data-companion-tab="dungeons"/);
  assert.match(rendered, /data-dungeon-task="deadmines:run" checked/);
  assert.match(rendered, /Before You Enter · Arms · DPS preparation/);
  assert.match(rendered, /Recommended at your level/);
  assert.match(rendered, /Faction quest records/);
  assert.match(rendered, /<details class="wow-warrior-dungeon-details">/);
  assert.match(rendered, /Warrior Loot/);
  assert.match(rendered, /Rewards:/);
  assert.match(rendered, /Before You Enter · Arms/);
  assert.doesNotMatch(rendered, /Sources:/);
  storage.setItem('bm-wow-leveling-companion-v1:warrior', JSON.stringify({ level: 17, faction: 'Alliance', tab: 'dungeons', specializationId: 'fury' }));
  const earlyRendered = module.renderLevelingCompanion({ classId: 'warrior', currentLevel: 17, selectedSpecialization: 'fury', guideData, storage });
  assert.match(earlyRendered, /Buzz Saw[\s\S]*?Required level:<\/b> Level 18 · upcoming/, 'dungeon drops distinguish item requirements from dungeon range recommendations');
  assert.match(earlyRendered, /data-equipment-id="buzz-saw"/);
  storage.setItem('bm-wow-leveling-companion-v1:warrior', JSON.stringify({ level: 30, faction: 'Alliance', tab: 'dungeons', specializationId: 'protection' }));
  const protectionRendered = module.renderLevelingCompanion({ classId: 'warrior', currentLevel: 30, selectedSpecialization: 'protection', guideData, storage });
  assert.match(protectionRendered, /Slot:<\/b> Main Hand/);
  assert.match(protectionRendered, /Lady Sarevess/);
  assert.match(portalStyles, /\.wow-warrior-facts \{ gap:\.6rem 1rem; \}/, 'mobile fact spacing declaration parses as two CSS gap values');
  assert.match(portalStyles, /\.wow-warrior-nav button \{ min-height:46px; padding:\.5rem \.35rem; \}/, 'mobile navigation padding declaration parses as two CSS values');
  const otherClass = module.renderLevelingCompanion({ classId: 'paladin', currentLevel: 18, guideData: { classRecord: wowPack.classes.find(item => item.id === 'paladin') }, storage: { getItem: () => null } });
  assert.match(otherClass, /data-companion-tab="dungeons"/, 'Paladin foundation includes the shared dungeon tab');
  assert.match(otherClass, /data-companion-tab="combat"/, 'Paladin foundation includes the shared combat tab');
  assert.match(otherClass, /data-companion-tab="gold-farming"/, 'the reusable gold farming tab is available for future class records');
});

test('Mage dungeon guide uses shared cards, level and faction filtering, verified quest/drop links and independent checklist storage', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const mage = wowPack.classes.find(item => item.id === 'mage');
  const guideData = {
    classRecord: mage,
    mageLeveling: wowPack.mageLeveling,
    mageCombat: wowPack.mageCombat,
    mageEquipment: wowPack.mageEquipment,
    warriorLeveling: wowPack.warriorLeveling,
    dungeonPreparation: dungeonPrepData,
    dungeons: [...wowPack.dungeons, ...dungeonPrepData.dungeons],
    combatCatalog: wowClientData,
    talentClass: wowClientData.classes.find(item => item.id === 'mage'),
    sources: wowPack.sources
  };
  const storage = { values: new Map(), getItem(key) { return this.values.get(key) ?? null; }, setItem(key, value) { this.values.set(key, String(value)); } };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

  for (const specializationId of ['arcane', 'fire', 'frost']) for (const level of [15, 35, 60]) for (const faction of ['Alliance', 'Horde']) {
    const state = { level, specializationId, faction, tab: 'dungeons' };
    const projection = module.buildMageDungeonPreparation(state, guideData);
    const panel = module.getCompanionPanel(state, guideData);
    assert.equal(panel.warriorDungeons.className, 'Mage');
    assert.equal(panel.warriorDungeons.specializationId, specializationId);
    assert.ok(projection.available.every(dungeon => level >= dungeon.minLevel && level <= dungeon.maxLevel));
    assert.ok(projection.comingUp.every(dungeon => dungeon.minLevel > level));
    assert.ok(projection.available.length || projection.comingUp.length, `${specializationId} level ${level} has a current or upcoming route`);
    assert.ok(projection.preparation.advice.includes('Current guide-listed tools') || projection.preparation.advice.includes('No named') || projection.preparation.advice.includes('No named control'), 'level-aware prep copy is produced for every spec and level');
    for (const dungeon of [...projection.available, ...projection.comingUp]) {
      assert.ok(dungeon.equipment.every(item => item.specializations.includes(specializationId) && (!item.faction || item.faction === faction)));
      assert.ok(dungeon.quests.every(quest => quest.factions?.includes(faction)));
      assert.ok(dungeon.equipment.every(item => item.acquisitionType !== 'boss-drop' || item.boss), 'only actual boss-drop records get a boss relationship');
    }
    storage.setItem('bm-wow-leveling-companion-v1:mage', JSON.stringify({ ...state }));
    const rendered = module.renderLevelingCompanion({ classId: 'mage', currentLevel: level, selectedSpecialization: specializationId, guideData, storage });
    assert.match(rendered, /data-companion-tab="dungeons"/);
    assert.match(rendered, /class="wow-warrior-dungeons" data-warrior-dungeons/);
    assert.match(rendered, /class="wow-warrior-dungeon-grid"/);
    assert.match(rendered, /class="wow-warrior-dungeon-card/);
    assert.match(rendered, /class="wow-warrior-dungeon-details"/);
    assert.match(rendered, /data-dungeon-task="[^"]+:run"/);
    assert.match(rendered, new RegExp(`${specializationId[0].toUpperCase()}${specializationId.slice(1)} preparation`));
    assert.doesNotMatch(rendered, /Sources:/);
  }

  const allianceEarly = module.buildMageDungeonPreparation({ level: 15, specializationId: 'arcane', faction: 'Alliance' }, guideData);
  const hall = allianceEarly.available.find(item => item.id === 'hall-of-thanes');
  assert.ok(hall.equipment.some(item => item.name === 'Fang of Magmatus' && item.boss === 'Magmatus'));
  assert.ok(hall.equipment.some(item => item.name === 'Deepblaze' && item.acquisitionType === 'quest-reward' && !item.boss), 'quest rewards remain distinct from boss drops');
  assert.ok(hall.equipment.every(item => item.sourceUrl && item.sourceIds.length));
  assert.ok(!module.buildMageDungeonPreparation({ level: 15, specializationId: 'arcane', faction: 'Horde' }, guideData).available.find(item => item.id === 'hall-of-thanes')?.equipment.some(item => item.faction === 'Alliance'));
  const level35 = module.buildMageDungeonPreparation({ level: 35, specializationId: 'fire', faction: 'Alliance' }, guideData);
  assert.ok(level35.available.some(dungeon => dungeon.equipment.some(item => item.name === 'Bloodmage Mantle')));
  const level60 = module.buildMageDungeonPreparation({ level: 60, specializationId: 'frost', faction: 'Alliance' }, guideData);
  assert.ok(level60.available.some(dungeon => dungeon.quests.some(quest => quest.name === 'Arcane Refreshment')));
  const uldamanQuest = module.buildMageDungeonPreparation({ level: 45, specializationId: 'arcane', faction: 'Alliance' }, guideData).available.find(item => item.name === 'Uldaman')?.quests;
  assert.ok(uldamanQuest?.some(quest => quest.name === 'Celestial Power' && /Choice of Celestial Orb or Celestial Stave/.test(quest.rewards)));

  const savedProgress = { 'hall-of-thanes:run': true, 'hall-of-thanes:quests': true, 'hall-of-thanes:gear': false };
  assert.equal(module.saveMageDungeonProgress(savedProgress, storage), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadMageDungeonProgress(storage))), savedProgress);
  assert.equal(storage.values.has(module.WARRIOR_DUNGEON_PROGRESS_STORAGE_KEY), false, 'Mage checklist state cannot overwrite Warrior completion');
  assert.equal(storage.values.has(module.SHAMAN_DUNGEON_PROGRESS_STORAGE_KEY), false, 'Mage checklist state cannot overwrite Shaman completion');
  storage.setItem('bm-wow-leveling-companion-v1:mage', JSON.stringify({ level: 15, faction: 'Alliance', tab: 'dungeons', specializationId: 'arcane' }));
  const restored = module.renderLevelingCompanion({ classId: 'mage', currentLevel: 15, selectedSpecialization: 'arcane', guideData, storage });
  assert.doesNotMatch(restored, /Enhancement Shaman leveling weapon/, 'class-specific notes from the shared dungeon dataset do not leak into Mage advice');
  assert.match(restored, /data-dungeon-task="hall-of-thanes:run" checked/);
  assert.match(restored, /Target Mage equipment obtained/);
  assert.match(restored, /<a href="https:\/\/www\.wowhead\.com\/forever\/item=/, 'verified item links remain directly available inside shared reward rows');
  assert.match(restored, /data-companion-tab="gear">Compare in Weapons &amp; Gear/);
  assert.match(portalStyles, /@media\(max-width:580px\) \{\s*\.wow-class-guide \.wow-warrior-dungeon-grid \{ grid-template-columns:1fr; \}/);
  assert.match(appSource, /mageEquipment: wowData\.mageEquipment,[\s\S]{0,100}dungeonPreparation: wowDungeonPrep/);
  assert.match(wowPageSource, /mageEquipment: data\.mageEquipment,[\s\S]{0,100}dungeonPreparation,/);
});

test('Paladin dungeon guide reuses shared cards with level/spec filtering and persistent independent checklist state', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const paladin = wowPack.classes.find(item => item.id === 'paladin');
  const guideData = {
    classRecord: paladin,
    dungeonIndex: wowPack.warriorLeveling.dungeons,
    paladinDungeonGuide: wowPack.paladinDungeonGuide,
    paladinDungeonEquipment: wowPack.paladinEquipment,
    dungeonPreparation: dungeonPrepData,
    dungeons: [...wowPack.dungeons, ...dungeonPrepData.dungeons],
    sources: wowPack.sources
  };
  const storage = { values: new Map(), getItem(key) { return this.values.get(key) ?? null; }, setItem(key, value) { this.values.set(key, String(value)); } };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

  for (const specializationId of ['holy', 'protection', 'retribution']) for (const level of [15, 30, 50, 60]) {
    const state = { level, specializationId, faction: 'Alliance', tab: 'dungeons' };
    const projection = module.buildPaladinDungeonPreparation(state, guideData);
    const panel = module.getCompanionPanel(state, guideData);
    assert.equal(panel.warriorDungeons.className, 'Paladin');
    assert.equal(panel.warriorDungeons.specializationId, specializationId);
    assert.ok(projection.available.every(dungeon => level >= dungeon.minLevel && level <= dungeon.maxLevel));
    assert.ok(projection.comingUp.every(dungeon => dungeon.minLevel > level));
    assert.ok(projection.available.length || projection.comingUp.length);
    assert.ok(projection.preparation.advice.length > 40);
    for (const dungeon of [...projection.available, ...projection.comingUp]) {
      assert.ok(dungeon.equipment.every(item => item.specializations.includes(specializationId)));
      assert.ok(dungeon.equipment.every(item => item.sourceUrl && item.sourceIds.length), 'linked Paladin items preserve verifiable source records');
      assert.ok(dungeon.equipment.every(item => item.acquisitionType !== 'boss-drop' || item.boss));
    }
    storage.setItem('bm-wow-leveling-companion-v1:paladin', JSON.stringify(state));
    const rendered = module.renderLevelingCompanion({ classId: 'paladin', currentLevel: level, selectedSpecialization: specializationId, guideData, storage });
    assert.match(rendered, /class="wow-warrior-dungeons" data-warrior-dungeons/);
    assert.match(rendered, /class="wow-warrior-dungeon-grid"/);
    assert.match(rendered, /class="wow-warrior-dungeon-card/);
    assert.match(rendered, /class="wow-warrior-dungeon-details"/);
    assert.match(rendered, /data-dungeon-task="[^\"]+:run"/);
    assert.match(rendered, new RegExp(`${specializationId[0].toUpperCase()}${specializationId.slice(1)} preparation`));
    assert.doesNotMatch(rendered, /Warrior Loot|No Warrior-relevant drops/);
  }

  const holy15 = module.buildPaladinDungeonPreparation({ level: 15, specializationId: 'holy', faction: 'Alliance' }, guideData);
  assert.ok(holy15.comingUp.some(dungeon => dungeon.name === 'Deadmines'), 'level filtering puts later dungeons in upcoming');
  const holy20 = module.buildPaladinDungeonPreparation({ level: 20, specializationId: 'holy', faction: 'Alliance' }, guideData);
  assert.ok(holy20.available.find(dungeon => dungeon.name === 'Deadmines')?.equipment.some(item => item.name === 'Monastic Hammer'));
  storage.setItem('bm-wow-leveling-companion-v1:paladin', JSON.stringify({ level: 20, faction: 'Alliance', tab: 'dungeons', specializationId: 'holy' }));
  assert.match(module.renderLevelingCompanion({ classId: 'paladin', currentLevel: 20, selectedSpecialization: 'holy', guideData, storage }), /Compare in Weapons &amp; Gear/);
  const protection15 = module.buildPaladinDungeonPreparation({ level: 15, specializationId: 'protection', faction: 'Alliance' }, guideData);
  assert.ok(protection15.available.find(dungeon => dungeon.name === 'Hall of Thanes')?.equipment.some(item => item.name === "Durgen's Crescent Axe"));
  const hordeHoly = module.buildPaladinDungeonPreparation({ level: 15, specializationId: 'holy', faction: 'Horde' }, guideData);
  assert.ok(hordeHoly.available.find(dungeon => dungeon.name === 'Ragefire Chasm')?.equipment.some(item => item.name === 'Trogg Scepter'));

  const selected = module.changeCompanionSpecialization({ level: 37, specializationId: 'holy', faction: 'Alliance' }, 'retribution', paladin.specializations);
  assert.equal(selected.level, 37);
  assert.equal(selected.specializationId, 'retribution');
  assert.equal(module.getCompanionPanel({ ...selected, tab: 'dungeons' }, guideData).warriorDungeons.preparation.label, 'Melee DPS preparation');

  const savedProgress = { 'hall-of-thanes:run': true, 'hall-of-thanes:gear': true };
  assert.equal(module.savePaladinDungeonProgress(savedProgress, storage), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadPaladinDungeonProgress(storage))), savedProgress);
  assert.equal(storage.values.has(module.WARRIOR_DUNGEON_PROGRESS_STORAGE_KEY), false);
  storage.setItem('bm-wow-leveling-companion-v1:paladin', JSON.stringify({ level: 15, faction: 'Alliance', tab: 'dungeons', specializationId: 'protection' }));
  const restored = module.renderLevelingCompanion({ classId: 'paladin', currentLevel: 15, selectedSpecialization: 'protection', guideData, storage });
  assert.match(restored, /data-dungeon-task="hall-of-thanes:run" checked/);
  assert.match(restored, /Target Paladin equipment obtained/);
});

test('Hunter dungeon guide reuses shared cards, filters by level/spec, links verified gear, and persists its checklist', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const hunter = wowPack.classes.find(item => item.id === 'hunter');
  const guideData = {
    classRecord: hunter,
    hunterDungeonGuide: wowPack.hunterDungeonGuide,
    hunterLeveling: wowPack.hunterLeveling,
    hunterEquipment: wowPack.hunterEquipment,
    dungeonIndex: wowPack.warriorLeveling.dungeons,
    dungeonPreparation: dungeonPrepData,
    dungeons: [...wowPack.dungeons, ...dungeonPrepData.dungeons],
    sources: wowPack.sources
  };
  const storage = { values: new Map(), getItem(key) { return this.values.get(key) ?? null; }, setItem(key, value) { this.values.set(key, String(value)); } };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  assert.deepEqual(hunter.specializations.map(spec => spec.id).sort(), ['beast-mastery', 'marksmanship', 'survival']);
  for (const sourceId of wowPack.hunterDungeonGuide.sourceIds) assert.ok(wowPack.sources.some(source => source.id === sourceId), `${sourceId} has source metadata`);

  for (const specializationId of ['beast-mastery', 'marksmanship', 'survival']) for (const level of [1, 15, 35, 60]) {
    const state = { classId: 'hunter', level, specializationId, faction: 'Alliance', tab: 'dungeons' };
    const projection = module.buildHunterDungeonPreparation(state, guideData);
    const panel = module.getCompanionPanel(state, guideData);
    assert.equal(panel.warriorDungeons.className, 'Hunter');
    assert.equal(panel.warriorDungeons.specializationId, specializationId);
    assert.ok(projection.available.every(dungeon => level >= dungeon.minLevel && level <= dungeon.maxLevel));
    assert.ok(projection.comingUp.every(dungeon => dungeon.minLevel > level));
    assert.ok(projection.available.length || projection.comingUp.length);
    assert.ok(projection.preparation.advice.length > 40);
    for (const dungeon of [...projection.available, ...projection.comingUp]) {
      assert.ok(dungeon.equipment.every(item => item.specializations.includes(specializationId)));
      assert.ok(dungeon.equipment.every(item => item.sourceUrl && item.sourceIds.length), 'linked Hunter gear retains item attribution');
      assert.ok(dungeon.equipment.every(item => item.acquisitionType !== 'boss-drop' || item.boss));
    }
    storage.setItem('bm-wow-leveling-companion-v1:hunter', JSON.stringify(state));
    const rendered = module.renderLevelingCompanion({ classId: 'hunter', currentLevel: level, selectedSpecialization: specializationId, guideData, escapeHtml: escape, storage });
    assert.match(rendered, /class="wow-warrior-dungeons" data-warrior-dungeons/);
    assert.match(rendered, /class="wow-warrior-dungeon-grid"/);
    assert.match(rendered, /class="wow-warrior-dungeon-card/);
    assert.match(rendered, /class="wow-warrior-dungeon-details"/);
    assert.match(rendered, /data-dungeon-task="[^"]+:run"/);
    assert.match(rendered, new RegExp(`${specializationId === 'beast-mastery' ? 'Beast Mastery' : specializationId[0].toUpperCase() + specializationId.slice(1)} preparation`));
    assert.doesNotMatch(rendered, /Warrior Loot|No Warrior-relevant drops/);
  }

  const maraudon = module.buildHunterDungeonPreparation({ level: 50, specializationId: 'marksmanship', faction: 'Alliance' }, guideData).available.find(dungeon => dungeon.name === 'Maraudon');
  assert.ok(maraudon?.equipment.some(item => item.name === 'Verdant Keeper’s Aim' && item.acquisitionType === 'quest-reward'));
  assert.ok(maraudon.equipment.every(item => item.boss === ''), 'a quest reward is not presented as a boss drop');
  const sunkenTemple = module.buildHunterDungeonPreparation({ level: 50, specializationId: 'beast-mastery', faction: 'Alliance' }, guideData).available.find(dungeon => dungeon.name === 'Sunken Temple');
  assert.ok(sunkenTemple.quests.some(quest => quest.name.includes('The Green Drake')));
  assert.ok(sunkenTemple.encounters.some(encounter => encounter.name === 'Morphaz'));
  assert.equal(module.buildHunterDungeonPreparation({ level: 50, specializationId: 'survival', faction: 'Alliance' }, guideData).available.find(dungeon => dungeon.name === 'Maraudon').equipment[0].id, 'hunter-verdant-keepers-aim');
  const switched = module.changeCompanionSpecialization({ classId: 'hunter', level: 35, specializationId: 'beast-mastery', faction: 'Alliance', tab: 'dungeons' }, 'survival', hunter.specializations);
  assert.equal(switched.level, 35, 'specialization switching retains the selected level');
  assert.equal(module.getCompanionPanel(switched, guideData).warriorDungeons.preparation.label, 'Utility and control preparation');

  const progress = { 'maraudon:run': true, 'maraudon:gear': true };
  assert.equal(module.saveHunterDungeonProgress(progress, storage), true);
  assert.equal(JSON.stringify(module.loadHunterDungeonProgress(storage)), JSON.stringify(progress));
  assert.equal(storage.values.has(module.PALADIN_DUNGEON_PROGRESS_STORAGE_KEY), false, 'Hunter dungeon progress is isolated');
  storage.setItem('bm-wow-leveling-companion-v1:hunter', JSON.stringify({ level: 50, specializationId: 'marksmanship', faction: 'Alliance', tab: 'dungeons' }));
  const restored = module.renderLevelingCompanion({ classId: 'hunter', currentLevel: 50, selectedSpecialization: 'marksmanship', guideData, escapeHtml: escape, storage });
  assert.match(restored, /data-dungeon-task="maraudon:run" checked/);
  assert.match(restored, /Target Hunter equipment obtained/);
  assert.match(restored, /Compare in Weapons &amp; Gear/);
  assert.match(restored, /Morphaz/);
});

test('Shaman dungeon equipment links preserve bosses, quest rewards, vendors, faction, specialization and level gates', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const shaman = wowPack.classes.find(item => item.id === 'shaman');
  const guideData = {
    classRecord: shaman,
    shamanLeveling: wowPack.shamanLeveling,
    shamanEquipment: wowPack.shamanEquipment,
    dungeons: wowPack.dungeons,
    dungeonIndex: wowPack.warriorLeveling.dungeons,
    dungeonPreparation: dungeonPrepData
  };
  const getDungeon = (level, specializationId, faction = 'Alliance') => module.buildShamanDungeonPreparation({ level, specializationId, faction }, guideData);

  for (const specializationId of ['elemental', 'enhancement', 'restoration']) for (const level of [15, 30, 35, 45, 60]) {
    const view = getDungeon(level, specializationId);
    assert.equal(view.level, level);
    assert.equal(view.specializationId, specializationId);
    assert.ok(view.sourceIds.length, `${specializationId} dungeon advice preserves source metadata`);
    assert.ok(view.preparation.advice.length > 20);
    assert.ok(view.available.every(item => item.minLevel <= level && item.maxLevel >= level), `level ${level} only shows in-range dungeons as available`);
    assert.ok(view.comingUp.every(item => item.minLevel > level), `level ${level} upcoming list is future-only`);
    assert.ok(view.available.every((item, index, list) => index === 0 || list[index - 1].minLevel <= item.minLevel), 'currently relevant dungeons sort by suggested starting level');
    if ([15, 35, 60].includes(level)) {
      const stateStorage = { getItem: () => JSON.stringify({ level, faction: 'Alliance', tab: 'dungeons', specializationId }) };
      const html = module.renderLevelingCompanion({ classId: 'shaman', currentLevel: level, selectedSpecialization: specializationId, guideData, storage: stateStorage });
      assert.match(html, /class="wow-warrior-dungeons" data-warrior-dungeons/);
      assert.match(html, /<article class="wow-warrior-dungeon-card[^\"]*"><details class="wow-warrior-dungeon-details"><summary>/, `${specializationId} Shaman dungeon cards render at level ${level}`);
      assert.match(html, /<section class="wow-warrior-dungeon-checklist" aria-label="[^"]+ preparation checklist">/, 'Shaman uses the same checklist shell as Warrior');
      assert.match(html, new RegExp(`Recommended now <span>Level ${level}<\\/span>`));
      assert.match(html, new RegExp(`${specializationId[0].toUpperCase()}${specializationId.slice(1)} preparation`));
    }
    for (const dungeon of [...view.available, ...view.comingUp]) {
      for (const item of dungeon.equipment) {
        assert.ok(wowPack.shamanEquipment.items.some(record => record.id === item.equipmentId), `${item.name} reuses Shaman equipment ID`);
        assert.ok(item.specializations.includes(specializationId));
        assert.ok(!item.faction || item.faction === view.faction);
      }
    }
  }
  for (const faction of ['Alliance', 'Horde']) for (const specializationId of ['elemental', 'enhancement', 'restoration']) {
    const view = getDungeon(30, specializationId, faction);
    assert.ok([...view.available, ...view.comingUp].every(dungeon => dungeon.quests.every(quest => !quest.factions?.length || quest.factions.includes(faction))), `${faction} quests are filtered: ${[...view.available, ...view.comingUp].flatMap(dungeon => dungeon.quests.filter(quest => quest.factions?.length && !quest.factions.includes(faction)).map(quest => `${dungeon.id}/${quest.id}:${quest.factions.join(',')}`)).join('; ')}`);
    assert.ok([...view.available, ...view.comingUp].every(dungeon => dungeon.equipment.every(item => !item.faction || item.faction === faction)), `${faction} equipment is filtered`);
  }

  const blackmawCaster = getDungeon(55, 'elemental').available.find(item => item.id === 'blackmaw-hold');
  const robes = blackmawCaster.equipment.find(item => item.id === 'shaman-robes-of-dark-summons');
  assert.equal(robes.boss, 'Impaan the Imprisoner');
  assert.equal(robes.acquisitionType, 'boss-drop');
  assert.equal(robes.sourceUrl, 'https://db.icy-veins.com/wow-forever/items/280057');
  const stratholme = getDungeon(60, 'restoration').available.find(item => item.id === 'stratholme');
  assert.equal(stratholme.name, 'Stratholme');
  const necklace = stratholme.equipment.find(item => item.id === 'shaman-nacreous-shell-necklace');
  assert.equal(necklace.boss, 'Cannon Master Willey');
  assert.equal(necklace.acquisitionType, 'boss-drop');
  const blackmawEnhancement = getDungeon(55, 'enhancement').available.find(item => item.id === 'blackmaw-hold');
  const ursoc = blackmawEnhancement.equipment.find(item => item.id === 'shaman-guidance-of-ursoc');
  assert.match(ursoc.acquisition, /The Twin Bears/);
  assert.equal(ursoc.acquisitionType, 'dungeon-quest-reward');
  assert.deepEqual(ursoc.questIds, ['92066']);
  assert.equal(blackmawEnhancement.quests.find(quest => quest.id === '92066').min, 47);
  const kroldok = getDungeon(40, 'restoration').available.find(item => item.id === 'kroldok-stronghold');
  assert.match(kroldok.equipment.find(item => item.id === 'shaman-torn-cultist-cloak').acquisition, /quest requires level 39/);
  assert.equal(kroldok.equipment.find(item => item.id === 'shaman-torn-cultist-cloak').boss, '');
  assert.equal(kroldok.equipment.find(item => item.id === 'shaman-torn-cultist-cloak').acquisitionType, 'dungeon-quest-reward');
  assert.equal(kroldok.quests.find(quest => quest.id === '94984').min, 39);
  assert.match(kroldok.quests.find(quest => quest.id === '94984').unlock, /Kill Nar'gurk/);

  for (const specializationId of ['elemental', 'restoration']) {
    const other = getDungeon(25, specializationId).elsewhere;
    const royalSeal = other.find(item => item.id === 'shaman-royal-seal-eldrethalas');
    const vendor = other.find(item => item.id === 'shaman-therazanes-touch');
    assert.equal(royalSeal.questRequiredLevel, 54);
    assert.equal(royalSeal.acquisitionType, 'quest-reward');
    assert.deepEqual(royalSeal.questIds, ['7505']);
    assert.equal(royalSeal.dungeonId, undefined, 'Dire Maul quest trinket stays outside unrelated dungeon records');
    assert.equal(vendor.acquisitionType, 'reputation-vendor');
    assert.equal(vendor.dungeonId, undefined, 'Alterac Valley vendor item is not a boss drop');
  }
  assert.ok(!getDungeon(40, 'restoration', 'Horde').available.find(item => item.id === 'kroldok-stronghold').equipment.some(item => item.id === 'shaman-torn-cultist-cloak'), 'Alliance-only quest reward is hidden for Horde');
  assert.ok(getDungeon(18, 'enhancement', 'Alliance').available.some(item => item.id === 'hall-of-thanes'));
  assert.ok(!getDungeon(18, 'enhancement', 'Horde').available.some(item => item.id === 'hall-of-thanes'), 'faction changes the dungeon list');

  const storage = { values: new Map(), getItem(key) { return this.values.get(key) ?? null; }, setItem(key, value) { this.values.set(key, String(value)); } };
  const savedProgress = { 'blackmaw-hold:run': true, 'blackmaw-hold:quests': false, 'blackmaw-hold:gear': true };
  assert.equal(module.saveShamanDungeonProgress(savedProgress, storage), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadShamanDungeonProgress(storage))), savedProgress);
  assert.equal(storage.values.has(module.WARRIOR_DUNGEON_PROGRESS_STORAGE_KEY), false, 'Shaman dungeon progress uses a separate key');
  storage.setItem('bm-wow-leveling-companion-v1:shaman', JSON.stringify({ level: 55, faction: 'Alliance', tab: 'dungeons', specializationId: 'elemental' }));
  const rendered = module.renderLevelingCompanion({ classId: 'shaman', currentLevel: 55, selectedSpecialization: 'elemental', guideData, storage });
  assert.match(rendered, /data-dungeon-task="blackmaw-hold:run" checked/);
  assert.match(rendered, /Levels 50–60/);
  assert.match(rendered, /Suggested range is not an instance entry requirement/);
  assert.match(rendered, /<article class="wow-warrior-dungeon-card[^\"]*"><details class="wow-warrior-dungeon-details"><summary><span><small>Recommended at your level<\/small><strong>Blackmaw Hold<\/strong>/);
  assert.match(rendered, /Lightning Bolt as your main cast/);
  assert.match(rendered, /<strong>Important bosses:<\/strong>/);
  assert.match(rendered, /<h4>Why run dungeons now\?<\/h4>/);
  assert.match(rendered, /recorded elemental gear to compare/);
  assert.match(rendered, /<section class="wow-warrior-dungeon-preparation"><h4>Before You Enter · Elemental<\/h4><p>/);
  assert.match(rendered, /wow-shaman-acquisition-paths/);
  assert.match(rendered, /data-equipment-id="shaman-royal-seal-eldrethalas"><strong>[\s\S]*?<small><b>Slot:<\/b> Trinket · <b>Stats:<\/b>[^<]+ · <b>Acquisition:<\/b>/);
  assert.match(rendered, /wow-shaman-acquisition-paths[\s\S]*?data-equipment-id="shaman-royal-seal-eldrethalas"/);
  assert.match(rendered, /<h6>Relevant Shaman equipment<\/h6>/);
  assert.match(rendered, /<article class="wow-warrior-dungeon-card[^\"]*"><details class="wow-warrior-dungeon-details">[\s\S]*?<\/details><section class="wow-warrior-dungeon-checklist" aria-label="Blackmaw Hold preparation checklist">/, 'Shaman uses the shared Warrior card shell and keeps the checklist outside expandable details');
  assert.doesNotMatch(rendered, /wow-shaman-dungeon-card|wow-shaman-dungeon-details/, 'Shaman cards use the Warrior card and disclosure classes directly');
  assert.match(rendered, /<input type="checkbox" data-dungeon-task="blackmaw-hold:run" checked>/, 'both classes use the shared checklist control markup');
  assert.match(rendered, /class="wow-warrior-dungeon-why"[\s\S]*?<strong>Important bosses:<\/strong>[\s\S]*?<h6>Relevant Shaman equipment<\/h6>[\s\S]*?No verified quest records/, 'bosses, drops and quest availability remain distinct detail content');
  assert.match(rendered, /<b>Slot:<\/b> Chest/);
  assert.match(rendered, /<b>Stats:<\/b> Cloth · 84 Armor/);
  assert.match(rendered, /<b>Acquisition:<\/b> Boss drop: Impaan the Imprisoner/);
  assert.match(rendered, /<b>Acquisition type:<\/b> Boss drop/);
  assert.match(rendered, /Preparation checklist/);
  assert.match(rendered, /Target Shaman equipment obtained/);
  assert.doesNotMatch(rendered, /<details[^>]* open/, 'dungeon details are collapsed initially');
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-dungeon-grid \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/, 'both classes use the shared two-column dungeon grid');
  assert.match(portalStyles, /\.wow-shaman-dungeon-plan h4 \{ margin:0; color:#f0d8af; font-size:21px;/);
  assert.doesNotMatch(portalStyles, /\.wow-shaman-dungeon-card|\.wow-shaman-dungeon-equipment/, 'Shaman cards and their reward rows do not have a separate layout system');
  assert.match(portalStyles, /\.wow-warrior-dungeon-details > summary:focus-visible/, 'shared expandable details retain a visible keyboard focus indicator');
  assert.match(portalStyles, /@media\(max-width:580px\) \{\s*\.wow-class-guide \.wow-warrior-dungeon-grid \{ grid-template-columns:1fr; \}/, 'both classes use the shared single-column mobile dungeon layout');
  assert.match(rendered, /Robes of Dark Summons[\s\S]*?<b>Equip requirement:<\/b> Level 54 · eligible now/);
  assert.match(rendered, /Therazane(?:&#39;|')s Touch[\s\S]*?Alterac Valley reputation vendor/);
  assert.match(rendered, /<b>Faction:<\/b> Alliance only/);
  assert.doesNotMatch(rendered, /Important bosses:<\/strong>[^<]*Jekyll Flandring/);
  storage.setItem('bm-wow-leveling-companion-v1:shaman', JSON.stringify({ level: 25, faction: 'Alliance', tab: 'dungeons', specializationId: 'elemental' }));
  const earlyRendered = module.renderLevelingCompanion({ classId: 'shaman', currentLevel: 25, selectedSpecialization: 'elemental', guideData, storage });
  assert.match(earlyRendered, /<summary>Alliance quest records \(\d+\)<\/summary>/);
  assert.match(earlyRendered, /Royal Seal of Eldre(?:&#39;|')Thalas[\s\S]*?Quest unlock requirement: Level 54 · not available yet/);
  assert.match(earlyRendered, /Frost Shock and You/);
  assert.doesNotMatch(rendered, /Sources:/, 'linked data retains URLs without repetitive visible source labels');
  storage.setItem('bm-wow-leveling-companion-v1:shaman', JSON.stringify({ level: 55, faction: 'Alliance', tab: 'dungeons', specializationId: 'restoration' }));
  const switchedRendered = module.renderLevelingCompanion({ classId: 'shaman', currentLevel: 55, selectedSpecialization: 'restoration', guideData, storage });
  assert.match(switchedRendered, /data-dungeon-task="blackmaw-hold:run" checked/, 'saved preparation remains after specialization changes');
  assert.match(switchedRendered, /Healing Wave for a single target/);
  storage.setItem('bm-wow-leveling-companion-v1:shaman', JSON.stringify({ level: 40, faction: 'Alliance', tab: 'dungeons', specializationId: 'restoration' }));
  const questRendered = module.renderLevelingCompanion({ classId: 'shaman', currentLevel: 40, selectedSpecialization: 'restoration', guideData, storage });
  assert.match(questRendered, /Tome of Twilight[\s\S]*?<small>Alliance · minimum level 39[\s\S]*?Kill Nar&#39;gurk/);
});

test('gold farming responds to level, specialization and faction and preserves source metadata', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const storage = { getItem: () => null };
  const render = (level, specializationId, faction) => module.renderLevelingCompanion({
    classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId,
    guideData: { classRecord: warrior },
    storage: { getItem: key => key.endsWith(':warrior') ? JSON.stringify({ level, faction, specializationId, tab: 'gold-farming' }) : null },
  });
  const early = module.getCompanionPanel({ classId: 'warrior', level: 15, specializationId: 'arms', faction: 'Alliance', tab: 'gold-farming' }, { classRecord: warrior });
  assert.equal(early.goldFarming.level, 15);
  assert.match(render(15, 'arms', 'Alliance'), /Levels 1–20 suggestions/);
  assert.doesNotMatch(render(15, 'arms', 'Alliance'), /gorilla fangs/i);
  assert.doesNotMatch(render(40, 'protection', 'Alliance'), /Repeatable shellfish turn-in/);
  assert.match(render(40, 'protection', 'Horde'), /Repeatable shellfish turn-in/);
  for (const [level, spec, faction, expected] of [
    [14, 'arms', 'Alliance', 'Greymist Seer loot loop'],
    [29, 'fury', 'Horde', 'Elder Razormaw drops'],
    [40, 'arms', 'Alliance', 'Cold Eye Basilisk loop'],
    [54, 'protection', 'Horde', 'Blackrock Depths group loot run'],
    [60, 'protection', 'Horde', 'Stratholme level-60 group loot run'],
  ]) {
    const html = render(level, spec, faction);
    assert.match(html, new RegExp(expected));
    assert.match(html, new RegExp(`data-gold-spec="${spec}"`));
    assert.doesNotMatch(html, /Source ↗|verified 2026-|class="wow-gold-evidence|Forever data|Market-recorded/);
  }
  assert.doesNotMatch(render(14, 'arms', 'Horde'), /Greymist Seer loot loop/);
  assert.match(render(39, 'fury', 'Alliance'), /Fury approach/);
  assert.match(render(54, 'protection', 'Horde'), /whole group/);
  assert.match(render(14, 'arms', 'Alliance'), /source has ten recorded kills for drop observations/);
  const desktopLayout = portalStyles.match(/\.wow-gold-grid \{[^}]+\}/)?.[0] || '';
  assert.match(desktopLayout, /repeat\(2,\s*minmax\(0,\s*1fr\)\)/, 'desktop grid uses two equal columns');
  assert.match(portalStyles, /\.wow-gold-card:only-child\s*\{\s*grid-column:\s*1\s*\/\s*-1/,
    'a single recommendation spans the available row');
  assert.match(portalStyles, /@media\s*\(max-width:\s*900px\)\s*\{\s*\.wow-gold-grid\s*\{\s*grid-template-columns:\s*1fr/,
    'tablet and mobile grid collapses to one column');
  assert.match(portalStyles, /@media\(max-width:560px\)[\s\S]*?\.wow-gold-card dl \{ grid-template-columns:1fr;/,
    'mobile card details also stack in one column');
  const middle = module.getCompanionPanel({ classId: 'warrior', level: 40, specializationId: 'protection', faction: 'Horde', tab: 'gold-farming' }, { classRecord: warrior });
  assert.equal(middle.goldFarming.faction, 'Horde');
  const rendered = module.renderLevelingCompanion({ classId: 'warrior', currentLevel: 40, selectedSpecialization: 'protection', guideData: { classRecord: warrior }, storage: { getItem: key => key.endsWith(':warrior') ? JSON.stringify({ level: 40, faction: 'Horde', specializationId: 'protection', tab: 'gold-farming' }) : null } });
  assert.match(rendered, /Gorilla hides, hair and quest fangs/);
  assert.match(rendered, /Creator-reported; not a promise or typical result/);
  assert.doesNotMatch(rendered, /class="wow-gold-evidence|Source ↗|verified 2026-11-24/);
  assert.match(rendered, /Practical instructions and risks/);
  assert.doesNotMatch(rendered, /About 5–6 gold per hour/, 'creator estimates without a documented measurement are not presented as gold-per-hour results');
  const goldRecords = h.modules.get(resolve(root, 'dist/data/games/wow-forever-gold-farming.js')).namespace.WOW_GOLD_FARMING_METHODS;
  const creatorRecord = goldRecords.find(method => method.id === 'theramore-north-turtles');
  assert.ok(creatorRecord.sourceUrl && creatorRecord.verifiedDate && creatorRecord.status === 'Creator-reported', 'source and reliability metadata remain available in the data module');
  assert.match(rendered, /Levels 21–40 suggestions/);
  assert.match(render(47, 'arms', 'Alliance'), /Levels 41–59 suggestions/);
  assert.match(render(60, 'protection', 'Horde'), /Level 60 suggestions/);
  const emptyClass = module.renderLevelingCompanion({ classId: 'paladin', currentLevel: 10, selectedSpecialization: 'holy', guideData: { classRecord: wowPack.classes.find(item => item.id === 'paladin') }, storage: { getItem: key => key.endsWith(':paladin') ? JSON.stringify({ level: 10, faction: 'Alliance', specializationId: 'holy', tab: 'gold-farming' }) : null } });
  assert.match(emptyClass, /Paladin gold guidance recommends saving/);
  assert.match(emptyClass, /Copper and Rough Stone route/);
});

test('Shaman gold farming filters current and upcoming recommendations by level and faction', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const sourceModule = h.modules.get(resolve(root, 'dist/data/games/wow-forever-gold-farming.js')).namespace;
  const shaman = wowPack.classes.find(item => item.id === 'shaman');
  const render = (level, specializationId, faction) => module.renderLevelingCompanion({
    classId: 'shaman', currentLevel: level, selectedSpecialization: specializationId,
    guideData: { classRecord: shaman },
    storage: { getItem: key => key.endsWith(`:shaman:${specializationId}`) ? JSON.stringify({ level, faction, specializationId, tab: 'gold-farming' }) : null }
  });
  for (const level of [15, 30, 35, 45, 60]) for (const specializationId of ['elemental', 'enhancement', 'restoration']) {
    const faction = level === 15 ? 'Alliance' : 'Horde';
    const html = render(level, specializationId, faction);
    assert.match(html, new RegExp(`data-gold-level="${level}"`));
    assert.match(html, new RegExp(`data-gold-spec="${specializationId}"`));
    assert.match(html, new RegExp(`data-gold-faction="${faction}"`));
    assert.match(html, /Open Shaman profession pairings/);
    assert.match(html, /Practical instructions and risks/);
    assert.match(html, /Recommended for your current level/);
    assert.doesNotMatch(html, /wow-gold-category[^>]*><h4>[^<]+<\/h4><p class="wow-gold-empty"/, 'empty categories are omitted for Shaman');
  }
  assert.match(render(45, 'elemental', 'Horde'), /Creator-reported result \(not verified as typical\)/);
  const level35 = render(35, 'elemental', 'Alliance');
  assert.match(level35, /Gathering professions/);
  assert.match(level35, /class="wow-gold-card[^>]+data-gold-method=/);
  assert.match(portalStyles, /\.wow-shaman-companion \.wow-gold-card details summary:focus-visible/,
    'farming instructions have a visible keyboard focus state');
  assert.match(portalStyles, /\.wow-shaman-companion \.wow-gold-card h5 \{[^}]*font-size:1\.2rem/,
    'Shaman farming method titles use the requested readable size');
  assert.match(portalStyles, /\.wow-shaman-companion \.wow-gold-card dd \{[^}]*font-size:1\.05rem/,
    'Shaman farming details use readable body text');
  const elemental = render(30, 'elemental', 'Alliance');
  const enhancement = render(30, 'enhancement', 'Alliance');
  const restoration = render(30, 'restoration', 'Alliance');
  assert.match(elemental, /Elemental approach/);
  assert.doesNotMatch(elemental, /Enhancement approach|Restoration approach/);
  assert.match(enhancement, /Enhancement approach/);
  assert.match(restoration, /Restoration approach/);
  assert.match(render(15, 'elemental', 'Alliance'), /Greymist Seer loot loop/);
  assert.doesNotMatch(render(15, 'elemental', 'Horde'), /Greymist Seer loot loop/);
  assert.match(render(15, 'elemental', 'Alliance'), /Coming up/);
  assert.doesNotMatch(render(15, 'elemental', 'Alliance'), /Riverglades coyote respawn loop[\s\S]*Recommended now/);
  assert.match(render(30, 'enhancement', 'Horde'), /Ashenvale furbolg camps/);
  assert.match(render(45, 'enhancement', 'Horde'), /Tanaris/);
  assert.match(render(45, 'restoration', 'Horde'), /Heal mid-level dungeon groups/);
  assert.match(render(60, 'restoration', 'Horde'), /Heal level-60 boss-loot groups/);
  assert.match(render(60, 'enhancement', 'Horde'), /Rugged Leather/);
  assert.match(render(60, 'restoration', 'Horde'), /data-companion-tab="professions"/);

  const sharedCopper = sourceModule.WOW_GOLD_FARMING_METHODS.find(method => method.id === 'mining-copper-starter-routes');
  assert.ok(sharedCopper.classes.includes('shaman'), 'shared gathering methods remain reusable instead of being copied for Shaman');
  const shamanMethods = sourceModule.WOW_GOLD_FARMING_METHODS.filter(method => method.classes.includes('shaman'));
  assert.ok(shamanMethods.filter(method => method.category !== 'Class-Specific Strategies').every(method => method.sourceUrl && method.verifiedDate && method.status));
  assert.equal(sourceModule.WOW_GOLD_SHAMAN_GUIDANCE.elemental.sourceUrl, 'https://www.ratchetreserve.com/guides/shaman-gold-farming');
  assert.ok(shamanMethods.some(method => method.faction === 'Alliance'));
  const empty = module.renderLevelingCompanion({ classId: 'paladin', currentLevel: 10, selectedSpecialization: 'holy', guideData: { classRecord: wowPack.classes.find(item => item.id === 'paladin') }, storage: { getItem: key => key.endsWith(':paladin') ? JSON.stringify({ level: 10, faction: 'Alliance', specializationId: 'holy', tab: 'gold-farming' }) : null } });
  assert.match(empty, /Holy · earn through healer groups/);
  assert.match(empty, /Copper and Rough Stone route/);
});

test('Mage gold farming uses shared cards and filters recommendations on first render', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const sourceModule = h.modules.get(resolve(root, 'dist/data/games/wow-forever-gold-farming.js')).namespace;
  const mage = wowPack.classes.find(item => item.id === 'mage');
  const render = (level, specializationId, faction) => module.renderLevelingCompanion({
    classId: 'mage', currentLevel: level, selectedSpecialization: specializationId,
    guideData: { classRecord: mage },
    storage: { getItem: key => key.endsWith(':mage') ? JSON.stringify({ level, faction, specializationId, tab: 'gold-farming' }) : null }
  });
  assert.equal(module.loadCompanionState('mage', { level: 15, specializationId: 'arcane', tab: 'overview' }, mage.specializations, { getItem: key => key.endsWith(':mage') ? JSON.stringify({ level: 15, faction: 'Alliance', specializationId: 'arcane', tab: 'gold-farming' }) : null }).tab, 'gold-farming');

  for (const level of [15, 35, 60]) for (const specializationId of ['arcane', 'fire', 'frost']) for (const faction of ['Alliance', 'Horde']) {
    const html = render(level, specializationId, faction);
    assert.match(html, new RegExp(`data-gold-level="${level}"`));
    assert.match(html, new RegExp(`data-gold-spec="${specializationId}"`));
    assert.match(html, new RegExp(`data-gold-faction="${faction}"`));
    assert.match(html, /class="wow-gold-card/);
    assert.match(html, /Recommended for your current level/);
    assert.match(html, /Profession-based farming/);
    assert.match(html, /Dungeon farming/);
    assert.match(html, /Crafting and Auction House/);
    assert.match(html, /Practical instructions and risks/);
    assert.match(html, /wow-gold-mage-focus/);
    assert.doesNotMatch(html, /wow-shaman-gold-category|wow-shaman-gold-farming/);
    assert.doesNotMatch(html, /Source ↗|Source:<\/|verified 2026-12-09/);
  }

  const allianceEarly = render(15, 'arcane', 'Alliance');
  const hordeEarly = render(15, 'arcane', 'Horde');
  assert.match(allianceEarly, /Early-level dungeon group/);
  assert.doesNotMatch(allianceEarly, /Ragefire Chasm group run \(Horde\)/);
  assert.match(hordeEarly, /Ragefire Chasm group run \(Horde\)/);
  assert.match(hordeEarly, /Early-level dungeon group/);
  assert.match(allianceEarly, /Scarlet Monastery group run/);
  assert.match(allianceEarly, /Coming up/);
  assert.match(render(35, 'fire', 'Alliance'), /Scarlet Monastery group run/);
  assert.match(render(35, 'fire', 'Alliance'), /Coming up[\s\S]*High-level dungeon group/);
  assert.match(render(60, 'frost', 'Horde'), /Level-60 dungeon group/);
  assert.match(render(60, 'frost', 'Horde'), /Sunken Temple group run with optional Skinning/);

  assert.match(render(15, 'arcane', 'Alliance'), /Arcane · protect mana and reduce downtime/);
  assert.match(render(15, 'fire', 'Alliance'), /Fire · scale pulls to learned area spells/);
  assert.match(render(15, 'frost', 'Alliance'), /Frost · use control carefully/);
  assert.match(render(15, 'fire', 'Alliance'), /Flamestrike is documented from level 16/);
  assert.match(render(15, 'frost', 'Alliance'), /Frost Nova is documented from level 10/);

  const methods = sourceModule.WOW_GOLD_FARMING_METHODS.filter(method => method.classes.includes('mage'));
  assert.ok(methods.length >= 9, 'Mage has supported methods for open-world, professions, crafting, dungeons and Auction House');
  assert.ok(methods.every(method => method.sourceUrl && method.verifiedDate && method.status), 'Mage method source and verification metadata stay in the data module');
  assert.ok(methods.some(method => method.id === 'mining-copper-starter-routes'), 'shared gathering records are reused rather than copied');
  assert.ok(sourceModule.WOW_GOLD_MAGE_GUIDANCE.arcane.sourceUrl);

  const desktopLayout = portalStyles.match(/\.wow-gold-grid \{[^}]+\}/)?.[0] || '';
  assert.match(desktopLayout, /repeat\(2,\s*minmax\(0,\s*1fr\)\)/, 'Mage uses the shared two-column card grid');
  assert.match(portalStyles, /@media\s*\(max-width:\s*900px\)\s*\{\s*\.wow-gold-grid\s*\{\s*grid-template-columns:1fr/, 'shared grid collapses to one column on smaller screens');
  assert.match(portalStyles, /\.wow-gold-card summary\s*\{[^}]*cursor:pointer/, 'native details summary remains an interactive disclosure');
});

test('Paladin gold farming filters levels, switches specializations and reuses saved farming checklists', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const sourceModule = h.modules.get(resolve(root, 'dist/data/games/wow-forever-gold-farming.js')).namespace;
  const paladin = wowPack.classes.find(item => item.id === 'paladin');
  const storedValues = new Map();
  const storage = {
    getItem: key => storedValues.get(key) ?? null,
    setItem: (key, value) => storedValues.set(key, String(value))
  };
  const render = (level, specializationId, faction = 'Alliance') => module.renderLevelingCompanion({
    classId: 'paladin', currentLevel: level, selectedSpecialization: specializationId,
    guideData: { classRecord: paladin },
    storage: { getItem: key => key.endsWith(':paladin') ? JSON.stringify({ level, faction, specializationId, tab: 'gold-farming' }) : storage.getItem(key), setItem: storage.setItem }
  });

  for (const [level, band] of [[15, /Levels 1–20 suggestions/], [30, /Levels 21–40 suggestions/], [50, /Levels 41–59 suggestions/], [60, /Level 60 suggestions/]]) {
    const html = render(level, 'holy');
    assert.match(html, band);
    assert.match(html, new RegExp(`data-gold-level="${level}"`));
    assert.match(html, /class="wow-gold-card/);
    assert.match(html, /Practical instructions and risks/);
    assert.match(html, /Farming checklist/);
    assert.match(html, /Review Paladin profession pairings/);
  }

  assert.match(render(60, 'holy'), /Holy · earn through healer groups/);
  assert.match(render(60, 'protection'), /Protection · tank groups/);
  assert.match(render(60, 'retribution'), /Retribution · quest-route gathering/);
  assert.match(render(60, 'retribution'), /Zul’Farrak five-boss loop/);
  assert.doesNotMatch(render(59, 'retribution'), /data-gold-method="paladin-zul-farrak-boss-loop"/);
  assert.match(render(60, 'protection'), /Stockades Protection farm/);
  assert.doesNotMatch(render(60, 'protection', 'Horde'), /Stockades Protection farm/);
  assert.match(render(30, 'holy'), /Undead drops along quest routes/);
  assert.doesNotMatch(render(41, 'holy'), /Undead drops along quest routes/);
  assert.doesNotMatch(render(60, 'holy'), /55–65 gold\/hour/, 'a spec without a supported measured route gets no copied return');
  assert.match(render(60, 'retribution'), /55–65 gold\/hour/);
  assert.match(render(60, 'protection'), /Creator-reported; not a promise or typical result/);

  const methods = sourceModule.WOW_GOLD_FARMING_METHODS.filter(method => method.classes.includes('paladin'));
  assert.ok(methods.length >= 10, 'Paladin has shared gathering records and sourced class-specific routes');
  assert.ok(methods.every(method => method.sourceUrl && method.verifiedDate && method.status), 'all Paladin-visible shared and class-specific methods retain source metadata');
  assert.ok(methods.some(method => method.id === 'mining-copper-starter-routes'), 'shared gathering data is reused instead of duplicated');
  assert.equal(sourceModule.WOW_GOLD_PALADIN_GUIDANCE.holy.sourceUrl, 'https://ahledger.com/guides/gold/paladin');
  assert.equal(sourceModule.WOW_GOLD_PALADIN_LEVEL_SUGGESTIONS.length, 4);

  const taskId = 'gold:paladin-zul-farrak-boss-loop:prepare';
  assert.equal(module.saveWarriorChecklistProgress([taskId], storage, 'paladin'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'paladin'))), [taskId]);
  assert.match(render(60, 'protection'), new RegExp(`data-leveling-checklist-task="${taskId}" checked`), 'saved Paladin progress is present after a specialization switch');
  assert.match(portalStyles, /\.wow-gold-checklist\s*\{/);
});

test('Hunter Gold Farming reuses shared cards, filters by level, switches specialization and saves preparation tasks', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const sourceModule = h.modules.get(resolve(root, 'dist/data/games/wow-forever-gold-farming.js')).namespace;
  const hunter = wowPack.classes.find(item => item.id === 'hunter');
  const storageValues = new Map();
  const storage = {
    getItem: key => storageValues.get(key) ?? null,
    setItem: (key, value) => storageValues.set(key, String(value))
  };
  const render = (level, specializationId, faction = 'Alliance') => module.renderLevelingCompanion({
    classId: 'hunter', currentLevel: level, selectedSpecialization: specializationId,
    guideData: { classRecord: hunter },
    storage: { getItem: key => key.endsWith(':hunter') ? JSON.stringify({ level, faction, specializationId, tab: 'gold-farming' }) : storage.getItem(key), setItem: storage.setItem }
  });
  const methods = sourceModule.WOW_GOLD_FARMING_METHODS.filter(method => method.classes.includes('hunter'));
  const hyjal = methods.find(method => method.id === 'hunter-hyjal-skinning-session');
  assert.ok(hyjal, 'the creator-reported level-60 Hunter skinning example is present');
  assert.equal(hyjal.sourceUrl, 'https://www.youtube.com/watch?v=e_1EzEtCGb4');
  assert.equal(hyjal.status, 'Creator-reported session · route and yields not independently verified');
  assert.equal(hyjal.goldPerHour, undefined, 'the creator’s single-session return is not presented as an expected rate');
  assert.ok(methods.every(method => method.sourceUrl && method.verifiedDate && method.status), 'Hunter farming records preserve source and reliability metadata');
  assert.ok(methods.some(method => method.id === 'skinning-level-appropriate-beasts'), 'Hunter reuses the shared Skinning record');
  assert.equal(sourceModule.WOW_GOLD_HUNTER_LEVEL_SUGGESTIONS.length, 4);
  assert.deepEqual(Object.keys(sourceModule.WOW_GOLD_HUNTER_GUIDANCE), ['beast-mastery', 'marksmanship', 'survival']);

  for (const [level, band, expectedFarm] of [
    [15, /Levels 1–20 suggestions/, /Greymist Seer loot loop/],
    [30, /Levels 21–40 suggestions/, /Elder Razormaw drops/],
    [50, /Levels 41–59 suggestions/, /Southbreak Shore Surf Gliders/],
    [60, /Level 60 suggestions/, /Mount Hyjal Hunter skinning session/]
  ]) for (const specializationId of ['beast-mastery', 'marksmanship', 'survival']) {
    const html = render(level, specializationId);
    assert.match(html, band);
    assert.match(html, expectedFarm, `${specializationId} level ${level} shows a suitable shared or sourced route`);
    assert.match(html, new RegExp(`data-gold-level="${level}"`));
    assert.match(html, new RegExp(`data-gold-spec="${specializationId}"`));
    assert.match(html, /data-gold-method="/);
    assert.match(html, /Practical instructions and risks/);
    assert.match(html, /Farming checklist/);
    assert.match(html, /Review Hunter profession pairings/);
    assert.match(html, new RegExp(sourceModule.WOW_GOLD_HUNTER_GUIDANCE[specializationId].title));
    assert.ok(html.includes(sourceModule.WOW_GOLD_HUNTER_GUIDANCE[specializationId].text), 'specialization advice changes with the selected spec');
    assert.doesNotMatch(html, /(?:\d+(?:[.-]\d+)?\s*(?:gold|g)\s*(?:\/|per )\s*hour)/i,
      'unverified Hunter gold-per-hour figures are suppressed');
    if (level < 60) assert.doesNotMatch(html, /data-gold-method="hunter-hyjal-skinning-session"/, 'the Hyjal session stays out of lower-level recommendations');
  }
  assert.match(render(60, 'survival'), /Survival approach/);

  const panel = module.getCompanionPanel({ classId: 'hunter', level: 37, specializationId: 'beast-mastery', faction: 'Horde', tab: 'gold-farming' }, { classRecord: hunter });
  assert.equal(panel.goldFarming.classId, 'hunter');
  assert.equal(panel.goldFarming.level, 37);
  assert.equal(panel.goldFarming.faction, 'Horde');
  const switched = module.changeCompanionSpecialization({ classId: 'hunter', level: 37, specializationId: 'beast-mastery', faction: 'Horde', tab: 'gold-farming' }, 'survival', hunter.specializations);
  assert.equal(switched.level, 37, 'specialization switching preserves character level');
  assert.equal(switched.specializationId, 'survival');
  assert.match(render(37, switched.specializationId, 'Horde'), /Survival · choose the safer ranged or melee route/);

  const taskId = 'gold:hunter-hyjal-skinning-session:prepare';
  assert.equal(module.saveWarriorChecklistProgress([taskId], storage, 'hunter'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'hunter'))), [taskId]);
  assert.match(render(60, 'beast-mastery'), new RegExp(`data-leveling-checklist-task="${taskId}" checked`),
    'completed preparation state persists after level and specialization rerender');
  assert.match(portalStyles, /\.wow-gold-checklist\s*\{/, 'Hunter checklists use the shared checklist styling');
});

test('leveling companion renders complete source-backed builds and safely handles blocked storage', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const specs = warrior.specializations;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const engine = { builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild, availablePoints: wowModule.availableWowTalentPoints };
  const talentClass = wowClientData.classes.find(item => item.id === 'warrior');
  for (const spec of specs) {
    const missing = companionModule.getCompanionPanel({ classId: 'warrior', level: 15, specializationId: spec.id, tab: 'talents' }, { classRecord: warrior, talentClass }, engine);
    if (spec.id === 'arms') {
      assert.deepEqual(JSON.parse(JSON.stringify(missing.sections[0])), { title: 'Talent points spent / available', text: '6 / 6' });
      assert.deepEqual(JSON.parse(JSON.stringify(missing.notices)), []);
      assert.equal(missing.treeData.validation.total, 6);
    } else {
      assert.deepEqual(JSON.parse(JSON.stringify(missing.sections[0])), { title: 'Talent points spent / available', text: '6 / 6' });
      assert.deepEqual(JSON.parse(JSON.stringify(missing.notices)), []);
      assert.equal(missing.treeData.validation.total, 6);
    }
  }
  assert.deepEqual(wowGuidedData.builds.filter(build => build.classId === 'warrior').map(build => build.specializationId), ['arms', 'fury', 'protection']);
  const shaman = wowPack.classes.find(item => item.id === 'shaman');
  const shamanTalentClass = wowClientData.classes.find(item => item.id === 'shaman');
  for (const specializationId of ['elemental', 'enhancement', 'restoration']) {
    const build = wowGuidedData.builds.find(item => item.classId === 'shaman' && item.specializationId === specializationId);
    assert.ok(build, `${specializationId} Shaman route exists`);
    assert.equal(build.verificationStatus, 'source-supported');
    assert.equal(build.coverage.status, 'complete');
    assert.equal(build.talentOrder.length, 51);
    assert.deepEqual(JSON.parse(JSON.stringify(wowModule.validateWowGuidedBuild(build, wowClientData))), { valid: true, issues: [] });
    for (let level = 10; level <= 60; level++) {
      const snapshot = wowModule.resolveWowGuidedBuild(build, wowClientData, level);
      assert.equal(snapshot.valid, true, `${specializationId} level ${level} prerequisites and rank limits`);
      assert.equal(snapshot.total, level - 9, `${specializationId} level ${level} uses its full point budget`);
      const tierIssues = shamanTalentClass.trees.flatMap(tree => companionModule.validateCompanionTalentTiers(tree, snapshot.allocation));
      assert.deepEqual(JSON.parse(JSON.stringify(tierIssues)), [], `${specializationId} level ${level} tree-row gates`);
    }
    for (const level of [10, 16, 25, 35, 60]) {
      const panel = companionModule.getCompanionPanel({ classId: 'shaman', level, specializationId, tab: 'talents' }, { classRecord: shaman, talentClass: shamanTalentClass }, engine);
      const budget = Math.max(0, level - 9);
      assert.equal(panel.sections[0].title, 'Talent points spent / available');
      assert.equal(panel.sections[0].text, `${budget} / ${budget}`);
      assert.equal(panel.treeData.recommended.total, budget, `${specializationId} level ${level}`);
      assert.equal(Object.values(panel.treeData.allocation).reduce((sum, rank) => sum + rank, 0), budget);
      assert.equal(panel.treeData.allTrees.length, 3, 'all Shaman talent trees remain visible');
      assert.deepEqual(JSON.parse(JSON.stringify(panel.notices)), []);
      assert.doesNotMatch(panel.sections[0].text, /0 \/ \d+/);
    }
  }
  const shamanRouteSource = wowGuidedData.sources.find(item => item.id === 'wow-forever-outpost-shaman-leveling-2026-11');
  assert.ok(shamanRouteSource?.url && shamanRouteSource.updated, 'Shaman build source URL and review date are stored');
  const shamanSources = new Set(wowPack.shamanGuide.sourceIds);
  assert.ok(shamanSources.has('icy-elemental-leveling') && shamanSources.has('icy-restoration-leveling'));
  for (const record of ['icy-elemental-leveling', 'icy-restoration-leveling']) {
    const source = wowPack.sources.find(item => item.id === record);
    assert.ok(source?.url && source.updatedDate, `${record} retains its URL and verification date`);
  }
  assert.equal(companionModule.saveCompanionState({ classId: 'warrior', level: 45, specializationId: 'protection', tab: 'gear' }, { setItem() { throw new Error('Storage denied'); } }), false);
  const fallback = companionModule.loadCompanionState('warrior', { level: 17, specializationId: 'fury' }, specs, { getItem() { throw new Error('Storage denied'); } });
  assert.deepEqual(JSON.parse(JSON.stringify(fallback)), { classId: 'warrior', level: 17, specializationId: 'fury', tab: 'overview', selectedTalentId: '', faction: 'Alliance' });
});

test('WoW Forever talent point budget follows the level-10 through level-60 rule', () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  for (const [level, expected] of [[1, 0], [9, 0], [10, 1], [15, 6], [60, 51]]) {
    assert.equal(wowModule.availableWowTalentPoints(level, 0), expected, `level ${level}`);
  }
});

test('Arms automatic progression stays unchanged and validates every level', () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const build = wowGuidedData.builds.find(item => item.id === 'bm-warrior-arms-leveling-10-60');
  assert.ok(build);
  assert.equal(build.verificationStatus, 'source-supported');
  assert.equal(build.allocations.length, 51);
  assert.deepEqual(JSON.parse(JSON.stringify(wowModule.validateWowGuidedBuild(build, wowClientData))), { valid: true, issues: [] });
  for (const [level, expected] of [[9, 0], [10, 1], [15, 6], [35, 26], [60, 51]]) {
    const result = wowModule.resolveWowGuidedBuild(build, wowClientData, level);
    assert.equal(result.valid, true, `level ${level}: ${result.issues.join('; ')}`);
    assert.equal(result.total, expected, `level ${level}`);
  }
  const at15 = wowModule.resolveWowGuidedBuild(build, wowClientData, 15);
  assert.deepEqual(JSON.parse(JSON.stringify(at15.allocation)), {
    'warrior-arms-improved-rend': 3,
    'warrior-arms-deflection': 2,
    'warrior-arms-improved-tactical-mastery': 1
  });
  const at35 = wowModule.resolveWowGuidedBuild(build, wowClientData, 35);
  assert.equal(at35.valid, true);
  assert.equal(at35.total, 26);
  assert.equal(at35.allocation['warrior-arms-weaponmaster'], 3);
  const at60 = wowModule.resolveWowGuidedBuild(build, wowClientData, 60);
  assert.equal(at60.allocation['warrior-fury-cruelty'], 5);
  assert.equal(at60.allocation['warrior-fury-unbridled-wrath'], 5);
  assert.equal(at60.allocation['warrior-fury-booming-voice'], 2);
  for (let level = 10; level <= 60; level++) {
    const allocation = wowModule.resolveWowGuidedBuild(build, wowClientData, level).allocation;
    for (const tree of wowClientData.classes.find(item => item.id === 'warrior').trees) {
      assert.deepEqual(JSON.parse(JSON.stringify(h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace.validateCompanionTalentTiers(tree, allocation))), [], `tier requirements at level ${level}, ${tree.name}`);
    }
  }
});

test('all Warrior talent builds resolve level budgets, exact allocation, and specialization changes', () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const talentClass = wowClientData.classes.find(item => item.id === 'warrior');
  const expectedLevels = [10, 15, 25, 34, 40, 60];
  const builds = ['arms', 'fury', 'protection'].map(specializationId => {
    const build = wowGuidedData.builds.find(item => item.classId === 'warrior' && item.specializationId === specializationId);
    assert.ok(build, `${specializationId} build exists`);
    assert.equal(build.allocations.length, 51);
    assert.deepEqual(JSON.parse(JSON.stringify(wowModule.validateWowGuidedBuild(build, wowClientData))), { valid: true, issues: [] });
    return build;
  });
  for (const build of builds) for (const level of expectedLevels) {
    const resolved = wowModule.resolveWowGuidedBuild(build, wowClientData, level);
    const budget = wowModule.availableWowTalentPoints(level, 0);
    assert.equal(resolved.valid, true, `${build.specializationId} level ${level}: ${resolved.issues.join('; ')}`);
    assert.equal(resolved.total, budget, `${build.specializationId} level ${level} budget`);
    assert.equal(Object.values(resolved.allocation).reduce((sum, rank) => sum + rank, 0), budget);
  }
  const engine = { builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild, availablePoints: wowModule.availableWowTalentPoints };
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  for (const level of expectedLevels) for (const specializationId of ['arms', 'fury', 'protection']) {
    const panel = companionModule.getCompanionPanel({ classId: 'warrior', level, specializationId, tab: 'talents' }, { classRecord: warrior, talentClass }, engine);
    assert.equal(panel.treeData.build.specializationId, specializationId);
    assert.equal(panel.treeData.recommended.total, wowModule.availableWowTalentPoints(level, 0));
  }
});

test('Warrior route loads the guided-build JSON and renders automatic Arms allocations at each level', () => {
  const key = 'bm-wow-leveling-companion-v1:warrior';
  const saved = h.storedValues.get(key);
  try {
    assert.ok(h.fetchRequests.includes('./data/games/world-of-warcraft-forever-guided-builds.json'));
    const build = wowGuidedData.builds.find(item => item.classId === 'warrior' && item.specializationId === 'arms');
    assert.ok(build, 'the app load path provides the Arms build to the Warrior route');
    assert.equal(build.verificationStatus, 'source-supported');
    for (const [level, total] of [[10, 1], [15, 6], [17, 8], [35, 26], [60, 51]]) {
      h.storedValues.set(key, JSON.stringify({ level, specializationId: 'arms', tab: 'talents' }));
      const html = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/warrior'));
      assert.ok(html.includes(`${total} / ${total}`), `level ${level} renders ${total} / ${total} points`);
      assert.ok(html.includes(`Arms talent tree · Level ${level}`));
      assert.ok(html.includes('data-companion-level-step="-1"'));
      assert.ok(html.includes('data-companion-level-step="1"'));
      assert.doesNotMatch(html, /data-companion-level-step="-1" disabled/);
      if (level === 60) assert.match(html, /data-companion-level-step="1" disabled/);
      else assert.doesNotMatch(html, /data-companion-level-step="1" disabled/);
      assert.match(html, /class="wow-companion-tree is-primary tree-arms"/);
      assert.match(html, /aria-label="Arms talent tree" aria-current="true"/);
      assert.match(html, /aria-label="Fury talent tree"/);
      assert.match(html, /aria-label="Protection talent tree"/);
      assert.equal((html.match(/class="wow-companion-tree is-(?:primary|secondary) tree-(?:arms|fury|protection)"/g) || []).length, 3, 'all Warrior trees remain visible together');
      assert.ok(html.includes('wow-companion-connectors'));
      assert.ok(html.includes('marker-end="url(#companion-arrow-arms'), 'prerequisite connectors include arrows');
      assert.ok(html.indexOf('class="wow-companion-tree-stack"') < html.indexOf('class="wow-companion-talent-detail"'), 'talent details follow all three trees');
      assert.ok(html.includes('assets/images/wow-forever/icons/ability_warrior_'));
      assert.ok(!html.includes(build.sourceTitle), 'source citations are omitted from the Warrior tab UI');
      assert.ok(!html.includes('wow-companion-build-source'));
      assert.ok((html.match(/class="wow-companion-tree-node is-spent"/g) || []).length > 0, `level ${level} highlights allocated talents`);
    }
    h.storedValues.set(key, JSON.stringify({ level: 1, specializationId: 'arms', tab: 'overview' }));
    const levelOneHtml = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/warrior'));
    assert.match(levelOneHtml, /data-companion-level-step="-1" disabled/);
    assert.doesNotMatch(levelOneHtml, /data-companion-level-step="1" disabled/);
  } finally {
    if (saved === undefined) h.storedValues.delete(key);
    else h.storedValues.set(key, saved);
  }
});

test('Mage source-backed talent routes allocate only verified points and use shared rank tooltips', () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const classRecord = wowPack.classes.find(item => item.id === 'mage');
  const talentClass = wowClientData.classes.find(item => item.id === 'mage');
  const engine = { builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild,
    availablePoints: wowModule.availableWowTalentPoints, validate: wowModule.validateWowTalentAllocation };
  const milestones = [1, 10, 15, 25, 39, 40, 50, 57, 60];

  for (const specializationId of ['arcane', 'fire', 'frost']) {
    const build = engine.builds.find(item => item.classId === 'mage' && item.specializationId === specializationId);
    assert.ok(build, `${specializationId} source-backed route exists`);
    assert.equal(build.verificationStatus, 'source-supported');
    assert.deepEqual(JSON.parse(JSON.stringify(wowModule.validateWowGuidedBuild(build, wowClientData))), { valid: true, issues: [] });
    if (specializationId === 'frost') {
      assert.deepEqual(build.allocations.map(change => change.level), Array.from({ length: 51 }, (_, index) => index + 10),
        'the published Frost route records one point at every level from 10 through 60');
      assert.equal(build.respecEvents.length, 1);
      assert.equal(build.respecEvents[0].level, 40);
    }
    for (const level of milestones) {
      const snapshot = wowModule.resolveWowGuidedBuild(build, wowClientData, level);
      const expected = Math.max(0, level - 9);
      assert.equal(snapshot.valid, true, `${specializationId} level ${level}: ${snapshot.issues.join('; ')}`);
      assert.equal(snapshot.total, expected, `${specializationId} point count at ${level}`);
      const budget = wowModule.availableWowTalentPoints(level, 0);
      assert.equal(wowModule.validateWowTalentAllocation(talentClass, snapshot.allocation, budget).valid, true);
      for (const tree of talentClass.trees) {
        assert.deepEqual(companion.validateCompanionTalentTiers(tree, snapshot.allocation), [], `${specializationId} level ${level} ${tree.name} tiers`);
      }
      const state = { classId: 'mage', specializationId, level, tab: 'talents' };
      const panel = companion.getCompanionPanel(state, { classRecord, talentClass }, engine);
      assert.equal(panel.treeData.recommended.valid, true, `${specializationId} level ${level} is used by the shared renderer`);
      assert.equal(panel.treeData.validation.total, expected);
      if (specializationId === 'frost' && level === 39) {
        assert.deepEqual(talentClass.trees.map(tree => Object.entries(snapshot.allocation)
          .filter(([id]) => tree.talents.some(talent => talent.id === id)).reduce((sum, [, rank]) => sum + rank, 0)), [28, 0, 2]);
      }
      if (specializationId === 'frost' && level === 40) {
        assert.ok(snapshot.respecAtRequestedLevel, 'published route respecs at 40');
        assert.equal(Object.values(snapshot.respecAtRequestedLevel.newAllocation).reduce((sum, rank) => sum + rank, 0), 30);
        assert.deepEqual(companion.validateCompanionTalentTiers(talentClass.trees[2], snapshot.respecAtRequestedLevel.newAllocation), []);
        assert.equal(snapshot.allocation['mage-frost-ice-barrier'], 1);
      }
      if (specializationId === 'frost' && level === 60) {
        const treePoints = talentClass.trees.map(tree => Object.entries(snapshot.allocation)
          .filter(([id]) => tree.talents.some(talent => talent.id === id)).reduce((sum, [, rank]) => sum + rank, 0));
        assert.deepEqual(treePoints, [18, 0, 33]);
        assert.deepEqual(JSON.parse(JSON.stringify(snapshot.allocation)), {
          'mage-frost-improved-frostbolt': 5,
          'mage-frost-precision': 2,
          'mage-frost-ice-shards': 5,
          'mage-frost-frost-channeling': 3,
          'mage-frost-ice-lance': 1,
          'mage-frost-ice-block': 1,
          'mage-frost-shatter': 3,
          'mage-frost-improved-cone-of-cold': 3,
          'mage-frost-cold-snap': 1,
          'mage-frost-fingers-of-frost': 2,
          'mage-frost-winter-s-chill': 5,
          'mage-frost-ice-barrier': 1,
          'mage-frost-improved-blizzard': 1,
          'mage-arcane-improved-channeling': 5,
          'mage-arcane-missile-barrage': 2,
          'mage-arcane-arcane-subtlety': 2,
          'mage-arcane-arcane-concentration': 5,
          'mage-arcane-arcane-blast': 1,
          'mage-arcane-arcane-meditation': 3
        });
      }
    }
  }

  const fire = engine.builds.find(item => item.classId === 'mage' && item.specializationId === 'fire');
  const fireState = wowModule.resolveWowGuidedBuild(fire, wowClientData, 15);
  const fireTalent = talentClass.trees.flatMap(tree => tree.talents)
    .find(talent => fireState.allocation[talent.id] > 0 && talent.rankEffects?.[fireState.allocation[talent.id] - 1]);
  assert.ok(fireTalent, 'Fire route has an allocated rank-specific talent effect to show');
  const persisted = new Map([['bm-wow-leveling-companion-v1:mage', JSON.stringify({ level: 15, specializationId: 'fire', tab: 'talents' })]]);
  const html = companion.renderLevelingCompanion({ classId: 'mage', currentLevel: 1, selectedSpecialization: 'arcane',
    guideData: { classRecord, talentClass }, progressionEngine: engine, storage: { getItem: key => persisted.get(key) || null } });
  assert.match(html, /value="fire" selected>Fire · Damage/);
  assert.match(html, new RegExp(`${fireTalent.maxRank}`));
  assert.ok(html.includes(fireTalent.rankEffects[fireState.allocation[fireTalent.id] - 1]));
  assert.match(html, /data-talent-tooltip/);

  const frost = engine.builds.find(item => item.classId === 'mage' && item.specializationId === 'frost');
  const frostSnapshot = wowModule.resolveWowGuidedBuild(frost, wowClientData, 60);
  const frostClassState = { classId: 'mage', specializationId: 'frost', level: 60, tab: 'talents' };
  const frostHtml = companion.renderLevelingCompanion({ classId: 'mage', currentLevel: 60, selectedSpecialization: 'frost',
    guideData: { classRecord, talentClass }, progressionEngine: engine,
    storage: { getItem: () => JSON.stringify(frostClassState) } });
  const winterTooltipMarkup = frostHtml.match(/data-companion-talent="mage-frost-winter-s-chill" data-talent-tooltip="([^"]+)"/);
  assert.ok(winterTooltipMarkup, 'the Frost build renders the Winter\'s Chill tooltip payload');
  const winterTooltip = JSON.parse(winterTooltipMarkup[1].replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&'));
  const winterTalent = talentClass.trees.find(tree => tree.id === 'frost').talents.find(talent => talent.id === 'mage-frost-winter-s-chill');
  assert.equal(winterTooltip.rank, frostSnapshot.allocation[winterTalent.id]);
  assert.equal(winterTooltip.rank, 5);
  assert.equal(winterTooltip.currentEffect, winterTalent.rankEffects[4]);
});

test('Mage Frost route reports its published respec and allocates every supported point through 60', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const classRecord = wowPack.classes.find(item => item.id === 'mage');
  const talentClass = wowClientData.classes.find(item => item.id === 'mage');
  const storage = { getItem: () => JSON.stringify({ level: 40, specializationId: 'frost', tab: 'talents' }) };
  const html = companion.renderLevelingCompanion({ classId: 'mage', currentLevel: 1, selectedSpecialization: 'frost',
    guideData: { classRecord, talentClass }, progressionEngine: { builds: wowGuidedData.builds, catalog: wowClientData,
      resolve: wowModule.resolveWowGuidedBuild, availablePoints: wowModule.availableWowTalentPoints,
      validate: wowModule.validateWowTalentAllocation }, storage });
  assert.match(html, /31 \/ 31/);
  assert.match(html, /Level 40 respec: this route resets earlier talent ranks/);
});

test('Mage leveling shares zone, dungeon and checklist renderers across specs, levels, factions and refreshes', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const mage = wowPack.classes.find(record => record.id === 'mage');
  const guideData = {
    classRecord: mage,
    warriorLeveling: wowPack.warriorLeveling,
    mageLeveling: wowPack.mageLeveling,
    mageEquipment: wowPack.mageEquipment,
    zones: wowPack.zones,
    dungeons: wowPack.dungeons,
    sources: wowPack.sources
  };
  const values = new Map();
  const storage = { getItem(key) { return values.get(key) ?? null; }, setItem(key, value) { values.set(key, String(value)); } };
  assert.ok(wowPack.mageLeveling.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.ok(wowPack.mageLeveling.classQuests.every(quest => quest.sourceIds.every(id => wowPack.sources.some(source => source.id === id))));
  assert.match(appSource, /mageLeveling:\s*wowData\.mageLeveling/);
  assert.match(appSource, /warriorLeveling:\s*wowData\.warriorLeveling/);
  assert.match(wowPageSource, /mageLeveling:\s*data\.mageLeveling/);
  assert.match(wowPageSource, /warriorLeveling:\s*data\.warriorLeveling/);

  for (const specializationId of ['arcane', 'fire', 'frost']) {
    for (const faction of ['Alliance', 'Horde']) {
      for (const level of [10, 25, 40, 60]) {
        const panel = module.getCompanionPanel({ classId: 'mage', specializationId, faction, level, tab: 'leveling' }, guideData).warriorLeveling;
        assert.equal(panel.className, 'Mage');
        assert.equal(panel.specializationId, specializationId);
        assert.ok(panel.currentZones.length, `${faction} has a current source-backed zone at ${level}`);
        assert.ok(panel.currentZones.every(zone => [faction, 'Contested', 'Both'].includes(zone.faction)));
        assert.ok(panel.dungeons.every(dungeon => level >= dungeon.minLevel && level <= dungeon.maxLevel));
        assert.ok(panel.classQuests.every(quest => quest.factions.includes(faction)));
        assert.ok(panel.gearUpgrades.every(item => item.specializations.includes(specializationId) && (!item.faction || item.faction === faction)));
        values.set('bm-wow-leveling-companion-v1:mage', JSON.stringify({ level, specializationId, faction, tab: 'leveling' }));
        const html = module.renderLevelingCompanion({ classId: 'mage', currentLevel: level, selectedSpecialization: specializationId, guideData, storage });
        assert.match(html, /data-leveling-class="mage"/);
        assert.match(html, /data-warrior-leveling-guide/);
        assert.match(html, /class="wow-warrior-level-zone is-current/);
        if (level < 60) assert.match(html, /class="wow-warrior-level-zone is-upcoming/);
        else assert.match(html, /No upcoming faction-matched zone range is recorded/);
        assert.match(html, /data-warrior-checklist-filter/);
        assert.match(html, /Available now/);
        assert.match(html, /Coming up/);
        assert.match(html, /Completed \/ earlier levels/);
        assert.match(html, /data-warrior-checklist-task="mage-quest-/);
        assert.match(html, /wow-warrior-leveling-upgrades/);
        if (panel.dungeons.length) assert.match(html, /wow-warrior-dungeon-list/);
        else assert.match(html, /No verified dungeon range is recorded for this level/);
        assert.match(html, /Mage Leveling Checklist/);
      }
    }
  }

  const taskId = 'mage-quest-10-alliance';
  assert.equal(module.saveWarriorChecklistProgress([taskId], storage, 'mage'), true);
  assert.equal(module.MAGE_CHECKLIST_STORAGE_KEY, 'bm-mage-leveling-checklist-v1');
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'mage'))), [taskId]);
  values.set('bm-wow-leveling-companion-v1:mage', JSON.stringify({ level: 25, specializationId: 'frost', faction: 'Alliance', tab: 'leveling' }));
  const refreshed = module.renderLevelingCompanion({ classId: 'mage', currentLevel: 1, selectedSpecialization: 'arcane', guideData, storage });
  assert.match(refreshed, new RegExp(`data-warrior-checklist-task="${taskId}"[^>]* checked`));
  const state = module.loadCompanionState('mage', { level: 25, specializationId: 'frost', faction: 'Alliance' }, mage.specializations, storage);
  const switched = module.changeCompanionSpecialization(state, 'fire', mage.specializations, storage);
  assert.equal(switched.level, 25);
  assert.equal(switched.faction, 'Alliance');
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'mage'))), [taskId]);
  assert.match(portalStyles, /\.wow-mage-companion \.wow-warrior-leveling-upgrades \{ grid-template-columns:1fr; \}/);
  assert.match(portalStyles, /:is\(\.wow-shaman-companion,\.wow-mage-companion\) \.wow-shaman-leveling \.wow-warrior-level-zones \{ grid-template-columns:1fr; \}/);

  const handlers = {};
  const levelInput = { value: '25', matches: selector => selector === '[data-companion-level-input]', setAttribute() {} };
  const levelOutput = { value: '25', textContent: '25' };
  const levelBadge = { textContent: 'Level 25' };
  const specialization = { value: 'frost', matches: selector => selector === '[data-companion-spec]' };
  const panelElement = { innerHTML: '', setAttribute() {}, querySelectorAll: () => [] };
  const status = { textContent: '' };
  const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming']
    .map(tab => ({ dataset: { companionTab: tab }, setAttribute() {} }));
  const companion = {
    dataset: {}, contains: () => true,
    querySelector(selector) { return ({ '[data-companion-level-input]': levelInput, '[data-companion-level]': levelOutput,
      '[data-companion-level-badge]': levelBadge, '[data-companion-spec]': specialization,
      '[data-companion-panel]': panelElement, '[data-companion-status]': status })[selector]; },
    querySelectorAll: () => tabs,
    addEventListener(type, handler) { handlers[type] = handler; }
  };
  storage.setItem('bm-wow-leveling-companion-v1:mage', JSON.stringify({ level: 25, specializationId: 'arcane', faction: 'Alliance', tab: 'overview' }));
  module.initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'mage', currentLevel: 1,
    selectedSpecialization: 'arcane', guideData, storage });
  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? tabs.find(tab => tab.dataset.companionTab === 'leveling') : null } });
  assert.match(panelElement.innerHTML, /Arcane · control mana and use proc windows/);
  assert.match(panelElement.innerHTML, /Mage Leveling Checklist/);
  handlers.change({ target: { matches: selector => selector === '[data-warrior-checklist-task]', dataset: { levelingChecklistTask: taskId }, checked: true } });
  assert.deepEqual(JSON.parse(storage.getItem(module.MAGE_CHECKLIST_STORAGE_KEY)), [taskId]);
  assert.match(panelElement.innerHTML, new RegExp(`data-warrior-checklist-task="${taskId}"[^>]* checked`));
  specialization.value = 'fire';
  handlers.change({ target: specialization });
  assert.match(panelElement.innerHTML, /Fire · convert Heating Up into burst/);
  assert.match(panelElement.innerHTML, new RegExp(`data-warrior-checklist-task="${taskId}"[^>]* checked`));
  levelInput.value = '30';
  handlers.input({ target: levelInput });
  assert.equal(levelOutput.value, '30');
  assert.match(panelElement.innerHTML, /Level 30/);
  assert.match(panelElement.innerHTML, new RegExp(`data-warrior-checklist-task="${taskId}"[^>]* checked`));
  assert.deepEqual(JSON.parse(storage.getItem(module.MAGE_CHECKLIST_STORAGE_KEY)), [taskId]);
});

test('Paladin leveling filters shared zones and quests by level and faction, switches specs, and persists checklist tasks', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const paladin = wowPack.classes.find(record => record.id === 'paladin');
  const guideData = { classRecord: paladin, warriorLeveling: wowPack.warriorLeveling, paladinLeveling: wowPack.paladinLeveling,
    paladinEquipment: wowPack.paladinEquipment, sources: wowPack.sources, dungeons: wowPack.dungeons };
  const values = new Map();
  const storage = { getItem(key) { return values.get(key) ?? null; }, setItem(key, value) { values.set(key, String(value)); } };
  assert.ok(wowPack.paladinLeveling.sourceIds.every(id => wowPack.sources.some(source => source.id === id)));
  assert.ok(wowPack.paladinLeveling.classQuests.every(quest => quest.sourceIds.every(id => wowPack.sources.some(source => source.id === id))));
  assert.deepEqual(wowPack.paladinLeveling.levelBands.map(band => [band.minLevel, band.maxLevel]), [[1, 20], [21, 40], [41, 59], [60, 60]]);
  assert.match(wowPageSource, /paladinLeveling:\s*data\.paladinLeveling/);

  for (const [level, bandName] of [[10, '1–20'], [30, '21–40'], [50, '41–59'], [60, '60–60']]) {
    for (const faction of ['Alliance', 'Horde']) for (const specializationId of ['holy', 'protection', 'retribution']) {
      const panel = module.getCompanionPanel({ classId: 'paladin', faction, specializationId, level, tab: 'leveling' }, guideData).warriorLeveling;
      assert.equal(panel.className, 'Paladin');
      assert.equal(`${panel.levelBand.minLevel}–${panel.levelBand.maxLevel}`, bandName);
      assert.equal(panel.specializationId, specializationId);
      assert.ok(panel.currentZones.length, `${faction} has a level-fit zone at ${level}`);
      assert.ok(panel.currentZones.every(zone => [faction, 'Contested', 'Both'].includes(zone.faction)));
      assert.ok(panel.dungeons.every(dungeon => level >= dungeon.minLevel && level <= dungeon.maxLevel));
      assert.ok(panel.classQuests.every(quest => quest.factions.includes(faction)));
    }
  }
  const atEleven = module.getCompanionPanel({ classId: 'paladin', faction: 'Alliance', specializationId: 'retribution', level: 11, tab: 'leveling' }, guideData).warriorLeveling;
  assert.ok(module.groupWarriorChecklistTasks(atEleven.checklistTasks, 11, []).upcoming.some(task => task.id === 'paladin-quest-redemption-alliance'));
  const atTwelve = module.getCompanionPanel({ classId: 'paladin', faction: 'Alliance', specializationId: 'holy', level: 12, tab: 'leveling' }, guideData).warriorLeveling;
  assert.ok(module.groupWarriorChecklistTasks(atTwelve.checklistTasks, 12, []).available.some(task => task.id === 'paladin-quest-redemption-alliance'));
  assert.ok(atTwelve.classQuests.some(quest => quest.title === 'The Tome of Divinity' && quest.rewards.includes('Unlocks Redemption')));
  assert.ok(!atTwelve.classQuests.some(quest => quest.factions.includes('Horde')));
  const hordeAt20 = module.getCompanionPanel({ classId: 'paladin', faction: 'Horde', specializationId: 'retribution', level: 20, tab: 'leveling' }, guideData).warriorLeveling;
  assert.ok(hordeAt20.classQuests.some(quest => quest.title === 'Old Fire-Eye' && quest.rewards.includes('Wolfsbane')));
  assert.ok(!hordeAt20.classQuests.some(quest => quest.title === 'The Test of Righteousness'));

  const state = module.loadCompanionState('paladin', { level: 32, faction: 'Alliance', specializationId: 'holy', tab: 'leveling' }, paladin.specializations, storage);
  const switched = module.changeCompanionSpecialization(state, 'protection', paladin.specializations, storage);
  assert.equal(switched.level, 32);
  assert.equal(switched.specializationId, 'protection');
  assert.equal(module.getCompanionPanel(switched, guideData).warriorLeveling.specializationGuidance.title, wowPack.paladinLeveling.specializationGuidance.protection.title);

  const taskId = 'paladin-quest-verigans-fist';
  assert.equal(module.PALADIN_CHECKLIST_STORAGE_KEY, 'bm-paladin-leveling-checklist-v1');
  assert.equal(module.saveWarriorChecklistProgress([taskId], storage, 'paladin'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(module.loadWarriorChecklistProgress(storage, 'paladin'))), [taskId]);
  values.set('bm-wow-leveling-companion-v1:paladin', JSON.stringify({ level: 20, faction: 'Alliance', specializationId: 'retribution', tab: 'leveling' }));
  const html = module.renderLevelingCompanion({ classId: 'paladin', currentLevel: 1, selectedSpecialization: 'holy', guideData, storage });
  assert.match(html, /data-leveling-class="paladin"/);
  assert.match(html, /data-warrior-leveling-guide/);
  assert.match(html, /class="wow-warrior-level-zone is-current/);
  assert.match(html, /Levels 1–20/);
  assert.match(html, /data-warrior-checklist-task="paladin-quest-verigans-fist"[^>]* checked/);
  assert.match(html, /Quest route, objectives and rewards/);
  assert.match(html, /Verigan’s Fist/);
  assert.match(html, /Starting NPC and area/);
  assert.match(html, /Deadmines, Shadowfang Keep, Blackfathom Deeps/);
  assert.match(html, /Paladin Leveling Checklist/);
  assert.match(html, /zone cards and ranges use the shared WoW: Forever zone directory/i);
  assert.ok(!values.has('bm-warrior-leveling-checklist-v1'), 'Paladin checklist progress uses an independent saved key');
});

test('Mage page data-loading and render path opens its first Talents view with all three allocated trees', () => {
  const companionKey = 'bm-wow-leveling-companion-v1:mage';
  const route = h.app.readRoute('#game/world-of-warcraft/classes/mage');
  const previousState = h.storedValues.get(companionKey);
  assert.equal(route.view, 'wow-class');
  for (const specializationId of ['arcane', 'fire', 'frost']) {
    for (const level of [1, 10, 25, 39, 40, 50, 57, 60]) {
      h.storedValues.set(companionKey, JSON.stringify({ classId: 'mage', specializationId, level, tab: 'talents' }));
      const html = h.app.renderPage(route);
      const allocated = Math.max(0, level - 9);
      assert.match(html, new RegExp(`${specializationId === 'arcane' ? 'Arcane' : specializationId === 'fire' ? 'Fire' : 'Frost'} talent tree · Level ${level}`));
      assert.equal((html.match(/class="wow-companion-tree(?: is-primary| is-secondary)/g) || []).length, 3,
        `${specializationId} at ${level}: Mage catalog resolves all three trees from the loaded app data`);
      assert.ok(html.includes(`${allocated} / ${wowModulePoints(level)}`), `${specializationId} at ${level}: renders the expected shared talent budget`);
      assert.ok(html.includes(`data-companion-tab="talents"`));
      assert.match(html, /data-talent-tooltip=/, 'rendered talents expose the shared rank-aware tooltip payload');
      if (specializationId === 'frost' && level === 57) assert.ok(html.includes('48 / 48'));
      if (specializationId === 'frost' && level === 60) assert.ok(html.includes('51 / 51'));
    }
  }
  if (previousState === undefined) h.storedValues.delete(companionKey);
  else h.storedValues.set(companionKey, previousState);
  function wowModulePoints(level) { return Math.max(0, level - 9); }
});

test('Mage companion first-click, specialization and level controls rerender the loaded talent tree', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const classRecord = wowPack.classes.find(item => item.id === 'mage');
  const talentClass = wowClientData.classes.find(item => item.id === 'mage');
  const handlers = {};
  const stored = new Map();
  const level = { value: '25', matches: selector => selector === '[data-companion-level-input]', setAttribute() {} };
  const output = { value: '25', textContent: '25' };
  const badge = { textContent: 'Level 25' };
  const specialization = { value: 'arcane', matches: selector => selector === '[data-companion-spec]' };
  const previous = { disabled: false, dataset: { companionLevelStep: '-1' } };
  const next = { disabled: false, dataset: { companionLevelStep: '1' } };
  const panel = { innerHTML: '', setAttribute() {}, querySelectorAll: () => [] };
  const status = { textContent: '' };
  const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming']
    .map(tab => ({ dataset: { companionTab: tab }, attributes: new Map(), setAttribute(name, value) { this.attributes.set(name, value); } }));
  const companion = {
    dataset: {},
    querySelector(selector) {
      return ({ '[data-companion-level-input]': level, '[data-companion-level]': output,
        '[data-companion-level-badge]': badge, '[data-companion-level-step="-1"]': previous,
        '[data-companion-level-step="1"]': next, '[data-companion-spec]': specialization,
        '[data-companion-panel]': panel, '[data-companion-status]': status })[selector];
    },
    querySelectorAll: () => tabs,
    addEventListener: (type, handler) => { handlers[type] = handler; }
  };
  module.initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'mage', currentLevel: 25,
    selectedSpecialization: 'arcane', guideData: { classRecord, talentClass }, progressionEngine: {
      builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild,
      availablePoints: wowModule.availableWowTalentPoints, validate: wowModule.validateWowTalentAllocation
    }, storage: { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) } });

  handlers.click({ target: { closest: selector => selector === '[data-companion-tab]' ? tabs.find(tab => tab.dataset.companionTab === 'talents') : null } });
  assert.ok(panel.innerHTML.includes('Arcane talent tree · Level 25'));
  assert.ok(panel.innerHTML.includes('16 / 16'));
  assert.equal((panel.innerHTML.match(/class="wow-companion-tree(?: is-primary| is-secondary)/g) || []).length, 3);

  specialization.value = 'fire';
  handlers.change({ target: specialization });
  assert.ok(panel.innerHTML.includes('Fire talent tree · Level 25'));
  assert.ok(panel.innerHTML.includes('16 / 16'));
  handlers.click({ target: { closest: selector => selector === '[data-companion-level-step]' ? next : null } });
  assert.equal(level.value, '26');
  assert.ok(panel.innerHTML.includes('Fire talent tree · Level 26'));
  assert.ok(panel.innerHTML.includes('17 / 17'));
  specialization.value = 'frost';
  handlers.change({ target: specialization });
  assert.ok(panel.innerHTML.includes('Frost talent tree · Level 26'));
  assert.ok(panel.innerHTML.includes('17 / 17'));
  handlers.click({ target: { closest: selector => selector === '[data-companion-level-step]' ? previous : null } });
  assert.equal(level.value, '25');
  assert.ok(panel.innerHTML.includes('Frost talent tree · Level 25'));
  assert.ok(panel.innerHTML.includes('16 / 16'));
  assert.ok(panel.innerHTML.includes('data-talent-tooltip='));
  assert.equal(status.textContent, '');
});

test('Warrior app data wiring loads level-34 Combat and shared Accessories for every specialization', () => {
  assert.match(appSource, /warriorCombat:\s*wowData\.warriorCombat/);
  assert.match(appSource, /warriorEquipment:\s*wowData\.warriorEquipment/);
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = {
    classRecord: warrior, guide: warrior.starterGuide, zones: wowPack.zones, dungeons: wowPack.dungeons,
    warriorLeveling: wowPack.warriorLeveling, warriorEquipment: wowPack.warriorEquipment,
    warriorCombat: wowPack.warriorCombat, warriorProfessions: wowPack.warriorProfessions,
    sources: wowPack.sources, specializationGuides: warrior.specializationGuides,
    talentClass: wowClientData.classes.find(item => item.id === 'warrior'), combatCatalog: wowClientData
  };
  const render = (level, specializationId, tab) => companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId, guideData,
    progressionEngine: { builds: wowGuidedData.builds, catalog: wowClientData,
      resolve: wowModule.resolveWowGuidedBuild, validate: wowModule.validateWowTalentAllocation,
      availablePoints: wowModule.availableWowTalentPoints },
    storage: { getItem: () => JSON.stringify({ level, specializationId, tab }) }
  });
  for (const specializationId of ['arms', 'fury', 'protection']) {
    const combat = render(34, specializationId, 'combat');
    assert.ok(combat.includes('data-combat-level="34"'));
    assert.ok(combat.includes(`data-combat-specialization="${specializationId}"`));
    assert.ok(!combat.includes('Verified combat guidance is not loaded for this specialization.'));
    for (const level of [10, 15, 25, 34, 40, 60]) {
      const gear = render(level, specializationId, 'gear');
      assert.ok(gear.includes('data-gear-category="accessory"'), `${specializationId} shared accessories load at ${level}`);
      const talents = render(level, specializationId, 'talents');
      const points = level - 9;
      assert.ok(talents.includes(`${points} / ${points}`), `${specializationId} level ${level} budget: ${talents.match(/<strong>[^<]*<\/strong><span>points spent[^<]*/)?.[0] || 'no meter'}`);
      assert.ok(talents.includes(`class="wow-companion-tree is-primary tree-${specializationId}"`));
      assert.equal((talents.match(/class="wow-companion-tree is-(?:primary|secondary) tree-(?:arms|fury|protection)"/g) || []).length, 3);
      assert.ok((talents.match(/class="wow-companion-tree-node is-spent"/g) || []).length > 0);
    }
  }
});

test('Warrior companion tabs omit visible source references while source metadata remains available', () => {
  const key = 'bm-wow-leveling-companion-v1:warrior';
  const saved = h.storedValues.get(key);
  const sourceIds = wowPack.classes.find(item => item.id === 'warrior').specializationGuides.arms.sourceIds;
  try {
    for (const tab of ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'professions']) {
      h.storedValues.set(key, JSON.stringify({ level: 20, specializationId: 'arms', tab }));
      const html = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/warrior'));
      assert.ok(!html.includes('wow-companion-guide-sources'), `${tab} omits generic citations`);
      assert.ok(!html.includes('wow-stat-explanation-sources'), `${tab} omits inline citations`);
      assert.ok(!html.includes('wow-companion-build-source'), `${tab} omits build citations`);
      assert.ok(!html.includes('wow-companion-tier-source'), `${tab} omits source disclosure citations`);
    }
    assert.ok(sourceIds.every(id => wowPack.sources.some(source => source.id === id)), 'source attribution remains in structured guide data');
    assert.ok(h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/warrior')).includes('Open Forever trainer spellbook'));
  } finally {
    if (saved === undefined) h.storedValues.delete(key);
    else h.storedValues.set(key, saved);
  }
});

test('Warrior Overview presents sourced Strengths and Weaknesses in distinct responsive panels', () => {
  const key = 'bm-wow-leveling-companion-v1:warrior';
  const saved = h.storedValues.get(key);
  const overview = wowPack.classes.find(item => item.id === 'warrior').specializationGuides.arms.sections.overview.sections;
  try {
    h.storedValues.set(key, JSON.stringify({ level: 20, specializationId: 'arms', tab: 'overview' }));
    const html = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/warrior'));
    const contextPosition = html.indexOf('class="wow-warrior-overview-context"');
    const strengthsPosition = html.indexOf('class="wow-warrior-overview-points is-strengths"');
    const weaknessesPosition = html.indexOf('class="wow-warrior-overview-points is-weaknesses"');
    assert.ok(contextPosition >= 0 && contextPosition < strengthsPosition);
    assert.ok(strengthsPosition < weaknessesPosition);
    assert.equal((html.match(/class="wow-warrior-overview-points is-(?:strengths|weaknesses)"/g) || []).length, 2);
    assert.equal((html.match(/aria-hidden="true">[+−]<\/span>/g) || []).length, 2);
    assert.ok(!html.includes('wow-warrior-overview-point-sign'));
    for (const point of [...overview.find(section => section.title === 'Strengths').items, ...overview.find(section => section.title === 'Weaknesses').items]) assert.ok(html.includes(point), point);
    assert.ok(html.includes('aria-hidden="true">+</span>'));
    assert.ok(html.includes('aria-hidden="true">−</span>'));
    assert.match(portalStyles, /\.wow-warrior-overview-panels \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(portalStyles, /\.wow-warrior-overview-points \{ display:flex; min-width:0; flex-direction:column;/);
    assert.match(portalStyles, /\.wow-warrior-overview-points li::before \{ position:absolute;/);
    assert.match(portalStyles, /\.wow-warrior-overview-context \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(portalStyles, /\.wow-companion-tabs \[role="tab"\].*font:650 \.82rem/);
    assert.match(portalStyles, /\.wow-companion-level-stepper \{ display:grid; grid-column:1\/-1;/);
    assert.match(portalStyles, /@media\(max-width:580px\) \{[\s\S]*?\.wow-class-guide \.wow-warrior-overview-context,\.wow-class-guide \.wow-warrior-overview-panels \{ grid-template-columns:1fr; \}/);
  } finally {
    if (saved === undefined) h.storedValues.delete(key);
    else h.storedValues.set(key, saved);
  }
});

test('Warrior gear guide follows level and specialization data without filling missing item lists', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const renderGear = (specializationId, level) => companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId,
    guideData: { classRecord: warrior },
    storage: { getItem: () => JSON.stringify({ level, specializationId, tab: 'gear' }) }
  });
  const furyBeforeDualWield = renderGear('fury', 19);
  assert.ok(furyBeforeDualWield.includes('Fury · Weapons &amp; Gear · Level 19'));
  assert.ok(furyBeforeDualWield.includes('Keep your strongest current weapon equipped'));
  assert.ok(furyBeforeDualWield.includes('No spec-only armor path is recorded'));
  assert.ok(!furyBeforeDualWield.includes('Corpsemaker'));
  const furyAfterDualWield = renderGear('fury', 20);
  assert.ok(furyAfterDualWield.includes('After training Dual Wield at level 20'));
  const protection = renderGear('protection', 35);
  assert.ok(protection.includes('Protection · Weapons &amp; Gear · Level 35'));
  assert.ok(protection.includes('No verified Protection equipment guidance or item records are stored yet.'));
});

test('Warrior equipment recommendations filter by level, faction, specialization, and slot', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = { classRecord: warrior, warriorEquipment: wowPack.warriorEquipment, sources: wowPack.sources };
  const render = (level, faction, specializationId) => companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId, guideData,
    storage: { getItem: () => JSON.stringify({ level, faction, specializationId, tab: 'gear' }) }
  });

  const allianceArms = render(18, 'Alliance', 'arms');
  assert.ok(allianceArms.includes('Gloves of the Fang'));
  assert.ok(allianceArms.includes('Upcoming · Available at Level 20'));
  assert.ok(!allianceArms.includes("Ruga&#39;s Bulwark"));
  assert.ok(!allianceArms.includes('Kresh&#39;s Back'), 'shield records are Protection-only');
  assert.ok(allianceArms.includes('data-gear-category="armor" data-gear-slot="Shoulders"'));

  const shieldRecords = wowPack.warriorEquipment.items.filter(item => item.slot === 'Shield');
  assert.ok(shieldRecords.some(item => item.name === "Ruga's Bulwark" && item.faction === 'Horde'));
  assert.ok(shieldRecords.some(item => item.name === "Furen's Favor" && item.faction === 'Alliance'));
  assert.ok(shieldRecords.every(item => item.specializations.includes('protection')));

  const level50Arms = render(50, 'Alliance', 'arms');
  assert.ok(level50Arms.includes('Fury Visor'));
  assert.ok(level50Arms.includes('Razorsteel Shoulders'));
  assert.ok(level50Arms.includes('Diamond Flask'));
  assert.ok(level50Arms.includes('<dt>Required level</dt><dd>Not listed in item record</dd>'));
  const royalSeal = wowPack.warriorEquipment.items.find(item => item.id === 'royal-seal-of-eldrethalas');
  assert.equal(royalSeal.availabilityLevel, 54);
  assert.deepEqual(royalSeal.specializations, ['protection']);

  for (const level of [15, 25, 35, 45, 60]) for (const specializationId of ['arms', 'fury', 'protection']) {
    const html = render(level, 'Alliance', specializationId);
    assert.ok(html.includes('data-gear-category="accessory"'), `${specializationId} has accessory recommendations at level ${level}`);
    assert.ok(!html.includes('No verified Warrior equipment guidance or item records are stored yet.'), `${specializationId} shared data is wired at level ${level}`);
    assert.ok(html.includes(`· Weapons &amp; Gear · Level ${level}`), `${specializationId} gear view follows the selected level`);
  }
  for (const [level, specializationId, itemName, availability] of [
    [15, 'arms', "Veteran's Chain Shirt", 'Available now · Available at Level 15'],
    [25, 'fury', "Veteran's Chain Helm", 'Available now · Available at Level 25'],
    [35, 'protection', 'Pronged Reaver', 'Available now · Available at Level 30'],
    [45, 'arms', 'Scarlet Leggings', 'Available now · Available at Level 39'],
    [60, 'fury', "Hurley's Tankard", 'Available now · Available at Level 52'],
  ]) {
    const html = render(level, 'Alliance', specializationId);
    assert.ok(html.includes(itemName.replaceAll("'", '&#39;')), `${specializationId} shows ${itemName} at ${level}`);
    assert.ok(html.includes(availability), `${itemName} availability follows level ${level}`);
    assert.ok(html.includes('data-gear-group="available"'));
  }
  const upcomingAt45 = render(45, 'Horde', 'protection');
  assert.match(upcomingAt45, /Lord General&#39;s Sword[\s\S]*?Upcoming · Available at Level 51/);
  const atlasItems = wowPack.warriorEquipment.items.filter(item => item.sourceIds?.includes('forever-atlas-warrior-gear'));
  assert.equal(atlasItems.length, 41);
  assert.ok(wowPack.warriorEquipment.sourceIds.includes('forever-atlas-warrior-gear'));
  assert.ok(atlasItems.every(item => item.verificationDate === '2026-11-24' && item.classRequirement && item.factionRestriction));
  assert.ok(atlasItems.every(item => wowPack.sources.some(source => source.id === 'forever-atlas-warrior-gear')));
  assert.ok(atlasItems.every(item => wowPack.dungeons.some(dungeon => dungeon.id === item.dungeonId)), 'new dungeon drops link to existing dungeon records');
  assert.ok(atlasItems.every(item => item.sourceUrl && item.acquisitionSourceUrl));
  const armsAt60 = render(60, 'Alliance', 'arms');
  const furyAt60 = render(60, 'Alliance', 'fury');
  const protectionAt60 = render(60, 'Alliance', 'protection');
  assert.ok(armsAt60.includes('Hammer of Thundering Hooves'));
  assert.ok(!furyAt60.includes('Hammer of Thundering Hooves'), 'two-handed Arms gear stays specialization-filtered');
  assert.ok(furyAt60.includes('Cinderedge Crescent'));
  for (const id of ['bloodslash-axe', 'dreadfrost-saber', 'toofbreaker', 'cinderedge-crescent', 'scaleguard-scimitar', 'talon-of-torrel']) {
    assert.equal(atlasItems.find(item => item.id === id)?.slot, 'One-Hand', `${id} can fill either one-handed weapon hand`);
  }
  assert.ok(protectionAt60.includes('Raptorscale Bulwark'));
  const allianceAt60 = render(60, 'Alliance', 'protection');
  const hordeAt60 = render(60, 'Horde', 'protection');
  assert.ok(allianceAt60.includes('Theramore Defender’s Gauntlets'));
  assert.ok(!allianceAt60.includes('Kor’kron Battle Gauntlets'));
  assert.ok(hordeAt60.includes('Kor’kron Battle Gauntlets'));
  assert.ok(!hordeAt60.includes('Theramore Defender’s Gauntlets'));
  const wingblade = wowPack.warriorEquipment.items.find(item => item.id === 'wingblade');
  assert.equal(wingblade.requiredLevel, null, 'the database does not state a minimum level for Wingblade');
  assert.ok(wingblade.sourceUrl && wingblade.sourceIds.includes('icy-wow-forever-items'));
  assert.ok(wingblade.sourceIds.every(id => wowPack.sources.some(source => source.id === id)), 'new item source IDs resolve to retained source metadata');
  for (const record of [...wowPack.warriorEquipment.items, ...wowPack.classes.find(item => item.id === 'warrior').specializationGuides.arms.sections.gear.equipmentGuide.items]) {
    assert.ok(record.sourceUrl && record.sourceIds?.length, `${record.name} keeps source metadata`);
  }
});

test('Warrior Combat filters ability availability by level and renders specialization priorities', async () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guideData = {
    classRecord: warrior,
    warriorCombat: wowPack.warriorCombat,
    combatCatalog: wowClientData,
    talentClass: wowClientData.classes.find(item => item.id === 'warrior')
  };
  const render = (level, specializationId) => companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: level, selectedSpecialization: specializationId, guideData,
    storage: { getItem: () => JSON.stringify({ level, specializationId, tab: 'combat' }) }
  });

  const armsBeforeSlam = render(19, 'arms');
  assert.ok(armsBeforeSlam.includes('data-combat-level="19"'));
  assert.ok(armsBeforeSlam.includes('data-combat-specialization="arms"'));
  assert.ok(armsBeforeSlam.includes('Upcoming · Minimum level 20'));
  assert.ok(armsBeforeSlam.includes('class="wow-warrior-combat-step is-upcoming is-locked"'));
  assert.ok(armsBeforeSlam.includes('Single target') && armsBeforeSlam.includes('Multiple enemies') && armsBeforeSlam.includes('Defensive situations'));
  assert.ok(armsBeforeSlam.includes('Combat Priority'));
  assert.ok(armsBeforeSlam.includes('Opening a Fight') && armsBeforeSlam.includes('Rage Management'));

  const armsAtThirty = render(30, 'arms');
  assert.ok(armsAtThirty.includes('Sweeping Strikes'));
  assert.ok(armsAtThirty.includes('New at this level'));
  assert.ok(armsAtThirty.includes('not a fixed rotation'));
  const renderedIcons = [...armsAtThirty.matchAll(/<img src="(assets\/images\/wow-forever\/icons\/[^"]+)" alt=""/g)];
  assert.ok(renderedIcons.length > 0, 'matching local Warrior ability icons render when available');
  for (const [, iconPath] of renderedIcons) assert.ok((await readFile(resolve(root, 'dist', iconPath))).length > 0, `local icon exists: ${iconPath}`);

  const furyAtThirtyFive = render(35, 'fury');
  assert.ok(furyAtThirtyFive.includes('data-combat-specialization="fury"'));
  assert.ok(furyAtThirtyFive.includes('Upcoming · Minimum level 36'));
  const furyAtThirtySix = render(36, 'fury');
  assert.ok(furyAtThirtySix.includes('Whirlwind'));
  assert.ok(furyAtThirtySix.includes('New at this level'));
  assert.ok(furyAtThirtySix.includes('Berserker Stance'));

  const protectionAtThirtyNine = render(39, 'protection');
  assert.ok(protectionAtThirtyNine.includes('data-combat-specialization="protection"'));
  assert.ok(protectionAtThirtyNine.includes('Upcoming · Minimum level 40'));
  const protectionAtForty = render(40, 'protection');
  assert.ok(protectionAtForty.includes('Shield Slam'));
  assert.ok(protectionAtForty.includes('New at this level'));
  assert.ok(protectionAtForty.includes('Shield Block'));

  for (const level of [15, 23, 35, 60]) for (const specializationId of ['arms', 'fury', 'protection']) {
    const html = render(level, specializationId);
    assert.ok(html.includes(`data-combat-level="${level}"`), `${specializationId} combat level ${level} loads`);
    assert.ok(html.includes(`data-combat-specialization="${specializationId}"`), `${specializationId} combat key resolves at ${level}`);
    assert.ok(html.includes('data-ability-availability="available"'), `${specializationId} has verified available abilities at ${level}`);
    if (level < 60) assert.ok(html.includes('data-ability-availability="upcoming"'), `${specializationId} distinguishes upcoming abilities at ${level}`);
    assert.ok(html.includes('Does:</strong>') && html.includes('When to use:</strong>') && html.includes('Minimum level'), `${specializationId} renders ability guidance and verified level at ${level}`);
    assert.ok(html.toLowerCase().includes('context-based priority list') && html.toLowerCase().includes('not a fixed sequence'), `${specializationId} explains priority systems at ${level}`);
    assert.ok(!html.includes('Verified combat guidance is not loaded'), `${specializationId} has sourced combat at ${level}`);
  }
  const level23 = render(23, 'arms');
  const mortalStrikePosition = level23.indexOf('<strong>Mortal Strike</strong>');
  const mortalStrikeStart = level23.lastIndexOf('<li class="', mortalStrikePosition);
  const mortalStrikeCard = level23.slice(mortalStrikeStart, level23.indexOf('</li>', mortalStrikePosition));
  assert.ok(mortalStrikeCard.includes('data-ability-availability="upcoming"') && mortalStrikeCard.includes('Upcoming · Minimum level 40') && mortalStrikeCard.includes('When to use:</strong> Upcoming:'), 'Mortal Strike at level 23 is explicitly upcoming, never immediately usable');
  const incompleteCatalog = { ...wowClientData, spellDescriptions: Object.fromEntries(Object.entries(wowClientData.spellDescriptions).filter(([key]) => !key.startsWith('Warrior|Slam|'))) };
  const unverifiedAbilityHtml = companionModule.renderLevelingCompanion({
    classId: 'warrior', currentLevel: 23, selectedSpecialization: 'arms',
    guideData: { ...guideData, combatCatalog: incompleteCatalog },
    storage: { getItem: () => JSON.stringify({ level: 23, specializationId: 'arms', tab: 'combat' }) }
  });
  assert.ok(unverifiedAbilityHtml.includes('data-ability-availability="unverified"') && unverifiedAbilityHtml.includes('Availability unverified') && unverifiedAbilityHtml.includes('Confirm that this ability is trained'), 'missing ability training metadata is explicitly unverified');

  const otherClass = companionModule.renderLevelingCompanion({ classId: 'paladin', currentLevel: 30, selectedSpecialization: 'retribution', guideData: { classRecord: wowPack.classes.find(item => item.id === 'paladin') } });
  assert.ok(otherClass.includes('data-companion-tab="combat"'), 'Paladin foundation includes the shared Combat tab');
});

test('Warrior talent layout uses full-width equal trees without desktop overflow and stacks responsively', () => {
  assert.match(portalStyles, /\.wow-class-guide \.wow-companion-panel:has\(\.wow-companion-tree\) \{ grid-template-columns:minmax\(0,1fr\); \}/);
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-companion-tree-stack \{ display:grid; grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-companion-tree-scroll \{ overflow:visible;/);
  assert.match(portalStyles, /\.wow-leveling-companion \.wow-companion-tree-grid \{[^}]*grid-template-columns:repeat\(var\(--talent-columns\),minmax\(0,1fr\)\)[^}]*width:100%;/);
  assert.match(portalStyles, /@media\(max-width:900px\) \{\s*\.wow-leveling-companion \.wow-companion-tree-stack \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); \}/);
  assert.match(portalStyles, /@media\(max-width:580px\) \{\s*\.wow-leveling-companion \.wow-companion-tree-stack \{ grid-template-columns:1fr; \}/);
});

test('companion automatically updates sourced talent ranks with level and specialization', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const talentClass = wowClientData.classes.find(item => item.id === 'warrior');
  const arms = talentClass.trees.find(tree => tree.id === 'arms');
  const saved = new Map();
  const storage = { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) };
  const engine = {
    catalog: wowClientData, builds: wowGuidedData.builds,
    availablePoints: wowModule.availableWowTalentPoints,
    validate: wowModule.validateWowTalentAllocation,
    resolve: wowModule.resolveWowGuidedBuild
  };
  const druidTalentClass = wowClientData.classes.find(item => item.id === 'druid');
  assert.equal(companionModule.findCompanionTalentTree(druidTalentClass, 'feral', 'Feral').id, 'feral-combat');

  const rowTwo = arms.talents.find(talent => talent.row === 2);
  const prerequisiteChild = arms.talents.find(talent => talent.prerequisite);
  assert.equal(companionModule.companionTalentLock(rowTwo, arms, {}).tierLocked, true);
  assert.equal(companionModule.companionTalentLock(prerequisiteChild, arms, {}).prerequisiteLocked, true);
  const rowOne = arms.talents.filter(talent => talent.row === 1);
  let fivePoints = {};
  let points = 0;
  for (const talent of rowOne) {
    while (points < 5 && (fivePoints[talent.id] || 0) < talent.maxRank) {
      const next = wowModule.adjustWowTalentRank(talentClass, fivePoints, talent.id, 1, 51);
      assert.equal(next.error, '');
      fivePoints = next.allocation;
      points++;
    }
  }
  assert.equal(points, 5);
  assert.equal(companionModule.companionTalentLock(rowTwo, arms, fivePoints).tierLocked, false);
  const deeper = arms.talents.find(talent => talent.row === 3);
  const validSecondTier = { ...fivePoints, [rowTwo.id]: 1 };
  assert.deepEqual(JSON.parse(JSON.stringify(companionModule.validateCompanionTalentTiers(arms, validSecondTier))), []);
  const invalidTierRefund = { ...fivePoints, [rowOne[0].id]: fivePoints[rowOne[0].id] - 1, [rowTwo.id]: 1 };
  if (!invalidTierRefund[rowOne[0].id]) delete invalidTierRefund[rowOne[0].id];
  assert.equal(companionModule.validateCompanionTalentTiers(arms, invalidTierRefund).length, 1);
  assert.equal(companionModule.validateCompanionTalentTiers(arms, { [deeper.id]: 1 }).length, 1);

  const handlers = {};
  const levelInput = { value: '10', matches: selector => selector === '[data-companion-level-input]', setAttribute() {} };
  const levelOutput = { value: '10', textContent: '10' };
  const levelBadge = { textContent: 'Level 10' };
  const specSelect = { value: 'arms', matches: selector => selector === '[data-companion-spec]' };
  const panel = { innerHTML: '', setAttribute() {} };
  const status = { textContent: '' };
  const tabs = ['overview', 'talents', 'gear'].map(tab => ({ dataset: { companionTab: tab }, tabIndex: -1, setAttribute() {}, focus() {} }));
  const companion = {
    dataset: {},
    querySelector(selector) { return ({ '[data-companion-level-input]': levelInput, '[data-companion-level]': levelOutput, '[data-companion-level-badge]': levelBadge, '[data-companion-spec]': specSelect, '[data-companion-panel]': panel, '[data-companion-status]': status })[selector]; },
    querySelectorAll: () => tabs,
    addEventListener: (type, handler) => { handlers[type] = handler; }
  };
  companionModule.initializeLevelingCompanion({ querySelector: () => companion }, {
    classId: 'warrior', currentLevel: 10, selectedSpecialization: 'arms',
    guideData: { classRecord: warrior, talentClass }, progressionEngine: engine, storage
  });
  const targetFor = (selector, element) => ({ closest: candidate => candidate === selector ? element : null });
  handlers.click({ target: targetFor('[data-companion-tab]', tabs[1]) });
  assert.ok(!panel.innerHTML.includes('Arms Warrior, level 10 to 60 point-by-point'));
  assert.ok(panel.innerHTML.includes('1 / 1'));
  assert.ok(!panel.innerHTML.includes('Manual Build'));
  assert.ok(!panel.innerHTML.includes('data-companion-talent-remove'));
  assert.ok(!panel.innerHTML.includes('data-companion-talent-mode'));
  assert.ok(!panel.innerHTML.includes('Talent progression not yet verified'));
  levelInput.value = '11';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /2 \/ 2/);
  levelInput.value = '15';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /6 \/ 6/);
  assert.match(panel.innerHTML, /3\/3/);
  assert.match(panel.innerHTML, /class="wow-companion-tree-node is-spent"[^>]*>[\s\S]*?3\/3/);
  levelInput.value = '35';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /26 \/ 26/);
  assert.match(panel.innerHTML, /Arms talent tree · Level 35/);
  assert.match(panel.innerHTML, /class="wow-companion-tree is-primary tree-arms"/);
  levelInput.value = '60';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /51 \/ 51/);
  levelInput.value = '35';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /26 \/ 26/);
  levelInput.value = '15';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /6 \/ 6/);
  const inspectableTalent = arms.talents.find(talent => talent.name === 'Improved Rend');
  const rankBeforeInspect = panel.innerHTML.match(/3\/3/)?.[0];
  handlers.click({ target: targetFor('[data-companion-talent]', { dataset: { companionTalent: inspectableTalent.id } }) });
  assert.ok(panel.innerHTML.includes('Rank 3 / 3'));
  assert.equal(panel.innerHTML.match(/3\/3/)?.[0], rankBeforeInspect, 'inspecting an icon does not change its allocated rank');
  levelInput.value = '10';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /1 \/ 1/);
  levelInput.value = '1';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /0 \/ 0/);
  levelInput.value = '9';
  handlers.input({ target: levelInput });
  assert.match(panel.innerHTML, /0 \/ 0/);
  specSelect.value = 'fury';
  handlers.change({ target: specSelect });
  assert.ok(panel.innerHTML.includes('Fury talent tree · Level 9'));
  assert.ok(panel.innerHTML.includes('0 / 0'));
  levelInput.value = '34';
  handlers.input({ target: levelInput });
  assert.ok(panel.innerHTML.includes('25 / 25'));
  specSelect.value = 'protection';
  handlers.change({ target: specSelect });
  assert.ok(panel.innerHTML.includes('Protection talent tree · Level 34'));
  assert.ok(panel.innerHTML.includes('25 / 25'));
  levelInput.value = '15';
  handlers.input({ target: levelInput });
  assert.ok(panel.innerHTML.includes('6 / 6'), 'lowering the level removes points beyond its budget');
});

test('companion renders resolver-provided ranks, local icons, descriptions, and next points', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  // Synthetic test-only adapter data exercises rendering; it is not a game build or recommendation.
  const fixtureClass = {
    id: 'fixture', name: 'Fixture', color: '#aabbcc',
    specializations: [{ id: 'path', name: 'Path', role: 'Damage' }],
    trees: [{ id: 'path', talents: [
      { id: 'fixture-learned', name: 'Learned Talent', row: 1, column: 1, maxRank: 3, rankEffects: ['Rank one text', 'Rank two text', 'Rank three text'], icon: 'assets/images/wow-forever/icons/ability_warrior_charge.jpg' },
      { id: 'fixture-next', name: 'Next Talent', row: 2, column: 2, maxRank: 1, rankEffects: ['Next description'], icon: 'assets/images/wow-forever/icons/ability_warrior_devastate.jpg' }
    ] }]
  };
  const build = { id: 'fixture-only', classId: 'fixture', specializationId: 'path', verificationStatus: 'verified', coverage: { status: 'complete', highestDocumentedLevel: 60 } };
  const html = companionModule.renderLevelingCompanion({
    classId: 'fixture', currentLevel: 15, selectedSpecialization: 'path',
    guideData: { classRecord: fixtureClass, talentClass: fixtureClass },
    progressionEngine: {
      builds: [build], catalog: { classes: [fixtureClass] }, availablePoints: () => 2,
      resolve: () => ({ valid: true, snapshotLevel: 15, total: 2, covered: true, allocation: { 'fixture-learned': 2 }, nextChange: { level: 16, talentId: 'fixture-next', rankAdded: 1 } })
    },
    storage: { getItem: () => JSON.stringify({ level: 15, specializationId: 'path', tab: 'talents', talentMode: 'recommended' }) }
  });
  assert.ok(html.includes('2 / 2'));
  assert.ok(html.includes('Learned Talent'));
  assert.ok(html.includes('2/3'));
  assert.ok(html.includes('Rank two text'));
  assert.ok(html.includes('assets/images/wow-forever/icons/ability_warrior_charge.jpg'));
  assert.ok(html.includes('Next recommended talent · Unlocks at level 16 · Next Talent'));
  assert.ok(html.includes('role="dialog" aria-label="Talent details" hidden'));
  assert.match(html, /data-companion-talent="fixture-learned" data-talent-tooltip=/);
  assert.match(html, /aria-describedby="fixture-companion-talent-tooltip" aria-controls="fixture-companion-talent-tooltip" aria-expanded="false"/);
  assert.ok(html.includes('&quot;currentEffect&quot;:&quot;Rank two text&quot;'));
  assert.ok(html.includes('&quot;nextEffect&quot;:&quot;Rank three text&quot;'));
  assert.ok(html.includes('&quot;rankOneEffect&quot;:&quot;Next description&quot;'), 'unallocated talents carry their verified rank-one preview');
  const rankTooltip = companionModule.renderTalentTooltipContent({ name: 'Learned Talent', rank: 2, maxRank: 3, currentEffect: 'Rank two text', rankOneEffect: 'Rank one text', nextEffect: 'Rank three text', level: 15, availablePoints: 6, requiredPoints: 0, pointsSpent: 0, prerequisite: '', locked: false }, String);
  assert.match(rankTooltip, /<strong>Current effect:<\/strong> Rank two text/);
  assert.match(rankTooltip, /<strong>Next rank \(3\):<\/strong> Rank three text/);
  const previewTooltip = companionModule.renderTalentTooltipContent({ name: 'Next Talent', rank: 0, maxRank: 1, currentEffect: '', rankOneEffect: 'Next description', nextEffect: '', level: 15, availablePoints: 6, requiredPoints: 5, pointsSpent: 2, prerequisite: 'Learned Talent', prerequisiteRank: 2, prerequisiteMaxRank: 3, locked: true }, String);
  assert.match(previewTooltip, /Preview · Rank 1 effect \(not allocated\):<\/strong> Next description/);
  assert.match(previewTooltip, /not independently verified for Forever/);
  assert.match(previewTooltip, /Requires Learned Talent at full rank \(2\/3\)/);
  const placeTooltip = companionModule.calculateTalentTooltipPosition;
  assert.deepEqual(JSON.parse(JSON.stringify(placeTooltip({ left: 50, right: 106, top: 50, bottom: 106, width: 56, height: 56 }, { width: 340, height: 180 }, { width: 1000, height: 800 }))), { left: 116, top: 50 });
  assert.deepEqual(JSON.parse(JSON.stringify(placeTooltip({ left: 4, right: 60, top: 2, bottom: 58, width: 56, height: 56 }, { width: 296, height: 180 }, { width: 320, height: 240 }))), { left: 8, top: 8 }, 'top-left placement stays within the viewport');
  assert.deepEqual(JSON.parse(JSON.stringify(placeTooltip({ left: 280, right: 336, top: 170, bottom: 226, width: 56, height: 56 }, { width: 296, height: 200 }, { width: 320, height: 240 }, { left: 4, top: 10 }))), { left: 12, top: 16 }, 'the tooltip flips and clamps inside the viewport near bottom-right edges');
});

test('talent tooltip opens on hover, focus and tap and closes with Escape, outside click, or its close control', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const fixtureClass = {
    id: 'fixture', name: 'Fixture', color: '#aabbcc',
    specializations: [{ id: 'path', name: 'Path', role: 'Damage' }],
    trees: [{ id: 'path', name: 'Path', talents: [{ id: 'fixture-talent', name: 'Fixture Talent', row: 1, column: 1, maxRank: 2, rankEffects: ['Effect at rank one.', 'Effect at rank two.'] }] }]
  };
  const handlers = {};
  const buttonAttributes = new Map();
  const tooltip = {
    hidden: true, style: {}, innerHTML: '',
    closest: selector => selector === '[data-companion-tree-layout]' ? layout : null,
    contains: target => target === closeButton,
    getBoundingClientRect: () => ({ width: 296, height: 160 })
  };
  const layout = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const closeButton = { closest: selector => selector === '[data-talent-tooltip-close]' ? closeButton : null };
  const icon = {
    dataset: { companionTalent: 'fixture-talent', talentTooltip: JSON.stringify({ name: 'Fixture Talent', rank: 1, maxRank: 2, level: 15, availablePoints: 6, currentEffect: 'Effect at rank one.', rankOneEffect: 'Effect at rank one.', nextEffect: 'Effect at rank two.', requiredPoints: 0, pointsSpent: 0, prerequisite: '', locked: false }) },
    attributes: buttonAttributes,
    setAttribute(name, value) { buttonAttributes.set(name, value); },
    getBoundingClientRect: () => ({ left: 20, right: 76, top: 20, bottom: 76, width: 56, height: 56 }),
    focus() { this.focused = true; },
    contains: () => false,
    closest: selector => selector === '[data-companion-talent]' ? icon : null
  };
  const outside = { closest: () => null };
  const documentHandlers = {};
  const document = { addEventListener: (type, handler) => { documentHandlers[type] = handler; }, removeEventListener: type => { delete documentHandlers[type]; } };
  const values = { level: { value: '15', matches: selector => selector === '[data-companion-level-input]', setAttribute() {} }, output: { value: '15', textContent: '15' }, badge: { textContent: 'Level 15' }, spec: { value: 'path' }, panel: { innerHTML: '', setAttribute() {}, querySelector: () => tooltip, querySelectorAll: () => [icon] }, status: { textContent: '' } };
  const previous = { disabled: false };
  const next = { disabled: false };
  const companion = {
    dataset: {}, ownerDocument: document, contains: target => target === icon || target === closeButton,
    querySelector(selector) {
      return ({ '[data-companion-level-input]': values.level, '[data-companion-level]': values.output, '[data-companion-level-badge]': values.badge, '[data-companion-level-step="-1"]': previous, '[data-companion-level-step="1"]': next, '[data-companion-spec]': values.spec, '[data-companion-panel]': values.panel, '[data-companion-status]': values.status })[selector];
    },
    querySelectorAll: () => [],
    addEventListener: (type, handler) => { handlers[type] = handler; }
  };
  const storage = { getItem: () => JSON.stringify({ level: 15, specializationId: 'path', tab: 'talents' }), setItem() {} };
  companionModule.initializeLevelingCompanion({ querySelector: () => companion }, { classId: 'fixture', currentLevel: 15, selectedSpecialization: 'path', guideData: { classRecord: fixtureClass, talentClass: fixtureClass }, storage });
  handlers.pointerover({ pointerType: 'mouse', target: icon });
  assert.equal(tooltip.hidden, false);
  assert.ok(tooltip.innerHTML.includes('Effect at rank one.'));
  handlers.pointerout({ target: icon, relatedTarget: null });
  assert.equal(tooltip.hidden, true);
  handlers.focusin({ target: icon });
  assert.equal(tooltip.hidden, false, 'keyboard focus opens the tooltip');
  let escapePrevented = false;
  handlers.keydown({ key: 'Escape', target: icon, preventDefault() { escapePrevented = true; } });
  assert.equal(escapePrevented, true);
  assert.equal(tooltip.hidden, true);
  assert.equal(icon.focused, true, 'Escape restores focus to the talent');
  handlers.pointerover({ pointerType: 'touch', target: icon });
  assert.equal(tooltip.hidden, true, 'touch does not depend on hover');
  handlers.click({ target: icon });
  assert.equal(tooltip.hidden, false, 'tap opens and pins the details');
  documentHandlers.click({ target: outside });
  assert.equal(tooltip.hidden, true, 'tapping elsewhere in the document dismisses the tooltip');
  handlers.click({ target: icon });
  handlers.click({ target: closeButton, preventDefault() {} });
  assert.equal(tooltip.hidden, true, 'the close control dismisses a pinned tooltip');
  handlers.click({ target: icon });
  handlers.click({ target: outside });
  assert.equal(tooltip.hidden, true, 'tapping outside dismisses the tooltip');
});

test('Warrior and Shaman talent tooltip data follows every supported build, specialization, and requested level', () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const engine = { builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild, availablePoints: wowModule.availableWowTalentPoints, validate: wowModule.validateWowTalentAllocation };
  const decodeAttribute = value => value.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  const readTooltip = (html, talentId) => {
    const escapedId = talentId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = html.match(new RegExp(`data-companion-talent="${escapedId}" data-talent-tooltip="([^"]+)"`));
    assert.ok(match, `${talentId} has a rendered tooltip payload`);
    return JSON.parse(decodeAttribute(match[1]));
  };

  for (const classId of ['warrior', 'shaman']) {
    const classRecord = wowPack.classes.find(record => record.id === classId);
    const talentClass = wowClientData.classes.find(record => record.id === classId);
    const guideData = { classRecord, talentClass, warriorLeveling: wowPack.warriorLeveling, warriorCombat: wowPack.warriorCombat, warriorEquipment: wowPack.warriorEquipment, shamanGuide: wowPack.shamanGuide, shamanLeveling: wowPack.shamanLeveling, shamanCombat: wowPack.shamanCombat, shamanEquipment: wowPack.shamanEquipment, raceCombinations: wowPack.raceCombinations, combatCatalog: wowClientData, dungeons: wowPack.dungeons };
    for (const specialization of classRecord.specializations) for (const level of [10, 25, 38, 60]) {
      const state = { classId, specializationId: specialization.id, level, faction: 'Alliance', tab: 'talents' };
      const panel = companion.getCompanionPanel(state, guideData, engine);
      assert.ok(panel.treeData.recommended?.valid, `${classId} ${specialization.id} has an automatic allocation at level ${level}`);
      const storedState = JSON.stringify({ level, specializationId: specialization.id, faction: 'Alliance', tab: 'talents' });
      const html = companion.renderLevelingCompanion({ classId, currentLevel: level, selectedSpecialization: specialization.id, guideData, progressionEngine: engine, storage: { getItem: key => key.endsWith(`:${classId}:${specialization.id}`) || key.endsWith(`:${classId}`) ? storedState : null } });
      const allocatedTalent = panel.treeData.tree.talents.find(talent => Number(panel.treeData.allocation[talent.id]) > 0);
      const unallocatedTalent = panel.treeData.allTrees.flatMap(tree => tree.talents).find(talent => !(Number(panel.treeData.allocation[talent.id]) > 0));
      assert.ok(allocatedTalent && unallocatedTalent, `${classId} ${specialization.id} has allocated and preview talents at level ${level}`);
      const allocatedRank = Number(panel.treeData.allocation[allocatedTalent.id]);
      const allocatedTooltip = readTooltip(html, allocatedTalent.id);
      assert.equal(allocatedTooltip.rank, allocatedRank);
      assert.equal(allocatedTooltip.currentEffect, allocatedTalent.rankEffects[allocatedRank - 1]);
      assert.equal(allocatedTooltip.nextEffect, allocatedRank < allocatedTalent.maxRank ? allocatedTalent.rankEffects[allocatedRank] : '');
      assert.equal(allocatedTooltip.level, level);
      const previewTooltip = readTooltip(html, unallocatedTalent.id);
      assert.equal(previewTooltip.rank, 0);
      assert.equal(previewTooltip.rankOneEffect, unallocatedTalent.rankEffects[0]);
      assert.equal(previewTooltip.level, level);
    }
  }
});

test('guided progression validates prerequisites and maximum talent ranks', () => {
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const warrior = wowClientData.classes.find(item => item.id === 'warrior');
  const arms = warrior.trees.find(tree => tree.id === 'arms');
  const child = arms.talents.find(talent => talent.prerequisite);
  const cappedTalent = arms.talents.find(talent => talent.maxRank === 1);
  const build = allocation => ({
    id: 'test-only-validator-fixture', classId: 'warrior', specializationId: 'arms',
    levelRange: { from: 10, through: 10 }, coverage: { highestDocumentedLevel: 10 },
    allocations: [allocation]
  });
  const unmetPrerequisite = wowModule.validateWowGuidedBuild(build({ level: 10, talentId: child.id, rankAdded: 1 }), wowClientData);
  assert.equal(unmetPrerequisite.valid, false);
  assert.match(unmetPrerequisite.issues.join(' '), new RegExp(child.prerequisite));
  const excessRank = wowModule.validateWowGuidedBuild(build({ level: 10, talentId: cappedTalent.id, rankAdded: cappedTalent.maxRank + 1 }), wowClientData);
  assert.equal(excessRank.valid, false);
  assert.match(excessRank.issues.join(' '), /invalid rank change/);
});

test('leveling companion accepts reusable class-specific data and renders accessible controls', () => {
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const paladin = wowPack.classes.find(item => item.id === 'paladin');
  const guideData = { classRecord: paladin, guides: { retribution: paladin.starterGuide }, zones: [], dungeons: [] };
  const html = companionModule.renderLevelingCompanion({ classId: 'paladin', currentLevel: 8, selectedSpecialization: 'retribution', guideData });
  assert.ok(html.includes('data-class-id="paladin"'));
  assert.ok(html.includes('Paladin · Retribution · Level 8'));
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('aria-selected="true"'));
  assert.ok(!html.includes('data-warrior-guide'));
  const gear = companionModule.getCompanionPanel({ classId: 'paladin', level: 8, specializationId: 'retribution', tab: 'gear' }, guideData);
  assert.ok(gear.sections[0].text.includes(paladin.starterGuide.gear));
});

test('Warrior, Shaman, Mage and Paladin share one hero and specialization-card structure', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const classSpecs = {
    warrior: ['arms', 'fury', 'protection'],
    shaman: ['elemental', 'enhancement', 'restoration'],
    mage: ['arcane', 'fire', 'frost'],
    paladin: ['holy', 'protection', 'retribution']
  };
  const pages = [];
  for (const [classId, specs] of Object.entries(classSpecs)) for (const level of [15, 35, 60]) for (const specializationId of specs) {
    const route = h.app.readRoute(`#game/world-of-warcraft/classes/${classId}`);
    const page = module.renderWowPage(route, wowPack, String, wowArtwork, { currentLevel: level, classId, specializationId }, {}, wowClientData, wowGuidedData);
    const hero = page.match(/<header class="wow-warrior-header" data-shared-class-hero>[\s\S]*?<\/header>/)?.[0] || '';
    const section = page.match(/<section class="wow-warrior-specializations"[^>]*>[\s\S]*?<\/section>/)?.[0] || '';
    assert.ok(hero && section, `${classId} renders shared hero and specialization sections at level ${level}`);
    assert.equal((hero.match(/data-class-guide-action=/g) || []).length, 2);
    assert.match(hero, /data-class-guide-action="specializations"[^>]*>Choose a Specialization/);
    assert.match(hero, /data-class-guide-action="guide"[^>]*>Open Class Guide/);
    assert.equal((section.match(/class="wow-spec-card wow-warrior-spec-card"/g) || []).length, 3);
    assert.equal((section.match(/data-class-specialization-tab/g) || []).length, 3);
    assert.match(section, new RegExp(`aria-selected="true"[^>]*data-class-specialization-tab data-specialization-id="${specializationId}"`));
    assert.match(section, /assets\/images\/wow-forever\/icons\//);
    assert.match(page, new RegExp(`value="${level}"[^>]*data-companion-level-input`));
    pages.push({ classId, hero, section });
  }
  for (const { hero, section } of pages) {
    assert.match(hero, /class="wow-warrior-brand-art" src="assets\/images\/wow-forever\/wow-forever-banner\.png"/);
    assert.match(hero, /class="wow-warrior-identity"/);
    assert.match(hero, /<dt>Roles<\/dt>[\s\S]*?<dt>Specializations<\/dt>/);
    assert.match(hero, /wow-class-description/);
    assert.match(section, /class="wow-warrior-spec-grid" role="tablist"/);
  }
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-spec-grid \{ display:grid; grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-spec-card\[aria-selected="true"\]/);
  assert.doesNotMatch(portalStyles, /\.wow-shaman-guide \.wow-warrior-spec-(?:grid|card|role)/);
  assert.match(portalStyles, /@media\(max-width:760px\)[\s\S]*?\.wow-class-guide \.wow-warrior-spec-grid \{ grid-template-columns:1fr; \}/);
});

test('shared class hero actions focus and scroll to the class-specific targets', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const handlers = {};
  const visits = [];
  const targets = new Map([
    ['[data-class-specializations]', { focus: options => visits.push(['specializations-focus', options]), scrollIntoView: options => visits.push(['specializations-scroll', options]) }],
    ['[data-class-guide-panel]', { focus: options => visits.push(['guide-focus', options]), scrollIntoView: options => visits.push(['guide-scroll', options]) }]
  ]);
  const guide = { querySelector: selector => targets.get(selector) || null };
  const eventRoot = { dataset: {}, addEventListener: (type, handler) => { handlers[type] = handler; } };
  module.initializeClassGuideActions(eventRoot);
  for (const action of ['specializations', 'guide']) {
    let prevented = false;
    handlers.click({ target: { closest: selector => selector === '[data-class-guide-action]' ? { dataset: { classGuideAction: action }, closest: selector => selector === '.wow-class-guide' ? guide : null } : null }, preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
  }
  assert.deepEqual(visits.map(([name]) => name), ['specializations-focus', 'specializations-scroll', 'guide-focus', 'guide-scroll']);
});

test('Warrior guide keeps its header and opens the in-page specialization tabs directly', () => {
  const html = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/warrior'));
  const header = html.match(/<header class="wow-warrior-header"[^>]*>[\s\S]*?<\/header>/)?.[0];
  assert.ok(header);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(header, /<h1 id="page-title" tabindex="-1">Warrior<\/h1>/);
  assert.ok(header.includes('Class Guide · Level 1–60'));
  assert.ok(header.includes('class="wow-warrior-divider"'));
  assert.ok(header.includes('class="wow-warrior-fact-chip">Damage</span>'));
  assert.ok(header.includes('class="wow-warrior-fact-chip">Tank</span>'));
  for (const specialization of ['Arms', 'Fury', 'Protection']) assert.ok(header.includes(`class="wow-warrior-fact-chip">${specialization}</span>`));
  assert.match(header, /src="assets\/images\/wow-forever\/icons\/class_warrior\.jpg"/);
  assert.ok(html.includes('href="#game/world-of-warcraft"'));
  assert.doesNotMatch(html, /class="wow-banner"|class="wow-nav"|class="wow-scene"|wow-class-hero-illustrated/);
  assert.doesNotMatch(header, /src="assets\/images\/wow-forever\/warrior\.svg"/);
  assert.match(header, /src="assets\/images\/wow-forever\/wow-forever-banner\.png"/);
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-header::after \{ z-index:2; background:linear-gradient\(90deg,#071320f7/);
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-header::before \{ z-index:1; background:radial-gradient/);
  assert.match(portalStyles, /prefers-reduced-motion:reduce\) \{ \.wow-class-guide \.wow-warrior-header \.wow-warrior-actions :is\(button,a\) \{ transition:none; \}/);
  assert.doesNotMatch(html, /class="wow-warrior-nav"/);
  assert.equal((html.match(/<button[^>]+data-warrior-spec-tab=/g) || []).length, 3);
  assert.match(html, /<button[^>]+role="tab"[^>]+aria-selected="true"[^>]+data-warrior-spec-tab="arms"/);
  assert.ok(html.indexOf(header) < html.indexOf('class="wow-warrior-spec-grid"'));
  assert.ok(html.indexOf('class="wow-warrior-spec-grid"') < html.indexOf('class="wow-leveling-companion"'));
  assert.match(html, /<details class="wow-warrior-leveling-details" id="warrior-leveling" tabindex="-1">/);
  assert.equal((html.match(/data-warrior-spec-tab=/g) || []).length, 3);
  assert.doesNotMatch(html, /Related Guides &amp; Tier Lists|Related Class Guides|id="warrior-changelog-title"/);
  assert.ok(html.includes('detailed levels 31–60 and level-60 coverage are coming later'));
  assert.doesNotMatch(html, /id="warrior-dungeons"|id="warrior-level-60"/);
});

test('Warrior specialization cards activate the guide and stay synchronized with the companion', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const handlers = {};
  const tabs = ['arms', 'fury', 'protection'].map((id, index) => ({
    dataset: { warriorSpecTab: id }, tabIndex: index ? -1 : 0, attributes: new Map(), focused: false,
    setAttribute(name, value) { this.attributes.set(name, value); },
    focus() { this.focused = true; }
  }));
  const navigation = { querySelectorAll: () => [] };
  const hub = { attributes: new Map(), setAttribute(name, value) { this.attributes.set(name, value); } };
  const companionSpec = {
    value: 'arms',
    ownerDocument: { defaultView: { Event: class { constructor(type, options) { this.type = type; Object.assign(this, options); } } } },
    dispatchEvent(event) { this.dispatched = event; return true; }
  };
  const guide = {
    dataset: {},
    contains: element => tabs.includes(element),
    querySelector: selector => selector === '.wow-warrior-nav' ? navigation : selector === '#warrior-specialization-guide' ? hub : selector === '[data-companion-spec]' ? companionSpec : null,
    querySelectorAll: selector => selector === '[data-warrior-spec-tab]' ? tabs : [],
    addEventListener: (type, handler) => { handlers[type] = handler; }
  };
  const targetFor = (element, selector) => ({ closest: candidate => candidate === selector ? element : null });
  module.initializeWarriorGuide({ querySelector: () => guide });
  let prevented = false;
  handlers.click({ target: targetFor(tabs[1], '[data-warrior-spec-tab]'), preventDefault() { prevented = true; } });
  assert.equal(prevented, true, 'specialization card selects the guide in place');
  assert.equal(tabs[1].attributes.get('aria-selected'), 'true');
  assert.equal(tabs[1].tabIndex, 0);
  assert.equal(companionSpec.value, 'fury');
  assert.equal(companionSpec.dispatched.type, 'change');
  assert.equal(hub.attributes.get('aria-labelledby'), 'warrior-spec-tab-fury');
  prevented = false;
  handlers.keydown({ target: targetFor(tabs[1], '[data-warrior-spec-tab]'), key: 'ArrowRight', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(tabs[2].focused, true);
  assert.equal(tabs[2].attributes.get('aria-selected'), 'true');
  assert.equal(companionSpec.value, 'protection');
});

test('Warrior handbook preserves existing guide content and integrations', async () => {
  const warrior = wowPack.classes.find(item => item.id === 'warrior');
  const guide = warrior.starterGuide;
  const html = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes/warrior'));
  const specializationPosition = html.indexOf('class="wow-warrior-spec-grid"');
  const companionPosition = html.indexOf('class="wow-leveling-companion"');
  const handbookPosition = html.indexOf('class="wow-warrior-leveling-details"');
  assert.ok(specializationPosition < companionPosition && companionPosition < handbookPosition);
  assert.match(html, /id="warrior-specialization-guide" data-class-guide-panel role="tabpanel"[^>]*aria-labelledby="warrior-spec-tab-arms"/);
  assert.match(html, /<button[^>]*id="warrior-spec-tab-arms"[^>]*aria-selected="true"/);
  assert.ok(html.includes('Warrior Guide'));
  assert.ok(html.includes('Arms · Overview'));
  assert.match(html, /id="warrior-companion-level" type="range" min="1" max="60"/);
  assert.match(html, /<select id="warrior-companion-spec" data-companion-spec hidden aria-hidden="true" tabindex="-1">/);
  for (const tab of ['overview', 'talents', 'gear']) assert.ok(html.includes(`data-companion-tab="${tab}"`));
  for (const heading of ['Starting your journey as Warrior', 'Leveling roadmap', 'Strengths', 'Limitations', 'Specializations', 'Race and faction options', 'Open Forever trainer spellbook']) assert.ok(html.includes(heading), heading);
  for (const text of [...warrior.strengths, ...warrior.limitations, ...warrior.groupUtility, ...guide.combat, guide.reason, guide.resource, guide.gear, guide.classMilestones, guide.zoneAdvice]) assert.ok(html.includes(text), text);
  for (const band of guide.levelingBands) for (const text of [band.range,band.combat,band.survival,band.milestones]) assert.ok(html.includes(text), text);
  for (const spec of warrior.specializations) assert.ok(html.includes(`data-warrior-spec-tab="${spec.id}"`));
  assert.match(html, /href="#game\/world-of-warcraft\/talent-planner" data-wow-build-class="warrior" data-wow-build-spec="fury"/);
  assert.ok(html.includes('href="#game/world-of-warcraft/leveling"'));
  assert.ok(html.includes(guide.professionRecommendation.advice));
  assert.ok(wowPack.sources.some(source => source.id === guide.professionRecommendation.sourceId), 'profession recommendation retains source metadata');
  assert.ok(!html.includes(wowPack.sources.find(source => source.id === guide.professionRecommendation.sourceId).url), 'profession card omits repeated source URL');
  const icon = await readFile(resolve(root, 'dist/assets/images/wow-forever/icons/class_warrior.jpg'));
  assert.ok(icon.length > 0);
  for (const item of wowPack.classes.filter(item => item.id !== 'warrior')) {
    const other = h.app.renderPage(h.app.readRoute(`#game/world-of-warcraft/classes/${item.id}`));
    assert.doesNotMatch(other, /data-warrior-guide|warrior-overview/);
    if (!['shaman', 'mage', 'paladin', 'hunter', 'rogue'].includes(item.id)) assert.doesNotMatch(other, /wow-warrior-header/);
    assert.ok(other.includes(item.id === 'shaman' ? 'wow-shaman-page' : item.id === 'mage' ? 'wow-mage-page' : item.id === 'paladin' ? 'wow-paladin-page' : item.id === 'hunter' ? 'wow-hunter-page' : item.id === 'rogue' ? 'wow-rogue-page' : 'class="wow-banner"'));
  }
});

test('Warrior section controls focus and scroll local targets without changing the route', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const sections = new Map();
  const buttons = ['overview', 'leveling', 'talents', 'combat', 'gear', 'professions'].map(name => ({ dataset: { warriorSection: `warrior-${name}` }, attributes: new Map(), setAttribute(name,value) { this.attributes.set(name,value); }, removeAttribute(name) { this.attributes.delete(name); } }));
  const listeners = [];
  const navigation = { querySelectorAll: () => buttons };
  const guide = { dataset: {}, contains: control => buttons.includes(control), querySelector: selector => selector === '.wow-warrior-nav' ? navigation : sections.get(selector.slice(1)), addEventListener: (type, listener) => listeners.push(listener) };
  const originalHash = h.context.location.hash;
  const originalMotion = h.context.matchMedia;
  const calls = [];
  for (const button of buttons) sections.set(button.dataset.warriorSection, { focus: options => calls.push(['focus', button.dataset.warriorSection, options.preventScroll]), scrollIntoView: options => calls.push(['scroll', button.dataset.warriorSection, options.behavior, options.block]) });
  try {
    module.initializeWarriorGuide({ querySelector: () => guide });
    module.initializeWarriorGuide({ querySelector: () => guide });
    assert.equal(listeners.length, 3, 'initializing the same DOM twice does not duplicate click, change, or keyboard listeners');
    h.context.matchMedia = () => ({ matches: true });
    let prevented = 0;
    listeners[0]({ target: { closest: () => buttons[1] }, preventDefault: () => { prevented += 1; } });
    assert.equal(prevented, 1);
    assert.deepEqual(calls[0], ['focus', 'warrior-leveling', true]);
    assert.deepEqual(calls[1], ['scroll', 'warrior-leveling', 'instant', 'start']);
    assert.equal(buttons[1].attributes.get('aria-current'), 'location');
    assert.ok(buttons.filter(button => button.attributes.has('aria-current')).length === 1);
    h.context.matchMedia = () => ({ matches: false });
    listeners[0]({ target: { closest: () => buttons[3] }, preventDefault() {} });
    assert.deepEqual(calls[3], ['scroll', 'warrior-combat', 'smooth', 'start']);
    assert.equal(h.context.location.hash, originalHash);
  } finally {
    h.context.matchMedia = originalMotion;
  }
});

test('Warrior class icon remains local when optional artwork metadata is unavailable', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const route = h.app.readRoute('#game/world-of-warcraft/classes/warrior');
  const html = module.renderWowPage(route, wowPack, String, null, {}, {}, null);
  assert.match(html, /wow-warrior-icon" aria-hidden="true"><img src="assets\/images\/wow-forever\/icons\/class_warrior\.jpg"/);
  assert.doesNotMatch(html, /wow-class-art-fallback/);
});

test('Mage class route uses the shared guide shell, authentic icons, and all nine tabs', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const mage = wowPack.classes.find(item => item.id === 'mage');
  const route = h.app.readRoute('#game/world-of-warcraft/classes/mage');
  assert.equal(route.view, 'wow-class');
  assert.equal(route.classRecord.id, 'mage');
  for (const [level, specializationId] of [[1, 'arcane'], [10, 'fire'], [35, 'frost'], [59, 'arcane'], [60, 'fire']]) {
    const html = module.renderWowPage(route, wowPack, String, wowArtwork, { currentLevel: level, classId: 'mage', specializationId }, {}, wowClientData, wowGuidedData);
    assert.match(html, /class="wow-class-guide wow-mage-guide" data-mage-guide/);
    assert.match(html, /src="assets\/images\/wow-forever\/icons\/class_mage\.jpg"/);
    assert.match(html, new RegExp(`value="${level}"[^>]*data-companion-level-input`));
    assert.match(html, new RegExp(`data-mage-spec-tab="${specializationId}"`));
    assert.equal((html.match(/data-mage-spec-tab=/g) || []).length, 3);
    assert.equal((html.match(/data-companion-tab=/g) || []).length, 9);
    assert.match(html, /class="wow-warrior-spec-grid"/);
    assert.match(html, /class="wow-spec-card wow-warrior-spec-card"/);
    assert.match(html, /Arcane spell damage/);
    assert.match(html, /Fire-based damage/);
    assert.match(html, /Frost damage and control/);
    assert.doesNotMatch(html, /Totem|Rage|Warrior Quick Start|Shaman Guide/);
    const persisted = new Map();
    const state = { classId: 'mage', level, specializationId, tab: 'professions' };
    assert.equal(companionModule.saveCompanionState(state, { setItem: (key, value) => persisted.set(key, value) }), true);
    const restored = companionModule.loadCompanionState('mage', {}, mage.specializations, { getItem: key => persisted.get(key) || null });
    for (const [key, value] of Object.entries({ ...state, faction: 'Alliance', selectedTalentId: '' })) assert.equal(restored[key], value);
  }
  assert.match(portalStyles, /\.wow-class-guide \.wow-warrior-spec-grid \{ grid-template-columns:1fr;/);
  assert.match(portalStyles, /\.wow-companion-tabs/);
});

test('Paladin class foundation uses shared hero, specializations, level controls and all nine tabs', async () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const companionModule = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const paladin = wowPack.classes.find(item => item.id === 'paladin');
  const paladinTalentClass = wowClientData.classes.find(item => item.id === 'paladin');
  const route = h.app.readRoute('#game/world-of-warcraft/classes/paladin');
  assert.equal(route.view, 'wow-class');
  assert.equal(route.classRecord.id, 'paladin');
  const expectedDescriptions = {
    holy: 'Single-target healing, group support and spell-focused damage.',
    protection: 'Threat, mana and survival options.',
    retribution: 'Weapon attacks blended with Holy damage.'
  };
  for (const [level, specializationId] of [[1, 'holy'], [10, 'protection'], [35, 'retribution'], [59, 'holy'], [60, 'protection']]) {
    const html = module.renderWowPage(route, wowPack, String, wowArtwork, { currentLevel: level, classId: 'paladin', specializationId }, {}, wowClientData, wowGuidedData);
    assert.match(html, /class="wow-class-guide wow-paladin-guide" data-paladin-guide/);
    assert.match(html, /class="wow-warrior-header" data-shared-class-hero/);
    assert.match(html, /src="assets\/images\/wow-forever\/icons\/class_paladin\.jpg"/);
    assert.match(html, new RegExp(`value="${level}"[^>]*data-companion-level-input`));
    assert.match(html, new RegExp(`data-paladin-spec-tab="${specializationId}"`));
    assert.equal((html.match(/data-paladin-spec-tab=/g) || []).length, 3);
    assert.equal((html.match(/data-companion-tab=/g) || []).length, 9);
    assert.equal((html.match(/class="wow-spec-card wow-warrior-spec-card"/g) || []).length, 3);
    assert.match(html, /class="wow-warrior-spec-grid" role="tablist"/);
    for (const spec of paladin.specializations) {
      const icon = paladinTalentClass.trees.find(tree => tree.id === spec.id).icon;
      assert.ok(html.includes(`src="${icon}"`), `${spec.name} uses its verified talent-tree icon`);
      assert.ok((await readFile(resolve(root, 'dist', icon))).length > 0, `${spec.name} icon exists locally`);
    }
    for (const [id, description] of Object.entries(expectedDescriptions)) {
      assert.match(html, new RegExp(`data-paladin-spec-tab="${id}"[\\s\\S]*?${description.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}`));
    }
    assert.doesNotMatch(html, /Warrior Quick Start|Shaman Guide|Arcane spell damage|Mage guide foundation/);
    assert.doesNotMatch(html, /assets\/images\/wow-forever\/(?:paladin|class-card-paladin)\.svg/, 'the Paladin page uses the authentic icon and shared hero, not generated character artwork');

    const persisted = new Map();
    const state = { classId: 'paladin', level, specializationId, tab: 'professions' };
    assert.equal(companionModule.saveCompanionState(state, { setItem: (key, value) => persisted.set(key, value) }), true);
    const restored = companionModule.loadCompanionState('paladin', {}, paladin.specializations, { getItem: key => persisted.get(key) || null });
    for (const [key, value] of Object.entries({ ...state, faction: 'Alliance', selectedTalentId: '' })) assert.equal(restored[key], value);
  }
  const mappedAbilityNames = ['Flash of Light', 'Judgement', 'Hammer of Justice', 'Hammer of Wrath', 'Holy Wrath'];
  for (const abilityName of mappedAbilityNames) {
    const token = wowPack.paladinCombat.abilityIcons[abilityName];
    const iconPath = wowArtwork.gameIconCatalog[token];
    assert.ok(iconPath, `${abilityName} has a catalogued local icon`);
    assert.ok((await readFile(resolve(root, 'dist', iconPath))).length > 0, `${abilityName} icon exists locally`);
    const specializationId = abilityName === 'Flash of Light' ? 'holy' : 'retribution';
    const saved = new Map();
    companionModule.saveCompanionState({ classId: 'paladin', level: 60, specializationId, tab: 'combat' }, { setItem: (key, value) => saved.set(key, value) });
    const html = companionModule.renderLevelingCompanion({ classId: 'paladin', currentLevel: 60, selectedSpecialization: specializationId,
      guideData: { classRecord: paladin, paladinCombat: wowPack.paladinCombat, combatCatalog: wowClientData, talentClass: paladinTalentClass },
      storage: { getItem: key => saved.get(key) || null } });
    assert.ok(html.includes(`src="${iconPath}"`), `${abilityName} renders its authentic local icon`);
  }
  const overview = companionModule.getCompanionPanel({ classId: 'paladin', level: 35, specializationId: 'holy', tab: 'overview' }, {
    classRecord: paladin, raceCombinations: wowPack.raceCombinations
  });
  assert.ok(overview.sections.some(section => section.title === 'Playable races by faction' && section.items.includes('Horde: Undead')));
  const talentPanel = companionModule.getCompanionPanel({ classId: 'paladin', level: 35, specializationId: 'holy', tab: 'talents' }, {
    classRecord: paladin, talentClass: wowClientData.classes.find(item => item.id === 'paladin')
  });
  assert.equal(talentPanel.treeData.availablePoints, 26);
  assert.match(talentPanel.notices.join(' '), /No automatic leveling build/);
  assert.equal(talentPanel.treeData.validation.total, 0, 'unverified routes are never fabricated to fill the level budget');
});

test('Paladin combat filters trainer and talent abilities by level and specialization', async () => {
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const wowModule = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const classRecord = wowPack.classes.find(record => record.id === 'paladin');
  const talentClass = wowClientData.classes.find(record => record.id === 'paladin');
  const guideData = { classRecord, paladinCombat: wowPack.paladinCombat, talentClass, combatCatalog: wowClientData };
  const engine = { builds: wowGuidedData.builds, catalog: wowClientData, resolve: wowModule.resolveWowGuidedBuild };
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const getGuide = (specializationId, level) => companion.getCompanionPanel({ classId: 'paladin', specializationId, level, faction: 'Alliance', tab: 'combat' }, guideData, engine).paladinCombatGuide;
  const guidesAtTen = {};
  for (const specializationId of ['holy', 'protection', 'retribution']) {
    const guide = guidesAtTen[specializationId] = getGuide(specializationId, 10);
    assert.ok(guide.upcoming.length, `${specializationId} has sourced future abilities`);
    for (const step of guide.sections.flatMap(section => section.steps)) assert.equal(step.abilityData.availability, 'available');
    for (const ability of guide.upcoming) {
      assert.ok(['upcoming', 'not-in-build'].includes(ability.availability));
      if (ability.availability === 'upcoming') assert.ok(ability.unlockLevel > 10, `${ability.name} is not shown before its verified unlock`);
      assert.ok(ability.description, `${ability.name} has an explanation from spellbook or talent records`);
      if (ability.unlockType === 'trainer') assert.ok(ability.unlockLevel > 10, `${ability.name} uses its trainer level`);
    }
    const saved = new Map();
    companion.saveCompanionState({ classId: 'paladin', level: 10, specializationId, tab: 'combat' }, { setItem: (key, value) => saved.set(key, value) });
    const html = companion.renderLevelingCompanion({ classId: 'paladin', currentLevel: 10, selectedSpecialization: specializationId, guideData, progressionEngine: engine, escapeHtml: escape, storage: { getItem: key => saved.get(key) || null } });
    assert.match(html, /<summary>Upcoming abilities<\/summary>/);
    assert.match(html, /<img src="assets\/images\/wow-forever\/icons\//, `${specializationId} upcoming abilities render local spell icons`);
    assert.match(html, /<small>/, `${specializationId} upcoming abilities render a short explanation`);
  }
  assert.notDeepEqual(guidesAtTen.holy.upcoming.map(item => item.name), guidesAtTen.protection.upcoming.map(item => item.name), 'switching specialization selects its own upcoming abilities');
  for (const specializationId of ['holy', 'protection', 'retribution']) {
    const guideAtSixty = getGuide(specializationId, 60);
    for (const ability of guideAtSixty.upcoming) {
      if (ability.availability === 'upcoming') assert.ok(ability.unlockLevel > 60, `${ability.name} remains upcoming only beyond current level`);
    }
    assert.ok(guideAtSixty.sections.flatMap(section => section.steps).every(step => step.abilityData.availability === 'available'));
  }
});

test('Paladin specialization cards support keyboard activation and synchronize the shared selector', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const paladin = wowPack.classes.find(item => item.id === 'paladin');
  const html = module.renderWowPage(h.app.readRoute('#game/world-of-warcraft/classes/paladin'), wowPack, String, wowArtwork, { currentLevel: 35, classId: 'paladin', specializationId: 'holy' }, {}, wowClientData, wowGuidedData);
  assert.match(html, /value="35"[^>]*data-companion-level-input/);
  assert.match(html, /id="paladin-spec-tab-holy"[^>]+aria-selected="true"[^>]+data-paladin-spec-tab="holy"/);
  assert.match(html, /data-companion-level-step="-1"/);
  assert.match(html, /data-companion-level-step="1"/);
  assert.match(html, /aria-label="Paladin companion guide"/);

  const records = paladin.specializations.map(spec => ({
    dataset: { paladinSpecTab: spec.id }, attributes: new Map(), tabIndex: -1,
    setAttribute(name, value) { this.attributes.set(name, value); },
    getAttribute(name) { return this.attributes.get(name); },
    focus() { this.focused = true; }
  }));
  const specSelect = { value: 'holy', dispatchEvent(event) { this.lastEvent = event; }, ownerDocument: { defaultView: { Event: class { constructor(type, options) { this.type = type; this.options = options; } } } } };
  const hub = { setAttribute(name, value) { this[name] = value; } };
  const listeners = {};
  const guide = {
    dataset: {},
    querySelector: selector => selector === '[data-companion-spec]' ? specSelect : selector === '#paladin-specialization-guide' ? hub : null,
    querySelectorAll: selector => selector === '[data-paladin-spec-tab]' ? records : [],
    addEventListener: (type, handler) => { listeners[type] = handler; },
    contains: () => true
  };
  module.initializePaladinGuide({ querySelector: selector => selector === '[data-paladin-guide]' ? guide : null });
  assert.equal(records[0].getAttribute('aria-selected'), 'true');
  const event = { key: 'ArrowRight', target: { closest: () => records[0] }, preventDefault() { this.prevented = true; } };
  listeners.keydown(event);
  assert.equal(event.prevented, true);
  assert.equal(records[1].focused, true);
  assert.equal(records[1].getAttribute('aria-selected'), 'true');
  assert.equal(specSelect.value, 'protection');
  assert.equal(specSelect.lastEvent.type, 'change');
});

test('Hunter class foundation reuses the shared route, cards, level controls, tabs and saved companion state', async () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const companion = h.modules.get(resolve(root, 'dist/js/wow-leveling-companion.js')).namespace;
  const hunter = wowPack.classes.find(record => record.id === 'hunter');
  const talentClass = wowClientData.classes.find(record => record.id === 'hunter');
  const route = h.app.readRoute('#game/world-of-warcraft/classes/hunter');
  assert.equal(route.view, 'wow-class');
  assert.equal(route.classRecord.id, 'hunter');
  const directory = h.app.renderPage(h.app.readRoute('#game/world-of-warcraft/classes'));
  assert.match(directory, /href="#game\/world-of-warcraft\/classes\/hunter"[^>]*>[\s\S]*?Hunter/);
  assert.ok(talentClass.icon && await readFile(resolve(root, 'dist', talentClass.icon)));

  const expectedDescriptions = {
    'beast-mastery': 'Pet-focused damage',
    marksmanship: 'Ranged weapon damage',
    survival: 'Traps, utility and combat versatility'
  };
  const tabs = ['overview', 'stats', 'talents', 'combat', 'gear', 'leveling', 'dungeons', 'professions', 'gold-farming'];
  const guideData = { classRecord: hunter, guide: hunter.starterGuide, talentClass, sources: wowPack.sources, hunterCombat: wowPack.hunterCombat, hunterLeveling: wowPack.hunterLeveling, hunterDungeonGuide: wowPack.hunterDungeonGuide, hunterProfessions: wowPack.hunterProfessions, warriorLeveling: wowPack.warriorLeveling, dungeonIndex: wowPack.warriorLeveling.dungeons, dungeonPreparation: dungeonPrepData, dungeons: [...wowPack.dungeons, ...dungeonPrepData.dungeons], hunterEquipment: wowPack.hunterEquipment, combatCatalog: wowClientData };
  for (const [level, specializationId] of [[1, 'beast-mastery'], [15, 'marksmanship'], [35, 'survival'], [60, 'beast-mastery']]) {
    const html = module.renderWowPage(route, wowPack, String, wowArtwork,
      { currentLevel: level, classId: 'hunter', specializationId }, {}, wowClientData, wowGuidedData);
    assert.match(html, /class="wow-class-guide wow-hunter-guide" data-hunter-guide/);
    assert.match(html, /class="wow-warrior-header" data-shared-class-hero/);
    assert.ok(html.includes(`src="${talentClass.icon}"`), 'the shared header uses the authentic local Hunter class icon');
    assert.match(html, new RegExp(`value="${level}"[^>]*data-companion-level-input`));
    assert.match(html, new RegExp(`data-hunter-spec-tab="${specializationId}"`));
    assert.equal((html.match(/data-hunter-spec-tab=/g) || []).length, 3);
    assert.equal((html.match(/data-companion-tab=/g) || []).length, 9);
    for (const [id, description] of Object.entries(expectedDescriptions)) {
      assert.match(html, new RegExp(`data-hunter-spec-tab="${id}"[\\s\\S]*?${description}`));
      const icon = talentClass.trees.find(tree => tree.id === id).icon;
      assert.ok(html.includes(`src="${icon}"`), `${id} uses its verified local talent-tree icon`);
      assert.ok(await readFile(resolve(root, 'dist', icon)));
    }
    assert.match(html, /data-companion-level-step="-1"/);
    assert.match(html, /data-companion-level-step="1"/);
    assert.doesNotMatch(html, /Warrior Quick Start|Shaman Guide|Arcane spell damage/);
  }

  for (const level of [1, 15, 35, 60]) for (const specialization of hunter.specializations) for (const tab of tabs) {
    const storage = { getItem: key => key === 'bm-wow-leveling-companion-v1:hunter'
      ? JSON.stringify({ level, faction: 'Alliance', specializationId: specialization.id, tab }) : null };
    const html = companion.renderLevelingCompanion({
      classId: 'hunter', currentLevel: level, selectedSpecialization: specialization.id, guideData, storage
    });
    assert.match(html, new RegExp(`<button[^>]*aria-selected="true"[^>]*data-companion-tab="${tab}"`), `${specialization.id} level ${level} restores the ${tab} tab`);
    assert.match(html, new RegExp(`data-companion-level-input[^>]*value="${level}"|value="${level}"[^>]*data-companion-level-input`));
    if (tab === 'combat') assert.match(html, /data-hunter-combat/);
    else if (tab === 'gear') assert.match(html, /data-warrior-gear-guide/);
    else if (tab === 'leveling') assert.match(html, /data-leveling-class="hunter"/);
    else if (tab === 'dungeons') assert.match(html, /data-warrior-dungeons/);
    else if (tab === 'professions') assert.match(html, /data-warrior-professions/);
    else if (tab === 'stats') assert.match(html, /Hunter attributes[\s\S]*Ranged weapon damage and DPS/);
    else if (!['overview', 'talents', 'gold-farming'].includes(tab)) assert.match(html, /guide data is coming soon/);
  }

  const saved = new Map();
  const savedState = { classId: 'hunter', level: 35, specializationId: 'survival', tab: 'combat' };
  assert.equal(companion.saveCompanionState(savedState, { setItem: (key, value) => saved.set(key, value) }), true);
  assert.equal(JSON.stringify(companion.loadCompanionState('hunter', {}, hunter.specializations, { getItem: key => saved.get(key) || null })), JSON.stringify({
    ...savedState, selectedTalentId: '', faction: 'Alliance'
  }));
  assert.equal(companion.updateCompanionState('hunter', savedState, { specializationId: 'marksmanship' }, hunter.specializations).level, 35,
    'specialization changes retain the selected level');
});

test('Hunter shared specialization cards support keyboard activation and synchronize the hidden selector', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const hunter = wowPack.classes.find(record => record.id === 'hunter');
  const records = hunter.specializations.map(spec => ({
    attributes: new Map([['data-hunter-spec-tab', spec.id]]), tabIndex: -1,
    getAttribute(name) { return this.attributes.get(name); },
    setAttribute(name, value) { this.attributes.set(name, value); }, focus() { this.focused = true; }
  }));
  const select = { value: 'beast-mastery', dispatchEvent(event) { this.lastEvent = event; }, ownerDocument: { defaultView: { Event: class { constructor(type) { this.type = type; } } } } };
  const hub = { setAttribute(name, value) { this[name] = value; } };
  const listeners = {};
  const guide = {
    dataset: {},
    querySelector: selector => selector === '[data-companion-spec]' ? select : selector === '#hunter-specialization-guide' ? hub : null,
    querySelectorAll: selector => selector === '[data-hunter-spec-tab]' ? records : [],
    addEventListener(type, handler) { listeners[type] = handler; },
    contains: () => true
  };
  module.initializeHunterGuide({ querySelector: selector => selector === '[data-hunter-guide]' ? guide : null });
  assert.equal(records[0].getAttribute('aria-selected'), 'true');
  const event = { key: 'ArrowRight', target: { closest: () => records[0] }, preventDefault() { this.prevented = true; } };
  listeners.keydown(event);
  assert.equal(event.prevented, true);
  assert.equal(records[1].focused, true);
  assert.equal(records[1].getAttribute('aria-selected'), 'true');
  assert.equal(select.value, 'marksmanship');
  assert.equal(select.lastEvent.type, 'change');
  assert.equal(hub['aria-labelledby'], 'hunter-spec-tab-marksmanship');
});

test('Mage specialization cards keep the selected level and support accessible keyboard selection', () => {
  const module = h.modules.get(resolve(root, 'dist/js/wow-forever.js')).namespace;
  const mage = wowPack.classes.find(item => item.id === 'mage');
  const html = module.renderWowPage(h.app.readRoute('#game/world-of-warcraft/classes/mage'), wowPack, String, wowArtwork, { currentLevel: 35, classId: 'mage', specializationId: 'arcane' }, {}, wowClientData, wowGuidedData);
  assert.match(html, /value="35"[^>]*data-companion-level-input/);
  assert.match(html, /id="mage-spec-tab-arcane"[^>]+aria-selected="true"[^>]+data-mage-spec-tab="arcane"/);
  assert.match(html, /data-companion-level-step="-1"/);
  assert.match(html, /data-companion-level-step="1"/);
  assert.match(html, /aria-label="Mage companion guide"/);
  const records = mage.specializations.map(spec => ({ dataset: { mageSpecTab: spec.id }, attributes: new Map(), setAttribute(name, value) { this.attributes.set(name, value); }, tabIndex: -1, focus() { this.focused = true; } }));
  const specSelect = { value: 'arcane', dispatchEvent() {}, ownerDocument: { defaultView: { Event: class { constructor(type) { this.type = type; } } } } };
  const hub = { setAttribute(name, value) { this[name] = value; } };
  const listeners = {};
  const guide = {
    dataset: {},
    querySelector: selector => selector === '[data-companion-spec]' ? specSelect : selector === '#mage-specialization-guide' ? hub : null,
    querySelectorAll: selector => selector === '[data-mage-spec-tab]' ? records : [],
    addEventListener: (type, handler) => { listeners[type] = handler; },
    contains: () => true
  };
  module.initializeMageGuide({ querySelector: selector => selector === '[data-mage-guide]' ? guide : null });
  listeners.click({ target: { closest: selector => selector === '[data-mage-spec-tab]' ? records[2] : null } });
  assert.equal(specSelect.value, 'frost');
  assert.equal(hub['aria-labelledby'], 'mage-spec-tab-frost');
  assert.equal(records[2].attributes.get('aria-selected'), 'true');
  assert.equal(records[0].attributes.get('aria-selected'), 'false');
  let prevented = false;
  listeners.keydown({ target: { closest: selector => selector === '[data-mage-spec-tab]' ? records[2] : null }, key: 'Home', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(specSelect.value, 'arcane');
  assert.equal(records[0].focused, true);
});
