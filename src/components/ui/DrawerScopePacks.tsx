import React from 'react';
import { ESI_SCOPE, isPackGranted, SCOPE_PACKS } from '../../config/scopePacks';
import { Link } from '../../lib/navigation';

export interface DrawerScopePacksProps {
  characterId: string;
  grantedScopes: readonly string[] | undefined;
  isMockMode: boolean;
}

export const DrawerScopePacks: React.FC<DrawerScopePacksProps> = ({
  characterId,
  grantedScopes,
  isMockMode,
}) => {
  return (
    <section aria-label="OAuth scope packs" className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300">
          OAuth Scope Packs
        </h2>
        {isMockMode && (
          <span className="font-mono text-[11px] text-status-yellow">Demo: All Packs Active</span>
        )}
      </div>

      <div className="space-y-2">
        {SCOPE_PACKS.map((pack) => {
          const granted = isMockMode || isPackGranted(grantedScopes, pack.id);
          const unknownLegacy = !isMockMode && grantedScopes === undefined;
          const piNote = pack.scopeNotes?.[ESI_SCOPE.MANAGE_PLANETS];
          const upgradeHref = `/auth/login?characterId=${encodeURIComponent(characterId)}&packs=${pack.id}`;

          return (
            <div
              key={pack.id}
              className="border border-eve-border bg-eve-panel p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-sans text-xs font-semibold text-zinc-100">
                  {pack.label}
                </span>
                {granted ? (
                  <span className="border border-status-green/50 bg-status-green/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-status-green">
                    Enabled
                  </span>
                ) : unknownLegacy ? (
                  <span className="border border-eve-border bg-eve-void px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Pending Sync
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Locked
                    </span>
                    <Link
                      href={upgradeHref}
                      className="border border-status-cyan/60 bg-status-cyan/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-status-cyan hover:bg-status-cyan/20 transition-colors"
                    >
                      Enable Pack
                    </Link>
                  </div>
                )}
              </div>
              <p className="font-sans text-xs text-zinc-400">{pack.description}</p>
              {piNote && (
                <p className="border-l-2 border-status-yellow/60 pl-2 font-sans text-[11px] text-zinc-400">
                  <code className="font-mono text-zinc-300">{ESI_SCOPE.MANAGE_PLANETS}</code>: {piNote}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
