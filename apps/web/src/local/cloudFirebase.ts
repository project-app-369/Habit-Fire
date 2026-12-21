/**
 * The earlier cloud copy on Firebase (Auth + one Firestore document `users/{uid}`), kept as a fallback
 * behind NEXT_PUBLIC_CLOUD=firebase until Supabase has proven itself. Same document format as Supabase.
 * The web config is public by design; access is guarded by the Firestore rules.
 */
import type { Cloud, CloudBoardEntry, CloudUser } from "./cloud";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "AIzaSyC6hUhhCqbrcaNzWV848GfVkHg5Lh11FBQ",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "habit-fire-1.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "habit-fire-1",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "habit-fire-1.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "240149162240",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "1:240149162240:web:5637e0f3c8ee3707486be5",
};

const toUser = (u: import("firebase/auth").User): CloudUser => ({ uid: u.uid, email: u.email, name: u.displayName, photo: u.photoURL });

export async function firebaseCloud(): Promise<Cloud> {
  const [{ initializeApp, getApps }, A, F] = await Promise.all([import("firebase/app"), import("firebase/auth"), import("firebase/firestore")]);
  const app = getApps()[0] ?? initializeApp(config);
  const auth = A.getAuth(app);
  const fs = F.getFirestore(app);
  return {
    rulesUrl: `https://console.firebase.google.com/project/${config.projectId}/firestore/rules`,
    authReady: () => auth.authStateReady(),
    currentUser: () => (auth.currentUser ? toUser(auth.currentUser) : null),
    onAuth(cb) {
      A.onAuthStateChanged(auth, (u) => cb(u ? toUser(u) : null));
    },
    async read(uid) {
      const snap = await F.getDoc(F.doc(fs, "users", uid));
      if (!snap.exists()) return null;
      const d = snap.data() as { data?: unknown; savedAt?: unknown; goal?: unknown };
      return {
        data: typeof d.data === "string" ? d.data : undefined,
        savedAt: typeof d.savedAt === "string" ? d.savedAt : undefined,
        goal: typeof d.goal === "string" ? d.goal : undefined,
      };
    },
    async writeData(uid, data, savedAt) {
      await F.setDoc(F.doc(fs, "users", uid), { data, savedAt, updatedAt: F.serverTimestamp() }, { merge: true });
    },
    async writeGoal(uid, goal) {
      await F.setDoc(F.doc(fs, "users", uid), { goal, updatedAt: F.serverTimestamp() }, { merge: true });
    },
    async signInGoogle() {
      await A.signInWithPopup(auth, new A.GoogleAuthProvider());
    },
    async signInEmail(email, password, create) {
      if (create) await A.createUserWithEmailAndPassword(auth, email, password);
      else await A.signInWithEmailAndPassword(auth, email, password);
    },
    resetPassword: (email) => A.sendPasswordResetEmail(auth, email),
    setPassword: () => Promise.reject(new Error("not-supported")),
    signOut: () => A.signOut(auth),
    async board(uid, mine) {
      const ref = F.doc(fs, "leaderboard", uid);
      if (mine) await F.setDoc(ref, { ...mine, updatedAt: F.serverTimestamp() });
      else await F.deleteDoc(ref).catch(() => {});
      const snap = await F.getDocs(F.query(F.collection(fs, "leaderboard"), F.limit(300)));
      const entries: CloudBoardEntry[] = [];
      snap.forEach((d) => {
        const x = d.data() as Partial<CloudBoardEntry>;
        if (typeof x.name !== "string") return;
        entries.push({
          uid: d.id,
          name: x.name,
          photo: typeof x.photo === "string" ? x.photo : null,
          days: x.days && typeof x.days === "object" ? x.days : {},
          poms: x.poms && typeof x.poms === "object" ? x.poms : {},
          totalSec: Number(x.totalSec) || 0,
          totalPoms: Number(x.totalPoms) || 0,
        });
      });
      return entries;
    },
  };
}
