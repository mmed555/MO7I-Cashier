"use client";

import React from "react";
import { tourAttr } from "@/lib/tours";

interface TourStepAnchorProps extends React.HTMLAttributes<HTMLDivElement> {
  tourKey: string;
  children: React.ReactNode;
}

/**
 * Optional declarative anchor wrapper attaching a stable `data-tour` attribute.
 */
export function TourStep({ tourKey, children, ...rest }: TourStepAnchorProps) {
  return (
    <div {...tourAttr(tourKey)} {...rest}>
      {children}
    </div>
  );
}
