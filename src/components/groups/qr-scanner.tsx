"use client";

import { Camera, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { extractGroupPath } from "@/lib/group-link";

export function QrScannerButton() {
  const t = useTranslations("qrScanner");
  const [isScanning, setIsScanning] = useState(false);
  const close = useCallback(() => setIsScanning(false), []);

  if (isScanning) return <QrScannerOverlay onClose={close} />;

  return (
    <Button variant="outline" size="sm" onClick={() => setIsScanning(true)} className="gap-2">
      <Camera className="h-4 w-4" />
      {t("scanQR")}
    </Button>
  );
}

/** Full-screen camera view. The camera runs while it is mounted and opens the first group link. */
function QrScannerOverlay({ onClose }: { onClose: () => void }) {
  const t = useTranslations("qrScanner");
  const tc = useTranslations("common");
  const router = useRouter();
  const readerId = useId().replace(/:/g, "");
  const [hasCameraError, setHasCameraError] = useState(false);

  useEffect(() => {
    let isActive = true;
    let hasNavigated = false;
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;

    void (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (!isActive) return;
        scanner = new Html5Qrcode(readerId);
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          (decodedText) => {
            const path = extractGroupPath(decodedText);
            if (!path || hasNavigated) return;
            hasNavigated = true;
            toast.success(t("groupFound"));
            onClose();
            router.push(path);
          },
          () => {} // no code in this frame
        );
        // Closed while the camera was starting: the cleanup's stop() came too early.
        if (!isActive) await scanner.stop();
      } catch {
        if (isActive) setHasCameraError(true);
      }
    })();

    return () => {
      isActive = false;
      scanner?.stop().catch(() => {}); // throws if the camera never started
    };
  }, [readerId, onClose, router, t]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="font-semibold">{t("scanTitle")}</h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label={tc("close")}>
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center p-4">
        <div id={readerId} className="w-full max-w-sm overflow-hidden rounded-lg" />
        {hasCameraError && <p className="mt-4 text-sm text-destructive">{t("cameraError")}</p>}
        <p className="mt-4 text-sm text-muted-foreground">{t("scanHint")}</p>
      </div>
    </div>
  );
}
