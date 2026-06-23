---
name: Notification system
description: How notifications are shown, marked read, and where the bell lives in the UI.
---

# Rule
No dedicated /notifications page. Notifications surface in two places:

1. **Layout.jsx top-bar bell** — clicking opens a dropdown panel (not a link to /profile). Shows all notifications, most recent first. Supports "Mark all read" and individual "Mark as read" (check icon). Uses `Notification.update(id, { read: true })`.

2. **Home.jsx dashboard sidebar** — shows unread notifications with an X dismiss button (also marks read).

**Why:** The original bell icon linked to /profile which was confusing and useless. A dropdown is faster and keeps context.

**How to apply:**
- Notification badge count (`unreadCount`) is refreshed on every route change in Layout.jsx via a `useEffect` watching `location.pathname`.
- The dropdown loads all 30 recent notifications (read + unread) when opened.
- Notification `type` values: `team_invite`, `team_join`, `team_approved`, `team_rejected`, `match_invite`, `match_result`, `general`. Each maps to an emoji icon in `NOTIF_TYPE_ICONS` in Layout.jsx.
- Never link the bell to `/profile` — the profile page does not show notifications.
