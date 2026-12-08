import { redirect } from "next/navigation";

/** Medical → Emergency → Thông báo; keep old bookmarks working. */
export default function RaceStaffMedicalRedirectPage() {
  redirect("/notifications");
}
