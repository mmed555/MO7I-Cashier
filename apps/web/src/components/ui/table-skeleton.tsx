import React from "react";
import { Skeleton } from "@/components/ui/skeleton";

interface TableSkeletonProps {
  columns: number;
  rows?: number;
  className?: string;
  cellClassName?: string;
}

export function TableSkeleton({
  columns,
  rows = 5,
  className = "",
  cellClassName = "p-3.5",
}: TableSkeletonProps) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIndex) => (
        <tr key={rIndex} className={`border-b border-slate-100 last:border-b-0 ${className}`}>
          {Array.from({ length: columns }).map((_, cIndex) => {
            // Generate varying realistic widths for skeleton rows
            const widthClass =
              cIndex === 0
                ? "w-8"
                : cIndex === 1
                ? rIndex % 2 === 0 ? "w-36" : "w-28"
                : cIndex === columns - 1
                ? "w-16 mx-auto"
                : rIndex % 3 === 0 ? "w-24" : "w-16";

            return (
              <td key={cIndex} className={cellClassName}>
                <Skeleton className={`h-4.5 rounded-md ${widthClass}`} />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
