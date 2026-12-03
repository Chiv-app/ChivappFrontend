"use client";

import dynamic from "next/dynamic";
import type {
  CoverageRadiusMapProps,
  CoverageRing,
} from "./coverage-radius-map-inner";

const CoverageRadiusMapInner = dynamic(
  () => import("./coverage-radius-map-inner"),
  {
    ssr: false,
    loading: () => (
      <div className="h-64 w-full animate-pulse rounded-2xl border border-default-200 bg-default-100/70" />
    ),
  },
);

export type { CoverageRing, CoverageRadiusMapProps };

export default function CoverageRadiusMap(props: CoverageRadiusMapProps) {
  return <CoverageRadiusMapInner {...props} />;
}
