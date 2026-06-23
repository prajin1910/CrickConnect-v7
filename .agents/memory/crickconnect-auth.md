---
name: CrickConnect auth pattern
description: How authentication flows through the React app — context vs direct API calls.
---

- AuthContext (`src/lib/AuthContext.jsx`) is the single source of truth for the logged-in user.
- All pages/components get `user` via `const { user } = useAuth()`, never via `base44.auth.me()`.
- Route guards in App.jsx: `RequireAuth` (all protected routes), `RequireAdmin` (/admin only), `PublicOnlyRoute` (login/register redirect if already authed).
- Token stored in localStorage as `base44_token`; `base44Client.js` reads it on every fetch.
- Server requires `Authorization: Bearer <token>` on all entity write endpoints.
- OTP verified flag: users cannot log in until `verified: true` in MongoDB; new OTP sent if unverified login attempted.

**Why:** Previously pages called auth.me() on every load (extra round-trip, inconsistent state). Centralizing in context avoids race conditions and extra API calls.
**How to apply:** When adding new pages, always `const { user } = useAuth()` and guard useEffect with `if (!user?.id) return;`
