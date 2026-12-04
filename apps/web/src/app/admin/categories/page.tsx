import { redirect } from "next/navigation";

/** Legacy path — categories are managed inside products. */
export default function AdminCategoriesRedirectPage() {
  redirect("/admin/products");
}
