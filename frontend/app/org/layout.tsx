"use client";
import { CoreProvider } from "@/components/core";

/** The organization area shares one Core wallet session across its screens. */
export default function OrgLayout({ children }: { children: React.ReactNode }) {
  return <CoreProvider>{children}</CoreProvider>;
}
