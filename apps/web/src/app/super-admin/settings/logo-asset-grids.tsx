"use client";

import LogoUploadZone from "@/components/LogoUploadZone";

type AssetValues = Record<string, string>;

export function LogoAssetGrid({
  idPrefix,
  values,
  onChange,
  compact = false,
}: {
  idPrefix: string;
  values: AssetValues;
  onChange: (key: string, value: string) => void;
  compact?: boolean;
}) {
  const logos: Array<{
    key: string;
    label: string;
    dimensions: string;
    description: string;
    wide?: boolean;
  }> = [
    {
      key: "logoLarge",
      label: compact ? "شعار كبير" : "الشعار الكامل الحجم الكبير",
      dimensions: "1200 x 600",
      description: "هيدر وشاشات كبيرة",
    },
    {
      key: "logoMedium",
      label: compact ? "شعار متوسط" : "الشعار الكامل الحجم المتوسط",
      dimensions: "800 x 400",
      description: "تابلت ومتوسط",
    },
    {
      key: "logoSmall",
      label: compact ? "شعار صغير" : "الشعار الكامل الحجم الصغير",
      dimensions: "400 x 200",
      description: "موبايل ومساحات ضيقة",
    },
    {
      key: "logoHorizontal",
      label: compact ? "أفقي مدمج" : "الشعار الأفقي المدمج",
      dimensions: "1000 x 300",
      description: "أشرطة جانبية",
    },
    {
      key: "logoSquare",
      label: compact ? "أيقونة مربعة" : "أيقونة الشعار المربعة",
      dimensions: "512 x 512",
      description: "أماكن ضيقة وأزرار",
      wide: true,
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {logos.map((item) => (
        <LogoUploadZone
          key={item.key}
          id={`${idPrefix}-${item.key}`}
          className={item.wide ? "md:col-span-2" : undefined}
          label={item.label}
          dimensions={item.dimensions}
          description={item.description}
          value={values[item.key] || ""}
          onChange={(val) => onChange(item.key, val)}
        />
      ))}
    </div>
  );
}

export function FaviconAssetGrid({
  idPrefix,
  values,
  onChange,
}: {
  idPrefix: string;
  values: AssetValues;
  onChange: (key: string, value: string) => void;
}) {
  const favs = [
    { key: "fav512", label: "PWA 512", dimensions: "512 x 512" },
    { key: "fav256", label: "جوال 256", dimensions: "256 x 256" },
    { key: "fav128", label: "جوال 128", dimensions: "128 x 128" },
    { key: "fav64", label: "مصغّر 64", dimensions: "64 x 64" },
    { key: "fav32", label: "تبويب 32", dimensions: "32 x 32" },
    { key: "fav16", label: "تبويب 16", dimensions: "16 x 16" },
  ] as const;

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      {favs.map((item) => (
        <LogoUploadZone
          key={item.key}
          id={`${idPrefix}-${item.key}`}
          label={item.label}
          dimensions={item.dimensions}
          description={item.dimensions}
          value={values[item.key] || ""}
          onChange={(val) => onChange(item.key, val)}
        />
      ))}
    </div>
  );
}
