---
name: CrickConnect stack
description: Key runtime config for the CrickConnect app — ports, startup, DB, admin seed.
---

- Frontend: React 18 + Vite 6 → port 5000
- Backend: Express (ESM) → port 3001, file: server.js
- Database: MongoDB 7 local at /home/runner/workspace/data/db, port 27017
- Startup: `bash start.sh` (forks mongod, then runs `concurrently node server.js vite`)
- Vite proxies `/api` and `/uploads` → localhost:3001
- Admin seed: admin@cricket.com / prajin@cricket (always verified=true on first run)
- OTP fallback: printed to console when EMAIL_USER/EMAIL_PASS not set
- npm install requires `--force` due to canvg semver conflict in lock file

**Why:** Needed for any session that touches server config or startup issues.
