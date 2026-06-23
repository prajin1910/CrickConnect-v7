---
name: TeamJoinRequest types
description: The type values used in TeamJoinRequest documents and how they drive UI.
---

# Rule
Two distinct flows, both stored in `TeamJoinRequest` collection:

| Flow | type value | Who creates it | Who acts on it |
|------|-----------|----------------|----------------|
| Player requests to join team | `"team_request"` | Player (TeamDetail.jsx join button) | Captain in TeamDetail.jsx |
| Captain invites player | `"invite"` | Captain (Discover.jsx invite button) | Invited player in Home.jsx dashboard |

**Why:** Single collection handles both directions; type differentiates them.

**How to apply:**
- Captain dashboard (TeamDetail.jsx + Home.jsx) must filter OUT invites: `reqs.filter(r => r.type !== "invite")` — do this client-side after fetch, not as a DB filter, since `$ne` support is inconsistent.
- Player invite inbox (Home.jsx) filters FOR invites: `filter({ user_id: user.id, type: "invite", status: "pending" })`.
- When responding to an invite (accept): create `TeamMember` doc + update request status to `"approved"` + notify captain.
