import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_ESI_SCOPES,
  ESI_SCOPE,
  resolveScopesForPacks,
  SCOPE_PACKS,
  type ScopePackId,
} from '@/config/scopePacks';
import { useAppRouter } from '@/lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '@/lib/routeMetadata';
import { AuthService, type PendingReauthContext } from '@/services/AuthService';
import { logger } from '@/utils/logger';

export const metadata: RouteMetadata = {
  title: 'Login | Clone Bay (Unofficial)',
  description: 'Redirecting to official CCP EVE Online SSO.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthLoginPage() {
  useDocumentMetadata(metadata);
  const router = useAppRouter();
  const [error, setError] = useState<string | null>(null);
  const [reauthContext, setReauthContext] = useState<PendingReauthContext | null>(null);
  const [selectedPacks, setSelectedPacks] = useState<ScopePackId[]>(['core']);
  const [isRedirecting, setIsRedirecting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function initLogin() {
      try {
        const pendingReauth = await AuthService.getPendingReauthContext();
        if (cancelled) return;
        if (pendingReauth) {
          setReauthContext(pendingReauth);
          setSelectedPacks(pendingReauth.grantedPacks);
          return;
        }
        await AuthService.startLogin();
      } catch (err) {
        if (cancelled) return;
        logger.error('Failed to start login', err);
        setError(err instanceof Error ? err.message : 'Unknown error');
      }
    }

    void initLogin();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const toggleOptionalPack = (packId: ScopePackId) => {
    if (packId === 'core') return;
    setSelectedPacks((current) =>
      current.includes(packId)
        ? current.filter((id) => id !== packId)
        : [...current, packId]
    );
  };

  const launchReauth = async (packsToRequest: ScopePackId[]) => {
    if (!reauthContext || isRedirecting) return;
    setIsRedirecting(true);
    try {
      await AuthService.startLogin({
        characterId: reauthContext.characterId,
        packs: packsToRequest,
        replaceScopes: true,
      });
    } catch (err) {
      logger.error('Failed to start re-authentication', err);
      setIsRedirecting(false);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  };

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-status-red">
        <h2 className="mb-4 text-2xl font-sans font-bold uppercase tracking-wider border-b border-status-red pb-2">
          Login Sequence Aborted
        </h2>
        <p className="max-w-md text-center font-mono text-sm mb-6">{error}</p>
        <Button
          onClick={() => router.push('/')}
          variant="destructive"
          className="px-6 py-2 uppercase tracking-widest text-sm"
        >
          Return to Terminal
        </Button>
      </div>
    );
  }

  if (reauthContext && !isRedirecting) {
    const selectedScopeCount = resolveScopesForPacks(selectedPacks).length;
    const hasOptionalSelected = selectedPacks.some((packId) => packId !== 'core');

    return (
      <div className="flex flex-1 items-center justify-center py-6">
        <section
          aria-labelledby="reauth-heading"
          className="w-full max-w-xl border border-eve-border bg-eve-panel p-6 space-y-5 text-zinc-200 font-sans"
        >
          <div className="border-b border-eve-border pb-3 space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-widest text-status-yellow">
              EVE SSO Re-Authentication
            </p>
            <h2 id="reauth-heading" className="text-xl font-semibold text-zinc-100">
              Re-authenticate {reauthContext.characterName}
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Choose which scope packs to request from CCP. Uncheck optional packs to downgrade to
              Core Chores only.
            </p>
          </div>

          <div className="border border-status-yellow/40 bg-status-yellow/10 p-3 text-xs text-zinc-300 leading-relaxed">
            CCP keeps your last EVE account signed in. Click{' '}
            <span className="font-semibold text-zinc-100">Switch Account</span> on CCP&apos;s screen
            if {reauthContext.characterName} is on a different account.
          </div>

          <fieldset className="space-y-2.5">
            <legend className="font-mono text-xs uppercase tracking-wider text-zinc-300 mb-2">
              OAuth Scope Packs
            </legend>
            {SCOPE_PACKS.map((pack) => {
              const checked = selectedPacks.includes(pack.id);
              const isCore = pack.id === 'core';
              const checkboxId = `reauth-pack-${pack.id}`;
              const piNote = pack.scopeNotes?.[ESI_SCOPE.MANAGE_PLANETS];

              return (
                <label
                  key={pack.id}
                  htmlFor={checkboxId}
                  className={`block border p-3 transition-colors ${
                    isCore
                      ? 'border-eve-border bg-eve-void cursor-default'
                      : checked
                        ? 'border-status-cyan/60 bg-eve-void cursor-pointer'
                        : 'border-eve-border bg-eve-void/60 hover:border-zinc-600 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={checked}
                      disabled={isCore}
                      onChange={() => toggleOptionalPack(pack.id)}
                      className="mt-0.5 h-4 w-4 accent-cyan-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-100">{pack.label}</span>
                        <span className="font-mono text-[11px] uppercase text-zinc-400">
                          {isCore ? `Required (${pack.scopes.length} scopes)` : `${pack.scopes.length} scopes`}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{pack.description}</p>
                      {piNote && (
                        <p className="border-l-2 border-status-yellow/60 pl-2 text-[11px] text-zinc-400">
                          <code className="font-mono text-zinc-300">{ESI_SCOPE.MANAGE_PLANETS}</code>: {piNote}
                        </p>
                      )}
                    </div>
                  </div>
                </label>
              );
            })}
          </fieldset>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 pt-2 border-t border-eve-border">
            <Button
              type="button"
              variant="success"
              onClick={() => void launchReauth(selectedPacks)}
              className="px-4 py-2 text-xs font-semibold"
            >
              Continue to CCP ({selectedScopeCount} scopes)
            </Button>
            {hasOptionalSelected && (
              <Button
                type="button"
                variant="default"
                onClick={() => void launchReauth(['core'])}
                className="px-4 py-2 text-xs font-semibold"
              >
                Core Chores Only ({DEFAULT_ESI_SCOPES.length} scopes)
              </Button>
            )}
            <Button
              type="button"
              variant="default"
              onClick={() => router.push('/')}
              className="sm:ml-auto px-4 py-2 text-xs"
            >
              Cancel
            </Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="flex flex-col items-center font-mono">
        <div className="mb-4 h-8 w-8 animate-spin rounded-none border-t-2 border-l-2 border-status-yellow"></div>
        <p className="uppercase tracking-widest text-sm text-status-yellow">
          Establishing Neural Link...
        </p>
      </div>
    </div>
  );
}
