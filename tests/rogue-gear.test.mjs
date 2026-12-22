import test from 'node:test';
import assert from 'node:assert/strict';
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import clientData from '../dist/data/games/world-of-warcraft-forever-client-data.json' with { type: 'json' };
import guidedData from '../dist/data/games/world-of-warcraft-forever-guided-builds.json' with { type: 'json' };
import { getCompanionPanel, renderLevelingCompanion } from '../dist/js/wow-leveling-companion.js';
import { availableWowTalentPoints, buildRogueGuideData, resolveWowGuidedBuild, validateWowTalentAllocation } from '../dist/js/wow-forever.js';

const rogue = wowData.classes.find(record => record.id === 'rogue');
const guideData = buildRogueGuideData({ classRecord: rogue, wowData, clientData });
const progressionEngine = {
  builds: guidedData.builds,
  catalog: clientData,
  resolve: resolveWowGuidedBuild,
  availablePoints: availableWowTalentPoints,
  validate: validateWowTalentAllocation
};
const specs = ['assassination', 'combat', 'subtlety'];
const sourceIds = new Set(wowData.sources.map(source => source.id));

function renderGear(level, specializationId, faction = 'Alliance') {
  const saved = { level, specializationId, tab: 'gear', faction };
  return renderLevelingCompanion({
    classId: 'rogue', currentLevel: level, selectedSpecialization: specializationId,
    guideData, progressionEngine, storage: { getItem: () => JSON.stringify(saved) }
  });
}

test('App Rogue data builder sends sourced equipment to the shared guide cards at all requested levels', () => {
  assert.equal(guideData.rogueEquipment, wowData.rogueEquipment);
  for (const id of wowData.rogueEquipment.sources) assert.ok(sourceIds.has(id), `source ${id} is registered`);

  for (const specializationId of specs) {
    for (const level of [15, 35, 60]) {
      const panel = getCompanionPanel({ classId: 'rogue', specializationId, level, tab: 'gear' }, guideData, progressionEngine);
      assert.equal(panel.gearGuide.classLabel, 'Rogue');
      assert.equal(panel.gearGuide.specializationId, specializationId);
      assert.equal(panel.gearGuide.levelAdvice, wowData.rogueEquipment.levelGuidance[level < 21 ? '1-20' : level < 41 ? '21-40' : '60'][specializationId]);
      assert.ok(panel.gearGuide.items.length, `${specializationId} has equipment records at level ${level}`);
      for (const id of panel.sourceIds) assert.ok(sourceIds.has(id), `panel attribution ${id} is registered`);

      const html = renderGear(level, specializationId);
      assert.match(html, /data-warrior-gear-guide/, 'the shared gear renderer is used');
      assert.match(html, /class="wow-warrior-gear-item/, 'equipment renders as shared item cards');
      assert.match(html, /<details class="wow-guide-details/, 'cards include shared expandable details');
      assert.match(html, new RegExp(`Level ${level} · verified records only`));
      assert.match(html, /Damage &amp; speed/);
      assert.match(html, /Important attributes/);
      assert.match(html, /For this level/);

      if (level === 15) {
        assert.match(html, /Blade of Cunning/);
        assert.match(html, /Level 10/);
        assert.match(html, /Upcoming · Source available from level 60/);
      }
      if (level === 35) assert.match(html, /Meteor Shard|Toxic Revenger/);
      if (level === 60) {
        assert.match(html, /community pre-raid list candidate/);
        assert.match(html, /Warchief Rend Blackhand|World drop|The Perfect Poison/);
        assert.match(html, /Felstriker|Hammer of Bestial Fury/);
        assert.match(html, /Mask of the Unforgiven/);
        assert.match(html, /Darkmantle Footpads/);
      }
    }
  }
});

test('Rogue gear filters faction-specific leveling examples and does not turn guide timing into equip requirements', () => {
  const alliance = renderGear(15, 'combat', 'Alliance');
  const horde = renderGear(15, 'combat', 'Horde');
  assert.match(alliance, /Daryl&#39;s Shortsword/);
  assert.doesNotMatch(alliance, /Deathstalker Shortsword|Hammer of Orgrimmar/);
  assert.match(horde, /Deathstalker Shortsword|Hammer of Orgrimmar/);
  assert.doesNotMatch(horde, /Daryl&#39;s Shortsword/);

  const midLevel = renderGear(35, 'assassination');
  assert.match(midLevel, /Required level/);
  assert.match(midLevel, /Level 24/);
  assert.match(midLevel, /level 24–26 guide timing/);
  assert.match(midLevel, /Rogue value/);
  assert.match(midLevel, /Advanced details/);
});
