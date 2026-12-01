# Full app startup recovery

The reported symptom was Next.js's generic client-side exception on initial load. Server logs showed repeated runtime-triggered Fast Refresh reloads. The exact exception stack from the affected browser was unavailable; a fresh test browser did not reproduce it, so the original cause is not claimed as confirmed.

Changes:

- Restarted only the full dev server on port 3003 and preserved its previous `.next-local` directory under a timestamped backup before generating a fresh cache. Port 3002 and app data were preserved.
- A development-only inline bootstrap unregisters this app's old `/sw.js` worker on localhost, removes only `ascend-*` Cache Storage entries, and reloads once if the page was controlled by that worker. It runs before app chunks so stale development JavaScript cannot prevent recovery. Authentication and user storage are preserved.
- Restored focus timers now validate the complete saved shape before rendering. Invalid/obsolete timer snapshots are discarded; valid paused/running sessions remain supported. Reminder history also tolerates malformed saved values.
- Today shows a retry state when the initial API request fails instead of remaining an endless skeleton. Its trait summaries resolve account custom names/colours. Progress units can wrap, and several untranslated effort/date/action labels were corrected.

Validation: 22 Codex tests passed, including malformed timer and worker/cache isolation regression cases. Full production build passed. Fresh browser startup, reload, and Tasks/Habits/Traits/Journey navigation completed without captured JavaScript errors. Confirmation in the originally affected browser remains necessary; reload that tab with Ctrl+Shift+R.
