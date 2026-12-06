import { redirect } from "next/navigation";

/** Legacy path — canonical categories UI lives under products. */
export default function AdminCategoriesRedirectPage() {
  redirect("/admin/products/categories");
}
