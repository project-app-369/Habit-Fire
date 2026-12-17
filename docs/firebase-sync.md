# Firebase sign-in and sync (Minimalism)

Minimalism keeps data in the browser. Signing in copies the same JSON document to Firestore
(`users/{uid}`: gzip + base64, one document, under 1 MiB) a few seconds after each change, and
pulls it when another device changed it. If both sides changed, the person picks which copy to keep.

One-time setup in the Firebase console (project `habit-fire-1`):

1. Build → Authentication → Sign-in method: turn on **Google** and **Email/Password**.
2. Authentication → Settings → Authorized domains: add `project-app-369.github.io` (the Pages host).
3. Build → Firestore Database → Create database (production mode).
4. Firestore → Rules: paste `firestore.rules` from the repo root and Publish (or from the repo root: `npx firebase-tools login` then `npx firebase-tools deploy --only firestore:rules`). Until this is published every read and write is refused and the app shows "Firestore blocked this account".

The web config in `apps/web/src/local/sync.ts` is public by design; only the rules protect data.
Override it with `NEXT_PUBLIC_FIREBASE_*` env vars at build time if the project changes.
