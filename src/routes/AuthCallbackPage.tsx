import { Suspense, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useAppRouter, useQueryParams } from '@/lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '@/lib/routeMetadata';
import { AuthService } from '@/services/AuthService';
import { logger } from '@/utils/logger';

export const metadata: RouteMetadata = {
  title: 'Authorizing | Clone Bay (Unofficial)',
  description: 'Completing EVE SSO PKCE authorization.',
  robots: {
    index: false,
    follow: false,
  },
};

function CallbackLogic() {
  const router = useAppRouter();
  const searchParams = useQueryParams();
  const [error, setError] = useState<string | null>(null);
  const hasProcessedRef = useRef(false);

  useEffect(() => {
    if (hasProcessedRef.current) {
      return;
    }
    hasProcessedRef.current = true;

    async function processCallback() {
      const code = searchParams.get('code');
      const state = searchParams.get('state');
      const oauthError = searchParams.get('error');
      const errorDescription = searchParams.get('error_description');

      await AuthService.handleCallback(code, state, oauthError, errorDescription);
      router.replace('/');
    }

    processCallback().catch((err: unknown) => {
      logger.error('SSO Callback Critical Error', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    });
  }, [router, searchParams]);

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center py-6">
        <div
          role="alert"
          className="w-full max-w-lg border border-status-red/60 bg-panel p-6 space-y-4 rounded-none"
        >
          <h1 className="text-xl font-sans font-semibold text-status-red">
            Authentication Failed
          </h1>
          <p className="font-mono text-xs text-ink-primary break-words">{error}</p>
          <p className="font-sans text-xs text-ink-secondary leading-relaxed">
            Start a fresh sign-in from Clone Bay so a new PKCE challenge is generated. If CCP SSO is
            unreachable, check whether EVE Online daily downtime (11:00 to 11:15 UTC) is underway.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <Button variant="primary" onClick={() => router.replace('/auth/login')}>
              Try Again
            </Button>
            <Button variant="secondary" onClick={() => router.replace('/')}>
              Return to Fleet
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-3 font-mono"
      role="status"
      aria-live="polite"
    >
      <div
        className="h-7 w-7 border-2 border-accent border-t-transparent motion-safe:animate-spin"
        aria-hidden="true"
      />
      <p className="text-xs uppercase tracking-wider text-ink-secondary">
        Completing EVE SSO sign-in…
      </p>
    </div>
  );
}

export default function AuthCallbackPage() {
  useDocumentMetadata(metadata);

  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center font-mono text-xs text-ink-secondary">
          <p>Completing EVE SSO sign-in…</p>
        </div>
      }
    >
      <CallbackLogic />
    </Suspense>
  );
}
