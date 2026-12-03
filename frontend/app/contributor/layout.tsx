"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { hasVault } from "@/lib/consentry/client/contributor";
import { SkeletonCards } from "@/components/ui";

/** Contributor screens need a vault on this device. Without one, go back to the welcome screen. */
export default function ContributorLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (hasVault()) setReady(true);
    else router.replace("/");
  }, [router]);

  if (!ready) {
    return (
      <div className="px-4 pt-20">
        <SkeletonCards count={3} />
      </div>
    );
  }
  return <>{children}</>;
}
