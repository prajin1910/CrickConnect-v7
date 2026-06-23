---
name: Scorer access pattern
description: How scoring authorization works in CrickConnect — who can score a match.
---

# Rule
Match creator is automatically added to `scorer_ids` on creation. In LiveScoring.jsx, `canScore` checks both `created_by_id === user.id` and `scorer_ids.includes(user.id)`. Non-authorized scorers see a "View Only" amber banner but can still watch the live scorecard.

**Why:** Prevent any logged-in user from accidentally or maliciously scoring a match they have no role in.

**How to apply:**
- `Matches.jsx` — pass `scorer_ids: [user.id]` when calling `Match.create()`
- `LiveScoring.jsx` — `const isAuthorizedScorer = match.created_by_id === user?.id || (match.scorer_ids || []).includes(user?.id);`
- `MatchDetail.jsx` — "Open Scorer" button gated behind `isScorer` computed the same way
- Future: if adding a "Add Scorer" UI, push the new user ID into `match.scorer_ids` via `Match.update()`
