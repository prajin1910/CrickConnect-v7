# CrickConnect — Complete Overhaul Plan

## Project Goal
Transform CrickConnect into a professional-grade cricket networking platform on par with CricHeroes + LinkedIn quality. Fix all broken core features and build out the complete platform.

---

## Problems Found (Audit)

### CRITICAL — Broken (doesn't work at all)
1. **Live Scoring: No player selection** — Every ball was attributed to `user.id` for both batsman AND bowler. Scoring ran but recorded meaningless data.
2. **Stats never calculated** — `BattingStats` / `BowlingStats` collections never written to. All scorecards blank after matches.
3. **Wickets have no detail** — No way to pick Caught / Bowled / Run Out / LBW / Stumped. Everything defaulted to "Bowled".
4. **Over display wrong** — "This over" showed last 6 global balls, not balls of the current over.
5. **Match result not saved** — Winner never determined or persisted.
6. **Career stats never updated** — `PlayerCareerStats` not updated when match ends.

### HIGH — Missing Essential Features
7. No batting lineup / player order — can't set opener or new batsman after wicket
8. No 2nd innings target display — "Need X from Y balls" never shown
9. No proper scorecard — no CricHeroes-style batting/bowling table
10. No toss setup flow

### UX PROBLEMS
11. Home dashboard shows no real data
12. Discover page filter unreliable
13. Team detail member stats approximated
14. Leaderboards always empty (depends on career stats which are never written)

---

## Phase 1 — Live Scoring Engine (Core)

**File:** `src/pages/LiveScoring.jsx`

**What's fixed:**
- Toss & team setup dialog before 1st innings (who bats first)
- Striker / Non-Striker selectors — must set both before scoring
- Current Bowler selector — prompts on every new over
- "This over" ball tracker resets each over, shows only legal deliveries of current over
- Proper over display: `oversDisplay(totalBalls)` = "2.3" format
- Extras: Wide/No Ball add 1 run but DON'T count as a legal delivery; Bye/Leg Bye DO count as a delivery
- Strike rotation: odd runs swap striker/non-striker; end of over swaps automatically
- **WICKET button** → Wicket dialog with 7 types: Bowled / Caught / LBW / Run Out / Stumped / Hit Wicket / Retired
- After wicket → New Batsman dialog (select who comes in)
- 2nd innings target chasing bar: "Need 47 from 23 balls" + Required Run Rate
- Auto-end innings when all overs bowled OR 10 wickets down
- "End Match" button calls `/api/matches/:matchId/finalize` to compute stats
- Match result: "Team A won by 6 wickets" / "Team B won by 34 runs"

---

## Phase 2 — Scorecards & Stats Calculation

**Files:** `server.js`, `src/pages/MatchDetail.jsx`

**What's built:**
- `POST /api/matches/:matchId/finalize` endpoint on Express server:
  - Reads all `BallEvent` records for the match
  - Computes per-player `BattingStats`: runs, balls faced, fours, sixes, strike rate, how out, bowler who took wicket
  - Computes per-bowler `BowlingStats`: overs, maidens, runs conceded, wickets, economy, wides, no balls
  - Upserts `PlayerCareerStats` for every participant: total matches, runs, wickets, averages, best scores, 50s, 100s
  - Saves winner and result text to `Match` document
- MatchDetail page shows:
  - Full CricHeroes-style batting scorecard table (Batsman | R | B | 4s | 6s | SR | How Out)
  - Full bowling scorecard table (Bowler | O | M | R | W | Econ)
  - Match result banner at top
  - Ball-by-ball commentary section

---

## Phase 3 — Profiles, Discover & Leaderboards

**Files:** `src/pages/Profile.jsx`, `src/pages/Discover.jsx`, `src/pages/Leaderboards.jsx`

**What's fixed:**
- **Leaderboards**: reads from real `PlayerCareerStats` (now actually written after each match)
  - Most Runs, Highest Average, Best Strike Rate
  - Most Wickets, Best Economy, Best Bowling Average
  - Top All-Rounders
  - City/area filter
- **Profile page**: shows real match history from their actual games, career stats summary card
- **Discover page**: filter reliability fixed, player cards show real stat badges (runs, wickets, matches)
- **Home dashboard**: real upcoming matches, real recent results, notifications

---

## Phase 4 — Teams, Matches & Polish

**Files:** `src/pages/Teams.jsx`, `src/pages/TeamDetail.jsx`, `src/pages/Matches.jsx`, `src/pages/NeedPlayers.jsx`

**What's fixed:**
- Team detail: real player stats pulled from `PlayerCareerStats`
- Matches page: live match cards show current score during live matches
- Match cards on Matches page show scores for completed matches
- NeedPlayers: application state tracking fixed, applied/not-applied state
- Overall polish: proper empty states, loading skeletons, mobile-friendly scoring interface

---

## Server Changes (`server.js`)

New endpoints added:
- `POST /api/matches/:matchId/finalize` — compute and save all stats from BallEvent data
- `GET /api/matches/:matchId/scorecard` — return full scorecard data for MatchDetail

---

## Data Flow

```
LiveScoring.jsx
  → BallEvent (every ball recorded)
  → Innings (running totals updated)
  → Match (status: live → completed)
  → POST /api/matches/:matchId/finalize
      → BattingStats (per player per innings)
      → BowlingStats (per bowler per innings)
      → PlayerCareerStats (lifetime aggregate, upserted)

MatchDetail.jsx → reads BattingStats + BowlingStats → shows scorecard
Leaderboards.jsx → reads PlayerCareerStats → shows rankings
Profile.jsx → reads PlayerCareerStats → shows career summary
```

---

## Implementation Status

| Phase | Status |
|-------|--------|
| Phase 1 — Live Scoring Engine | ✅ Complete |
| Phase 2 — Scorecards & Stats | ✅ Complete |
| Phase 3 — Profiles & Leaderboards | ✅ Complete |
| Phase 4 — Teams & Polish | ✅ Complete |
