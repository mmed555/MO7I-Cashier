import { redirect } from "next/navigation";

/** Subscription controls live under store settings for now. */
export default function AdminSubscriptionRedirectPage() {
  redirect("/admin/settings");
}
