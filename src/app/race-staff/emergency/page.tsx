import { redirect } from "next/navigation";

/** «Khẩn cấp» was merged into «Thông báo» (cut-off tab); keep old bookmarks working. */
export default function RaceStaffEmergencyRedirectPage() {
  redirect("/notifications");
}
