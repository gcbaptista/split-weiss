"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

const THRESHOLD = 80;

export function PullToRefresh() {
  const router = useRouter();
  const [pullDistance, setPullDistance] = useState(0);
  // The spinner stays up until the refreshed page has actually arrived.
  const [refreshing, startRefresh] = useTransition();
  const pulling = useRef(false);
  const distance = useRef(0);
  const startY = useRef(0);

  useEffect(() => {
    // Listeners are registered once; gesture state lives in refs so we don't
    // tear down and re-add them on every touchmove.
    function onTouchStart(e: TouchEvent) {
      if (window.scrollY > 0 || !e.touches[0]) return;
      startY.current = e.touches[0].clientY;
      pulling.current = true;
    }

    function onTouchMove(e: TouchEvent) {
      if (!pulling.current || !e.touches[0]) return;

      // Only activate if scrolled to top
      if (window.scrollY > 0) {
        pulling.current = false;
        distance.current = 0;
        setPullDistance(0);
        return;
      }

      const raw = Math.max(0, e.touches[0].clientY - startY.current);
      // Apply resistance — diminishing returns past threshold
      const dampened = raw > THRESHOLD ? THRESHOLD + (raw - THRESHOLD) * 0.3 : raw;
      distance.current = dampened;
      setPullDistance(dampened);
    }

    function onTouchEnd() {
      if (!pulling.current) return;
      pulling.current = false;
      const reached = distance.current >= THRESHOLD;
      distance.current = 0;
      setPullDistance(0);
      if (reached) startRefresh(() => router.refresh());
    }

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });

    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
    };
  }, [router]);

  if (pullDistance === 0 && !refreshing) return null;

  const shownDistance = refreshing ? THRESHOLD : pullDistance;
  const progress = Math.min(shownDistance / THRESHOLD, 1);
  const pastThreshold = shownDistance >= THRESHOLD;

  return (
    <div
      className="fixed left-0 right-0 top-0 z-50 flex justify-center pointer-events-none"
      style={{ transform: `translateY(${shownDistance - 40}px)` }}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-background shadow-md border">
        <RefreshCw
          className={`h-5 w-5 text-muted-foreground transition-transform ${refreshing ? "animate-spin" : ""}`}
          style={{
            transform: refreshing ? undefined : `rotate(${progress * 360}deg)`,
            opacity: progress,
            color: pastThreshold ? "var(--color-primary)" : undefined,
          }}
        />
      </div>
    </div>
  );
}
