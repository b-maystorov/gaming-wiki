# Shaman Guide — Final Quality Review

Scope: all nine guide sections for Elemental, Enhancement, and Restoration at
levels 15, 35, and 60. This was a source, data, and automated-render review;
no production files were changed.

## Critical issues

None found in the reviewed source or automated checks.

## Important improvements

- **The Shaman guide metadata understates the implemented guide.**
  `shamanGuide.specializations` labels all three specs “Overview only; detailed
  recommendations are not yet documented,” while Stats, Talents, Combat,
  Weapons & Gear, Leveling, Dungeons, Professions, and Gold Farming now contain
  specialization-aware material. If this status is surfaced in any current or
  future overview, it is misleading. Update the status to describe actual
  section coverage, or remove this stale field.
- **Browser-level usability remains unverified.** The automated suite exercises
  all nine section renderers across the requested level/spec matrix, but no
  browser executable or browser automation package was available. Consequently,
  actual mobile wrapping/overflow, touch and keyboard interaction, tooltip
  placement, image loading, and visual comparison with the Warrior guide are
  not confirmed. When a browser is available, check at 320px, 375px, tablet, and
  desktop widths, including all three recently rebuilt sections.
- **Several dungeon reward notes intentionally stop short of upgrade claims.**
  The dungeon data explicitly labels multiple Shaman reward stats as not
  independently verified and asks the player to inspect tooltips. Keep those
  caveats until each listed reward is checked against Forever item data; avoid
  presenting these entries as confirmed upgrades.

## Minor polish

- **Make the scope of the overview’s specialization details explicit.** The
  overview has strengths/weaknesses and milestone summaries; detailed rotation,
  stat priorities, gear, and leveling advice live in their respective tabs.
  Add a short pointer to those tabs if users interpret the summary as the full
  spec guide.
- **Keep the lack of a Restoration leveling stat ranking prominent.** Its data
  correctly marks the 1–59 list as unranked and role-relevant rather than a
  verified ordering. Preserve that distinction anywhere this list is condensed
  into cards or mobile layouts.

## Verified working features

- All nine tabs render for Elemental, Enhancement, and Restoration at levels
  15, 35, and 60; the test suite also exercises additional boundary and
  transition levels.
- Automatic Shaman talent builds exist for all three specializations. Automated
  checks validate each level's point budget and prerequisites, and check
  rendered current-rank, next-rank, and preview talent tooltip content.
- Level controls display the selected level and correctly disable decrement at
  level 1 and increment at level 60. Spec/level state is tested independently.
- Checklist persistence uses Shaman-specific storage; tests check saved
  progress round-trips and does not collide with Warrior progress or disappear
  when the specialization changes.
- Dungeons and equipment are filtered by specialization, level, faction, and
  availability. The tested records include boss drops, quest rewards,
  vendors/reputation, faction restrictions, and an item marked unusable by
  Shaman. The data distinguishes item-level requirements from quest-level
  requirements where known.
- Spell and totem icon references, equipment item links, and local image paths
  are checked by tests/content validation. The tests also check the rebuilt
  dungeon card/detail structure, responsive single-column CSS rule, visible
  focus styling, and minimum text sizing rules for rebuilt Leveling and
  Dungeons layouts.
- Checklist controls, empty states, and gold-farming filters have automated
  coverage. Empty recommendation categories are omitted where no methods match.
- **Not visually tested:** browser layout, perceived text density, broken-image
  glyph behavior, hover/focus appearance, actual storage behavior in a browser,
  and direct side-by-side visual consistency with the Warrior design system.

## Validation results

- `node --test tests/*.test.mjs`: **blocked before test execution** because the
  installed Node.js 24 runtime does not export `vm.SourceTextModule` by default.
- `node --experimental-vm-modules --test tests/*.test.mjs`: **passed** (1 test
  file; test runner reports 1 passing file).
- `python3 tools/check_content.py`: **passed**.
- `git diff --check`: **passed** after writing the audit file.
- Browser verification: **not available**; no browser executable or
  Playwright/Puppeteer package was found.
