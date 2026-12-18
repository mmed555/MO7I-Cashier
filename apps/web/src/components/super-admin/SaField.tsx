"use client";

import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const fieldClass =
  "w-full border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)] px-3 py-2 text-xs font-bold text-[var(--mq-text,#1F2937)] bg-[var(--mq-canvas,#F8FAFC)] outline-none focus-visible:border-[var(--mq-emerald,#22C55E)] focus-visible:ring-2 focus-visible:ring-[var(--mq-emerald,#22C55E)]/30";

export function SaField({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[11px] font-bold text-[var(--mq-text-muted,#4B5563)] mb-1">{label}</span>
      {children}
      {hint ? <span className="block text-[10px] text-[var(--mq-text-muted,#4B5563)] mt-1">{hint}</span> : null}
    </label>
  );
}

export function SaInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const { className = "", ...rest } = props;
  return <input {...rest} className={`${fieldClass} ${className}`} />;
}

export function SaSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = "", children, ...rest } = props;
  return (
    <select {...rest} className={`${fieldClass} ${className}`}>
      {children}
    </select>
  );
}

export function SaColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <SaField label={label}>
      <div className="flex gap-1.5">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-9 shrink-0 cursor-pointer rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/20 bg-white p-0.5"
        />
        <SaInput
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="font-mono uppercase text-center"
          dir="ltr"
        />
      </div>
    </SaField>
  );
}
