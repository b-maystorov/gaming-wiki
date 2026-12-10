# Project rules

- Use plain HTML, CSS, and JavaScript for the first prototype.
- Write readable code with descriptive English names and small functions.
- Keep HTML, CSS, JavaScript, and game content separate.
- Avoid unnecessary dependencies, abstractions, and excessive file splitting.
- Explain non-obvious decisions with short comments.
- Build in small milestones. Implement only the requested milestone.
- Verify gameplay facts and item effects; clearly flag anything unverified.
- Keep DLC and mod requirements separate.
- This is a personal gaming wiki with public source code and a locally hosted website.
- After each small, completed, validated improvement, create a descriptive commit and push it to this project's existing origin.
- Review the diff and stage only relevant files.
- Never commit secrets, private data, or unrelated changes.
- Never force-push.
- If Git or network permissions block an operation, report the exact blocker.
- Website deployment remains out of scope.
- After each milestone, explain the changed files, validation performed, and how the code works.

## Universal WoW Class Guide Design Rules

Every World of Warcraft: Forever class guide must reuse the shared guide architecture and present the same:

- Hero and header structure.
- Three specialization cards with consistent selection behavior.
- Level slider, Previous and Next controls, and saved level and specialization state.
- Nine guide tabs and responsive tab navigation.
- Shared card layouts, typography, spacing, padding, borders, and responsive breakpoints.
- Automatic talent progression, three talent trees, and rank-aware tooltips.
- Combat priority cards with spell icons.
- Equipment cards with grouped stats and acquisition details.
- Leveling zone cards and persistent checklists.
- Dungeon cards with preparation and completion tracking.
- Profession comparison cards.
- Gold Farming cards.
- Shared loading, error, and empty states.

Class-specific gameplay recommendations and verified data must remain independent. Extend or correct shared components and design tokens for common behavior; do not introduce class-specific markup or CSS when an existing shared pattern applies. Preserve each class's distinct mechanics, content, and features.
