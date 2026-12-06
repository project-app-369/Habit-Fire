import { redirect } from "next/navigation";

/** Traits live in Profile now; old links and bookmarks land there. */
export default function TraitsPage() {
  redirect("/profile#traits");
}
