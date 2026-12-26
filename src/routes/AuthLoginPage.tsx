import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { CharacterPortrait } from '@/components/ui/CharacterPortrait';
import {
  DEFAULT_ESI_SCOPES,
  ESI_SCOPE,
  parseScopePackIds,
  resolveScopesForPacks,
  SCOPE_PACKS,
  type ScopePackId,
} from '@/config/scopePacks';
import { requestConfirm } from '@/hooks/useConfirm';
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

function mergePackSelection(
  grantedPacks: readonly ScopePackId[],
  requestedPacks: readonly ScopePackId[]
): ScopePackId[] {
  const unique = new Set<ScopePackId>(['core', ...grantedPacks, ...requestedPacks]);
  return Array.from(unique);
}

export default function AuthLoginPage() {
  useDocumentMetadata(metadata);
  const router = useAppRouter();
  const queryParams = useQueryParams();
  const [error, setError] = useState<string | null>(null);
  const [isStorageError, setIsStorageError] = useState(false);
  const [isResettingStorage, setIsResettingStorage] = useState(false);
  const [contextReloadKey, setContextReloadKey] = useState(0);
  const [targetContext, setTargetContext] = useState<PendingReauthContext | null>(null);
  const [selectedPacks, setSelectedPacks] = useState<ScopePackId[]>(() => {
    const requested = parseScopePackIds(queryParams.get('packs'));
    return requested.includes('core') ? requested : ['core', ...requested];
  });
  const [isLoadingContext, setIsLoadingContext] = useState(true);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const requestedCharId = queryParams.get('characterId')?.trim() || undefined;
  const requestedPacksRaw = queryParams.get('packs');
  const requestedPacksFromUrl = parseScopePackIds(requestedPacksRaw);
  const hasRequestedPacks = requestedPacksFromUrl.length > 0;

  useEffect(() => {
    let cancelled = false;

    async function initContext() {
      try {
        const target = await AuthService.getTargetCharacterContext(requestedCharId);
        if (cancelled) return;
        if (target) {
          setTargetContext(target);
          setSelectedPacks(
            mergePackSelection(target.grantedPacks, parseScopePackIds(requestedPacksRaw))
          );
        } else {
          setTargetContext(null);
          setSelectedPacks(mergePackSelection([], parseScopePackIds(requestedPacksRaw)));
        }
      } catch (err) {
        if (cancelled) return;
        logger.error('Failed to prepare login context', err);
        setIsStorageError(AuthService.isStorageError(err));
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
  }, [requestedCharId, requestedPacksRaw, contextReloadKey]);

  const toggleOptionalPack = (packId: ScopePackId) => {
    if (packId === 'core') return;
    setSelectedPacks((current) =>
      current.includes(packId) ? current.filter((id) => id !== packId) : [...current, packId]
    );
  };

  const launchSso = async (packsToRequest: ScopePackId[], forceReplace = false) => {
    if (isRedirecting) return;
    setError(null);
    setIsStorageError(false);
    setIsRedirecting(true);
    try {
      if (targetContext) {
        const grantedSet = new Set(targetContext.grantedPacks);
        const packsChanged =
          packsToRequest.length !== grantedSet.size ||
          packsToRequest.some((packId) => !grantedSet.has(packId));
        await AuthService.startLogin({
          characterId: targetContext.characterId,
          packs: packsToRequest,
          replaceScopes: true,
          isScopeUpdate: hasRequestedPacks || packsChanged,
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
      setIsStorageError(AuthService.isStorageError(err));
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  };

  const handleResetAuthStorage = async () => {
    if (isResettingStorage) return;
    const confirmed = await requestConfirm({
      title: 'Reset Corrupted Auth Storage',
      description:
        'This clears all stored EVE OAuth tokens and cached ESI game data from this browser so you can sign in again. You will need to re-authenticate your pilots with CCP.',
      confirmLabel: 'Reset Auth Storage',
      cancelLabel: 'Cancel',
      variant: 'destructive',
    });
    if (!confirmed) return;

    setIsResettingStorage(true);
    try {
      await AuthService.resetCorruptedAuthStorage();
      setError(null);
      setIsStorageError(false);
      setTargetContext(null);
      setIsLoadingContext(true);
      setContextReloadKey((prev) => prev + 1);
    } catch (err) {
      logger.error('Failed to reset corrupted auth storage', err);
      setIsStorageError(AuthService.isStorageError(err));
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setIsResettingStorage(false);
    }
  };

  if (error) {
    return (
      <div className="w-full max-w-lg mx-auto py-8">
        <div
          role="alert"
          className="border border-status-red/50 bg-panel p-6 space-y-4 rounded-none"
        >
          <h1 className="text-xl font-sans font-semibold text-status-red">
            Unable to Start EVE SSO Sign-In
          </h1>
          <p className="font-mono text-xs text-ink-primary break-words">{error}</p>
          <p className="font-sans text-xs text-ink-secondary leading-relaxed text-pretty">
            {isStorageError
              ? 'Local browser auth storage appears corrupted or unreadable. Resetting auth storage clears stored EVE tokens so you can reconnect your pilots cleanly.'
              : 'Check your connection or try again. EVE Online daily downtime runs 11:00 to 11:15 UTC and briefly interrupts CCP sign-in.'}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {isStorageError && (
              <Button
                variant="destructive"
                loading={isResettingStorage}
                onClick={() => void handleResetAuthStorage()}
              >
                Reset Corrupted Auth Storage
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() => void launchSso(selectedPacks, Boolean(targetContext))}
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
      <div className="py-16 flex items-center justify-center" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3 font-sans">
          <div
            className="h-6 w-6 border-2 border-accent border-t-transparent rounded-none motion-safe:animate-spin"
            aria-hidden="true"
          />
          <p className="text-xs text-ink-secondary">
            {isRedirecting ? 'Redirecting to EVE Online SSO…' : 'Preparing EVE SSO sign-in…'}
          </p>
        </div>
      </div>
    );
  }

  const selectedScopeCount = resolveScopesForPacks(selectedPacks).length;
  const hasOptionalSelected = selectedPacks.some((packId) => packId !== 'core');
  const isReauth = targetContext !== null && !hasRequestedPacks;
  const isPackUpgrade = targetContext !== null && hasRequestedPacks;

  return (
    <div className="w-full max-w-xl mx-auto py-2 space-y-6 text-ink-primary font-sans">
      <header className="border-b border-line/70 pb-4 space-y-1.5">
        <h1
          id="auth-preflight-heading"
          className="text-2xl font-semibold tracking-tight text-ink-primary"
        >
          {isReauth
            ? `Re-authenticate ${targetContext.characterName}`
            : isPackUpgrade
              ? `Update Scopes for ${targetContext.characterName}`
              : hasRequestedPacks && requestedCharId
                ? 'Enable Optional Scope Pack'
                : 'Connect EVE Character'}
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">
          {targetContext
            ? 'Check or uncheck scope packs below before authorizing with CCP.'
            : 'Sign in directly with CCP. Your OAuth tokens stay strictly in this browser.'}
        </p>
      </header>

      {targetContext && (
        <section
          aria-label="Target EVE character"
          className="border border-accent/60 bg-panel p-4 rounded-none space-y-3"
        >
          <div className="flex items-center gap-3.5">
            <CharacterPortrait
              characterId={targetContext.characterId}
              characterName={targetContext.characterName}
              isMockMode={false}
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-xs text-ink-muted">
                {isPackUpgrade ? 'Changing scopes for' : 'Re-authenticating'}
              </p>
              <p className="text-base font-semibold text-ink-primary truncate">
                {targetContext.characterName}
              </p>
            </div>
          </div>
          <p className="text-xs text-status-yellow leading-relaxed text-pretty border-t border-line/60 pt-2.5">
            Select <strong className="font-semibold">{targetContext.characterName}</strong> on
            CCP&apos;s screen. Click <strong className="font-semibold">Switch Account</strong> if
            this pilot is on a different EVE account.
          </p>
        </section>
      )}

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-ink-primary">Choose scope packs</legend>
        <div className="space-y-2.5">
          {SCOPE_PACKS.map((pack) => {
            const checked = selectedPacks.includes(pack.id);
            const isCore = pack.id === 'core';
            const checkboxId = `auth-pack-${pack.id}`;
            const piNote = pack.scopeNotes?.[ESI_SCOPE.MANAGE_PLANETS];

            return (
              <div
                key={pack.id}
                className={`border p-4 rounded-none transition-colors duration-150 ${
                  isCore
                    ? 'border-line/70 bg-panel'
                    : checked
                      ? 'border-accent/70 bg-panel'
                      : 'border-line/70 bg-panel/50 hover:border-control'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={checked}
                    disabled={isCore}
                    onChange={() => toggleOptionalPack(pack.id)}
                    className={`mt-0.5 h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${isCore ? '' : 'cursor-pointer'}`}
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <label
                        htmlFor={checkboxId}
                        className={`text-sm font-semibold text-ink-primary ${isCore ? '' : 'cursor-pointer'}`}
                      >
                        {pack.label}
                      </label>
                      <span className="font-mono text-xs text-ink-muted">
                        {isCore
                          ? `Required · ${pack.scopes.length} scopes`
                          : `Optional · ${pack.scopes.length} scopes`}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed text-pretty">
                      {pack.description}
                    </p>
                    {piNote && (
                      <p className="text-xs text-ink-muted leading-relaxed text-pretty">
                        <code className="font-mono text-ink-secondary">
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
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-line/60">
        <Button variant="primary" onClick={() => void launchSso(selectedPacks)}>
          Continue to CCP ({selectedScopeCount} scopes)
        </Button>
        {targetContext && hasOptionalSelected && (
          <Button variant="secondary" onClick={() => void launchSso(['core'], true)}>
            Core Chores Only ({DEFAULT_ESI_SCOPES.length} scopes)
          </Button>
        )}
        <Button variant="ghost" onClick={() => router.push('/')} className="sm:ml-auto">
          Cancel
        </Button>
      </div>

      <p className="text-xs text-ink-muted">
        Want to verify our browser-only security model first?{' '}
        <Link
          href="/trust"
          className="text-accent hover:text-accent-hover underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          Verify OpSec &amp; Scopes
        </Link>
        .
      </p>
    </div>
  );
}
