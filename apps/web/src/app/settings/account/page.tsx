import { redirect } from "next/navigation";

/** Account settings moved to the Profile page (header avatar); old links land there. */
export default function AccountSettingsPage() {
  redirect("/profile#account");
}
