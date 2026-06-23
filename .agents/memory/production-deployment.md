---
name: Production deployment config
description: How the app is structured for production Replit Autoscale deployment.
---

# Rule
Production deployment uses `node server.js` directly (not a bundled CJS file).

**Why:** There is no build step for the server — `npm run build` only bundles the React frontend (Vite → `dist/`). Express reads `dist/` and serves it as static files in production.

**How to apply:**
- `.replit` `[deployment]`: `run = ["node", "server.js"]`, `build = ["npm", "run", "build"]`
- `server.js` PORT default: `process.env.PORT || 5000` — Replit Autoscale injects PORT=5000 (the localPort mapped to externalPort 80)
- `start.sh` (dev only): explicitly sets `PORT=3001` for the Express API server so it doesn't conflict with Vite on 5000
- Static serving in server.js (end of file): serves `dist/` when it exists, with `app.get('*', ...)` catch-all for SPA routing
- SSE endpoint: must include `res.setHeader('X-Accel-Buffering', 'no')` for production proxy compatibility (live scoring updates)

**Notification read field:**
- All Notification docs must have `read: false` set (not just missing the field) for `filter({read:false})` to work in MongoDB
- server.js create handler sets `read: false` automatically for Notification entities
- Startup migration: `updateMany({ read: { $exists: false } }, { $set: { read: false } })` runs on connect
