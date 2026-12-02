"use client";

import "./globals.css";

import { useEffect } from "react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Last-resort error UI for errors thrown in the root layout. It replaces the
 * whole document, so it can't rely on the root layout's providers (i18n,
 * theme) and keeps its copy plain.
 */
export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <main role="alert" className="flex max-w-sm flex-col items-center gap-4 text-center">
          <p className="text-3xl" aria-hidden="true">
            ⚠️
          </p>
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="text-sm text-muted-foreground">
            An unexpected error occurred. Please try again.
            {error.digest && <span className="mt-1 block text-xs">Reference: {error.digest}</span>}
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
