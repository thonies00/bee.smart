# BeeSmart v58.3 — Notification Reliable Opening & Sync

## Basis and scope

Built from the latest uploaded `bee.smart-tahap-25-auth (9).zip` source. Only these runtime files are changed: `index.html`, `beesmart-notifications.js`, and `sw.js`. The v54 teacher data reader, v55 Realtime layer, Habit, Streak, Sedekah, Puasa, account modules, manifest, and icons are not modified.

The uploaded ZIP still contained the earlier v58 notification frontend (`beesmart-notifications.js?v=58`, a text-only `BACA SELENGKAPNYA` element, and Service Worker cache v92). This package applies explicit click handlers to the CTA and card, makes detail display independent of slow badge refreshes, guards against out-of-order inbox responses, and retries push-open handoff until the signed-in profile is ready.

## Supabase

`beesmart-notifications` is deployed and active as version **25**, with the existing `verify_jwt=false` setting preserved. The `inbox_list` response now returns metadata for unread messages so the Service Worker can restore an OS notification that was previously closed while its inbox row is still unread. `inbox_open` continues to update the exact recipient row and returns its full message body before the frontend closes the matching OS notification.

No SQL migration is required.

## Replace exactly these files in the Vercel-connected GitHub branch

1. `index.html`
2. `beesmart-notifications.js`
3. `sw.js`

Do not replace any other file. After Vercel deployment finishes, close the BeeSmart PWA/browser completely and reopen it so Service Worker `beesmart-network-first-v94` activates.

## Expected behavior

- Opening the app alone does not mark any message read. The unread count remains on the bell and app badge.
- If an unread OS notification was previously dismissed by an older Service Worker, the app restores it from the unread inbox when the app resumes. Stable notification tags prevent duplicates. Restoration is bounded to the latest 100 unread notifications to avoid flooding the device tray.
- Tapping an OS notification opens BeeSmart with a durable `bs-notification` URL handoff. If the app shell or session is still loading, the page retries rather than losing the ID.
- Tapping `BACA SELENGKAPNYA` or the notification card calls `inbox_open` directly. The detail is shown as soon as the server confirms it; badge and list refreshes happen afterward.
- After read is confirmed, the item is removed from active notification lists and its matching OS notification is closed. Other unread items remain.
- The bell count, Android app badge where supported, and system notification shade are derived from the same server unread state.

## Checks performed

- JavaScript syntax checks for `beesmart-notifications.js` and `sw.js`.
- Static assertions for direct click handlers, server response validation, stale-response ordering, unread-notification restoration, durable push handoff, retry, and cache-busting.
- Supabase Edge Function version 25 verified ACTIVE.
- No unrelated app source files changed.

End-to-end click testing still requires these three frontend files to be deployed to Vercel and opened on a device with notification permission granted.
