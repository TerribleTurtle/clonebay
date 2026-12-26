import React from 'react';
import {
  ESI_SCOPE,
  isPackGranted,
  SCOPE_PACKS,
  type ScopePackDefinition,
} from '../../config/scopePacks';
import { Link } from '../../lib/navigation';

export interface DrawerScopePacksProps {
  characterId: string;
  grantedScopes: readonly string[] | undefined;
  isMockMode: boolean;
}

function ScopePackCard({
  pack,
  characterId,
  granted,
  unknownLegacy,
  isMockMode,
}: {
  pack: ScopePackDefinition;
  characterId: string;
  granted: boolean;
  unknownLegacy: boolean;
  isMockMode: boolean;
}) {
  const piNote = pack.scopeNotes?.[ESI_SCOPE.MANAGE_PLANETS];
  const upgradeHref = `/auth/login?characterId=${encodeURIComponent(characterId)}&packs=${pack.id}`;

  return (
    <div className="border border-line bg-panel p-3 space-y-1.5 rounded-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans text-xs font-semibold text-ink-primary">{pack.label}</span>
        {granted ? (
          <span className="border border-status-green/50 bg-status-green/10 px-2 py-0.5 rounded-sm font-mono text-[10px] uppercase tracking-wider text-status-green">
            Enabled
          </span>
        ) : unknownLegacy ? (
          <span className="border border-line bg-canvas px-2 py-0.5 rounded-sm font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
            Pending Sync
          </span>
        ) : isMockMode ? (
          <span className="border border-line bg-canvas px-2 py-0.5 rounded-sm font-mono text-[10px] uppercase tracking-wider text-ink-muted">
            Demo Simulated
          </span>
        ) : (
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Locked
            </span>
            <Link
              href={upgradeHref}
              className="border border-accent bg-accent-tint px-2.5 py-1 rounded-sm font-mono text-[10px] font-semibold uppercase tracking-wider text-accent hover:bg-accent/20 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Enable Pack
            </Link>
          </div>
        )}
      </div>
      <p className="font-sans text-xs text-ink-secondary leading-relaxed">{pack.description}</p>
      {piNote && (
        <p className="border-l-2 border-status-yellow/70 pl-2 font-sans text-[11px] text-ink-secondary">
          <code className="font-mono text-ink-primary">{ESI_SCOPE.MANAGE_PLANETS}</code>: {piNote}
        </p>
      )}
    </div>
  );
}

export const DrawerScopePacks: React.FC<DrawerScopePacksProps> = ({
  characterId,
  grantedScopes,
  isMockMode,
}) => {
  const unknownLegacy = !isMockMode && grantedScopes === undefined;
  const lockedPacks = SCOPE_PACKS.filter(
    (pack) => !isMockMode && !unknownLegacy && !isPackGranted(grantedScopes, pack.id)
  );
  const grantedPacks = SCOPE_PACKS.filter(
    (pack) => isMockMode || unknownLegacy || isPackGranted(grantedScopes, pack.id)
  );

  return (
    <section aria-label="OAuth scope packs" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
        <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
          OAuth Scope Packs
        </h3>
        {isMockMode && (
          <span className="font-mono text-[11px] text-accent">
            Demo Mode: All Packs Simulated
          </span>
        )}
      </div>

      {isMockMode && (
        <p className="font-sans text-xs text-ink-secondary border border-line bg-panel p-3 rounded-sm">
          Demo Fleet runs completely offline with simulated telemetry. Connect a live EVE character
          to authorize real CCP OAuth scope packs.
        </p>
      )}

      {lockedPacks.length > 0 && (
        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Available Optional Packs ({lockedPacks.length})
          </p>
          {lockedPacks.map((pack) => (
            <ScopePackCard
              key={pack.id}
              pack={pack}
              characterId={characterId}
              granted={false}
              unknownLegacy={false}
              isMockMode={isMockMode}
            />
          ))}
        </div>
      )}

      <details open={lockedPacks.length === 0} className="space-y-2">
        <summary className="min-h-[36px] inline-flex items-center cursor-pointer font-mono text-[11px] uppercase tracking-wider text-ink-secondary hover:text-ink-primary select-none rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {unknownLegacy
            ? `Scope Packs (${grantedPacks.length})`
            : `Granted Scope Packs (${grantedPacks.length})`}
        </summary>
        <div className="space-y-2 pt-1">
          {grantedPacks.map((pack) => (
            <ScopePackCard
              key={pack.id}
              pack={pack}
              characterId={characterId}
              granted={!unknownLegacy}
              unknownLegacy={unknownLegacy}
              isMockMode={isMockMode}
            />
          ))}
        </div>
      </details>
    </section>
  );
};
