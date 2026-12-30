import { redirect } from "next/navigation";

export default function LegacyPermissionsRedirectPage() {
  redirect("/admin/settings/roles");
}
