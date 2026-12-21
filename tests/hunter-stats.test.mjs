import test from 'node:test';
import assert from 'node:assert/strict';
import wowData from '../dist/data/games/world-of-warcraft-forever.json' with { type: 'json' };
import { readFile } from 'node:fs/promises';
import { renderLevelingCompanion } from '../dist/js/wow-leveling-companion.js';

const hunter = wowData.classes.find(record => record.id === 'hunter');
const mage = wowData.classes.find(record => record.id === 'mage');

function render(classRecord, level, specializationId) {
  const state = { level, specializationId, tab: 'stats' };
  const storage = { getItem: () => JSON.stringify(state) };
  return renderLevelingCompanion({
    classId: classRecord.id,
    currentLevel: level,
    selectedSpecialization: specializationId,
    guideData: { classRecord },
    storage
  });
}

test('Hunter stats choose the correct band at 1–20, 21–40, 41–59, and 60', () => {
  for (const [level, band] of [[1, '1–20'], [20, '1–20'], [21, '21–40'], [40, '21–40'], [41, '41–59'], [59, '41–59']]) {
    const html = render(hunter, level, 'beast-mastery');
    assert.match(html, new RegExp(`Leveling priorities \\(${band}\\)`));
    assert.match(html, new RegExp(`data-stats-level="${level}"`));
  }
  assert.match(render(hunter, 60, 'beast-mastery'), /Level 60 PvE starting order/);
});

test('Hunter specialization selection changes the priority and attribute context', () => {
  const bm = render(hunter, 60, 'beast-mastery');
  const mm = render(hunter, 60, 'marksmanship');
  const survival = render(hunter, 60, 'survival');
  assert.match(bm, /Beast Mastery · Level 60/);
  assert.match(mm, /Marksmanship · Level 60/);
  assert.match(survival, /Survival · Level 60/);
  assert.match(bm, /pets inherit 10%/);
  assert.match(survival, /melee and ranged attacks/);
});

test('ranked and unranked recommendations use their matching layouts', () => {
  const ranked = render(mage, 60, 'arcane');
  const unranked = render(mage, 60, 'frost');
  assert.match(ranked, /<ol>/);
  assert.match(ranked, /wow-stat-priority-rank/);
  assert.match(unranked, /<ul><li>Hit Chance<\/li>/);
  assert.doesNotMatch(unranked, /wow-stat-priority-rank/);
  const hunterHtml = render(hunter, 60, 'beast-mastery');
  assert.match(hunterHtml, /<ul><li>Weapon Damage<\/li>/);
  assert.match(hunterHtml, /class="wow-stat-row"/);
  assert.match(hunterHtml, /class="wow-stat-symbol is-agility"/);
});

test('Hunter stat guide attributes preserve source IDs and shared named icons', () => {
  const sourceIds = new Set(wowData.sources.map(source => source.id).filter(Boolean));
  for (const attribute of hunter.statsGuide.attributes) {
    assert.ok(attribute.icon, `${attribute.name} should reuse a shared icon`);
    for (const sourceId of attribute.sourceIds) assert.ok(sourceIds.has(sourceId), `missing source ${sourceId}`);
  }
  for (const sourceId of hunter.statsGuide.sourceIds) assert.ok(sourceIds.has(sourceId), `missing source ${sourceId}`);
});

test('shared stat CSS keeps labels on one line and gives unranked lists their own grid', async () => {
  const css = await readFile(new URL('../dist/css/portal.css', import.meta.url), 'utf8');
  assert.match(css, /\.wow-stat-priority-group ul \{[^}]*display:grid/s);
  assert.match(css, /\.wow-stat-row strong \{[^}]*white-space:nowrap/s);
  assert.match(css, /\.wow-stat-row strong \{[^}]*word-break:normal/s);
});
