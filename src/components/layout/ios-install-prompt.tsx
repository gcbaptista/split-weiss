"use client";

import { EllipsisVertical, Share, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";

const STORAGE_KEY = "splitweiss-install-dismissed";
const VISIT_COUNT_KEY = "splitweiss-visit-count";
const MIN_VISITS = 2;

type Platform = "ios-safari" | "ios-chrome" | "android" | null;

// Storage throws when the browser blocks it (privacy settings, Lockdown Mode).
function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered; the prompt just shows again or stays hidden.
  }
}

function visitCount(): number {
  return Number.parseInt(readStorage(VISIT_COUNT_KEY) ?? "0", 10) || 0;
}

// Read when the chunk loads, before the effect below counts this visit: re-reading the
// count after that write would show the prompt on the very first visit.
const previousVisits = typeof window === "undefined" ? 0 : visitCount();

function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;

  // Already installed as PWA — don't show
  const isStandalone =
    ("standalone" in navigator && (navigator as Record<string, unknown>).standalone === true) ||
    window.matchMedia("(display-mode: standalone)").matches;
  if (isStandalone) return null;

  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIos) return /CriOS/.test(ua) ? "ios-chrome" : "ios-safari";

  // Android Chrome
  if (/Android/.test(ua) && /Chrome/.test(ua) && !/Edge|OPR|Samsung/.test(ua)) return "android";

  return null;
}

function StepNumber({ n }: { n: number }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
      {n}
    </span>
  );
}

const STEP_KEYS = {
  "ios-safari": ["iosSafariStep1", "iosSafariStep2", "iosSafariStep3"],
  "ios-chrome": ["iosChromeStep1", "iosChromeStep2", "iosChromeStep3"],
  android: ["androidStep1", "androidStep2", "androidStep3"],
} as const;

const ICON_CLASS = "inline h-3.5 w-3.5 -mt-0.5 text-primary";

function InstallSteps({ platform }: { platform: NonNullable<Platform> }) {
  const t = useTranslations("install");
  return (
    <ol className="mt-2 space-y-1.5 text-xs text-muted-foreground">
      {STEP_KEYS[platform].map((key, i) => (
        <li key={key} className="flex items-center gap-2">
          <StepNumber n={i + 1} />
          <span>
            {t.rich(key, {
              ellipsis: () => <EllipsisVertical className={ICON_CLASS} />,
              share: () => <Share className={ICON_CLASS} />,
            })}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function IosInstallPrompt() {
  const t = useTranslations("install");
  const tc = useTranslations("common");
  const installState = useSyncExternalStore(
    () => () => {},
    () => {
      const detected = detectPlatform();
      if (!detected) return null;

      if (readStorage(STORAGE_KEY)) return null;
      return previousVisits + 1 >= MIN_VISITS ? detected : null;
    },
    () => null
  );

  useEffect(() => {
    writeStorage(VISIT_COUNT_KEY, String(visitCount() + 1));
  }, []);
  const [visible, setVisible] = useState(true);
  const platform = installState;

  function dismiss() {
    writeStorage(STORAGE_KEY, "true");
    setVisible(false);
  }

  if (!visible || !platform) return null;

  return (
    <div className="relative mx-4 mb-4 rounded-xl border bg-card p-4 shadow-sm animate-in slide-in-from-top-2 fade-in duration-300">
      <button
        onClick={dismiss}
        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
        aria-label={tc("dismiss")}
      >
        <X className="h-4 w-4" />
      </button>

      <div className="pr-6">
        <p className="text-sm font-semibold">{t("title")}</p>
        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{t("subtitle")}</p>
        <InstallSteps platform={platform} />
      </div>
    </div>
  );
}
