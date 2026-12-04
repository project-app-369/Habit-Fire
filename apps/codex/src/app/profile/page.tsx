import ProfileScreen from "@/components/ProfileScreen";
import { ProfileSignIn } from "@/components/ProfileSignIn";
import { getUserForToken } from "@habit-fire/db";
import { readToken } from "@/server/http";
import { getDb } from "@/server/db";
export default async function ProfilePage(){const user=await getUserForToken(getDb(),await readToken());return user?<ProfileScreen/>:<ProfileSignIn/>;}
