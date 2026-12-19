"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { logger } from "@/utils/logger";
import { Button } from "@/components/ui/Button";
import { AuthService } from "@/services/AuthService";

function CallbackLogic() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const hasProcessedRef = useRef(false);

  useEffect(() => {
    if (hasProcessedRef.current) {
      return;
    }
    hasProcessedRef.current = true;

    async function processCallback() {
      const code = searchParams.get("code");
      const state = searchParams.get("state");
      const oauthError = searchParams.get("error");
      const errorDescription = searchParams.get("error_description");

      await AuthService.handleCallback(code, state, oauthError, errorDescription);
      router.replace("/");
    }

    processCallback().catch((err: unknown) => {
      logger.error("SSO Callback Critical Error", err);
      setError(err instanceof Error ? err.message : "Unknown error");
    });
  }, [router, searchParams]);

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-status-red">
        <h1 className="mb-4 text-2xl font-display font-bold uppercase tracking-widest border-b border-status-red pb-2">Authentication Failed</h1>
        <p className="max-w-md text-center font-mono text-sm mb-6">{error}</p>
        <Button
          onClick={() => router.replace("/")}
          variant="destructive"
          className="px-6 py-2 uppercase tracking-widest text-sm"
        >
          Return to Terminal
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center font-mono">
      <div className="mb-4 h-8 w-8 animate-spin rounded-none border-t-2 border-l-2 border-status-cyan"></div>
      <p className="uppercase tracking-widest text-sm text-status-cyan">Verifying Authorization Protocols...</p>
    </div>
  );
}

export default function CallbackPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center"><p>Loading...</p></div>}>
      <CallbackLogic />
    </Suspense>
  );
}
