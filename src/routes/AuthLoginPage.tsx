import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_ESI_SCOPES,
  ESI_SCOPE,
  parseScopePackIds,
  resolveScopesForPacks,
  SCOPE_PACKS,
  type ScopePackId,
} from '@/config/scopePacks';
import { Link, useAppRouter, useQueryParams } from '@/lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '@/lib/routeMetadata';
import { AuthService, type PendingReauthContext } from '@/services/AuthService';
import { logger } from '@/utils/logger';

export const metadata: RouteMetadata = {
  title: 'Login | Clone Bay (Unofficial)',
  description: 'Review EVE Online SSO scope packs and authorize a pilot directly with CCP.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthLoginPage() {
  useDocumentMetadata(metadata);
  const router = useAppRouter();
  const queryParams = useQueryParams();
  const [error, setError] = useState<string | null>(null);
  const [reauthContext, setReauthContext] = useState<PendingReauthContext | null>(null);
  const [selectedPacks, setSelectedPacks] = useState<ScopePackId[]>(() => {
    const requested = parseScopePackIds(queryParams.get('packs'));
    return requested.includes('core') ? requested : ['core', ...requested];
  });
  const [isLoadingContext, setIsLoadingContext] = useState(true);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const requestedCharId = queryParams.get('characterId')?.trim() || undefined;
  const requestedPacksFromUrl = parseScopePackIds(queryParams.get('packs'));

  useEffect(() => {
    let cancelled = false;

    async function initContext() {
      try {
        const pendingReauth = await AuthService.getPendingReauthContext();
        if (cancelled) return;
        if (pendingReauth) {
          setReauthContext(pendingReauth);
          setSelectedPacks(pendingReauth.grantedPacks);
        }
      } catch (err) {
        if (cancelled) return;
        logger.error('Failed to prepare login context', err);
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        if (!cancelled) {
          setIsLoadingContext(false);
        }
      }
    }

    void initContext();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleOptionalPack = (packId: ScopePackId) => {
    if (packId === 'core') return;
    setSelectedPacks((current) =>
      current.includes(packId) ? current.filter((id) => id !== packId) : [...current, packId]
    );
  };

  const launchSso = async (packsToRequest: ScopePackId[], forceReplace = false) => {
    if (isRedirecting) return;
    setError(null);
    setIsRedirecting(true);
    try {
      if (reauthContext) {
        await AuthService.startLogin({
          characterId: reauthContext.characterId,
          packs: packsToRequest,
          replaceScopes: true,
        });
      } else {
        await AuthService.startLogin({
          ...(requestedCharId ? { characterId: requestedCharId } : {}),
          packs: packsToRequest,
          ...(forceReplace ? { replaceScopes: true } : {}),
        });
      }
    } catch (err) {
      logger.error('Failed to start EVE SSO login', err);
      setIsRedirecting(false);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  };

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center py-6">
        <div
          role="alert"
          className="w-full max-w-lg border border-status-red/60 bg-panel p-6 space-y-4 rounded-none"
        >
          <h1 className="text-xl font-sans font-semibold text-status-red">
            Unable to Start EVE SSO Sign-In
          </h1>
          <p className="font-mono text-xs text-ink-primary break-words">{error}</p>
          <p className="font-sans text-xs text-ink-secondary leading-relaxed">
            Check your network connection or try again. Note that EVE Online daily downtime runs
            11:00 to 11:15 UTC and temporarily interrupts CCP SSO.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <Button
              variant="primary"
              onClick={() => void launchSso(selectedPacks, Boolean(reauthContext))}
            >
              Try Again
            </Button>
            <Button variant="secondary" onClick={() => router.push('/')}>
              Return to Fleet
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (isRedirecting || isLoadingContext) {
    return (
      <div className="flex flex-1 items-center justify-center" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3 font-mono">
          <div
            className="h-7 w-7 border-2 border-accent border-t-transparent motion-safe:animate-spin"
            aria-hidden="true"
          />
          <p className="text-xs uppercase tracking-wider text-ink-secondary">
            {isRedirecting ? 'Redirecting to EVE Online SSO…' : 'Preparing EVE SSO sign-in…'}
          </p>
        </div>
      </div>
    );
  }

  const selectedScopeCount = resolveScopesForPacks(selectedPacks).length;
  const hasOptionalSelected = selectedPacks.some((packId) => packId !== 'core');
  const isReauth = reauthContext !== null;
  const isPackUpgrade = !isReauth && Boolean(requestedCharId && requestedPacksFromUrl.length > 0);

  return (
    <div className="flex flex-1 items-center justify-center py-4">
      <section
        aria-labelledby="auth-preflight-heading"
        className="w-full max-w-xl border border-line bg-panel p-6 space-y-5 text-ink-primary font-sans rounded-none"
      >
        <div className="border-b border-line pb-3 space-y-1.5">
          <h1 id="auth-preflight-heading" className="text-xl font-semibold text-ink-primary">
            {isReauth
              ? `Re-authenticate ${reauthContext.characterName}`
              : isPackUpgrade
                ? 'Enable Optional Scope Pack'
                : 'Connect EVE Character'}
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            {isReauth
              ? 'Choose which scope packs to request from CCP. Uncheck optional packs to downgrade to Core Chores only.'
              : 'Review the exact EVE SSO scope packs before redirecting to CCP. Tokens stay in your browser IndexedDB.'}
          </p>
        </div>

        {isReauth && (
          <div className="border border-status-yellow/50 bg-status-yellow/10 p-3 rounded-sm text-xs text-ink-primary leading-relaxed">
            CCP keeps your last EVE account signed in. Click{' '}
            <strong className="font-semibold">Switch Account</strong> on CCP&apos;s screen if{' '}
            {reauthContext.characterName} is on a different account.
          </div>
        )}

        <fieldset className="space-y-2.5">
          <legend className="font-mono text-xs uppercase tracking-wider text-ink-secondary mb-2">
            OAuth Scope Packs
          </legend>
          {SCOPE_PACKS.map((pack) => {
            const checked = selectedPacks.includes(pack.id);
            const isCore = pack.id === 'core';
            const checkboxId = `auth-pack-${pack.id}`;
            const piNote = pack.scopeNotes?.[ESI_SCOPE.MANAGE_PLANETS];

            return (
              <div
                key={pack.id}
                className={`border p-3 rounded-sm transition-colors duration-150 ${
                  isCore
                    ? 'border-line bg-canvas'
                    : checked
                      ? 'border-accent/70 bg-canvas'
                      : 'border-line bg-canvas/60 hover:border-control'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={checked}
                    disabled={isCore}
                    onChange={() => toggleOptionalPack(pack.id)}
                    className="mt-1 h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={checkboxId}
                        className={`text-sm font-semibold text-ink-primary ${isCore ? '' : 'cursor-pointer'}`}
                      >
                        {pack.label}
                      </label>
                      <span className="font-mono text-[11px] uppercase text-ink-secondary">
                        {isCore
                          ? `Required (${pack.scopes.length} scopes)`
                          : `${pack.scopes.length} scopes`}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed">{pack.description}</p>
                    {piNote && (
                      <p className="border-l-2 border-status-yellow/70 pl-2.5 text-xs text-ink-secondary">
                        <code className="font-mono text-ink-primary">
                          {ESI_SCOPE.MANAGE_PLANETS}
                        </code>
                        : {piNote}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </fieldset>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 pt-3 border-t border-line">
          <Button variant="primary" onClick={() => void launchSso(selectedPacks)}>
            Continue to CCP ({selectedScopeCount} scopes)
          </Button>
          {isReauth && hasOptionalSelected && (
            <Button variant="secondary" onClick={() => void launchSso(['core'], true)}>
              Core Chores Only ({DEFAULT_ESI_SCOPES.length} scopes)
            </Button>
          )}
          <Button variant="ghost" onClick={() => router.push('/')} className="sm:ml-auto">
            Cancel
          </Button>
        </div>

        <div className="pt-1 text-xs text-ink-secondary">
          Want to inspect our browser-only security model first?{' '}
          <Link
            href="/trust"
            className="text-accent underline hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            Verify OpSec &amp; Scopes
          </Link>
          .
        </div>
      </section>
    </div>
  );
}
