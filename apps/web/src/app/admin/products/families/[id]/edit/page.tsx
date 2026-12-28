"use client";

import { useParams } from "next/navigation";
import ProductFamilyEditor from "@/components/products/ProductFamilyEditor";

export default function EditProductFamilyPage() {
  const params = useParams();
  const familyId = String(params.id ?? "");

  return <ProductFamilyEditor familyId={familyId} />;
}
