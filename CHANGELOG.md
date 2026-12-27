# Changelog

## 0.2.1

### What's new

- **Library:** folders list their journeys with review progress, and broken journeys look like errors.
- **Canvas:** state names stay readable at any zoom. The routes out of the current state are highlighted. A large journey opens on its current state.
- **Review:** all actions sit in one bar. After **Mark reviewed**, **Next** opens the closest state that still needs a review.

### Fixed

- Your draft and place in a running flow survive a trip through Review, including a theme change.
- Opening the flow history no longer leaves a timed step stuck.
- Visible canvas cards no longer stay blank after the canvas fits the journey.
- Violet buttons no longer turn blue on hover, **Expand** no longer looks disabled, and long folder names no longer make the page scroll sideways.

### Before you upgrade

`validate` is stricter. It now reports missing frames, an unknown entry state, duplicate areas, and malformed labels, notes, measurements or move paths. A prototype that passed in 0.2.0 can fail until you fix those entries. Saved feedback keeps its format.

### Known issue

If you delete or rename a state that has saved feedback, later saves for that journey are rejected.

## 0.2.0

Run interactive UI journeys locally. Choose the next result before submitting, test failure and retry, and compare the proposed UI with production.
