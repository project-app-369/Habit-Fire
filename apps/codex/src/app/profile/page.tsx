import ProfileScreen from "@/components/ProfileScreen";
import { ProfileSignIn } from "@/components/ProfileSignIn";
import { getUserForToken } from "@habit-fire/db";
import { readToken } from "@/server/http";
import { getDb } from "@/server/db";
import { PageLoadState } from "@/components/ui/PageLoadState";
export default async function ProfilePage() {
  try {
    const user = await getUserForToken(getDb(), await readToken());
    return user ? <ProfileScreen /> : <ProfileSignIn />;
  } catch {
    return <main className="mx-auto flex min-h-screen max-w-md items-center p-4"><PageLoadState error="Database unavailable" /></main>;
  }
}
