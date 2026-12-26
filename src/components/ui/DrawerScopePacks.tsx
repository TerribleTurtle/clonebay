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

function ScopePackRow({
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
    <div className="py-3 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans text-xs font-semibold text-ink-primary">{pack.label}</span>
        {granted ? (
          <span className="font-sans text-[11px] font-medium text-status-green">Enabled</span>
        ) : unknownLegacy ? (
          <span className="font-sans text-[11px] text-ink-muted">Pending sync</span>
        ) : isMockMode ? (
          <span className="font-sans text-[11px] text-ink-muted">Demo simulated</span>
        ) : (
          <div className="flex items-center gap-2.5">
            <span className="font-sans text-[11px] text-ink-muted">Locked</span>
            <Link
              href={upgradeHref}
              className="h-7 px-2.5 inline-flex items-center border border-accent bg-accent-tint rounded-sm font-sans text-xs font-medium text-accent hover:bg-accent/20 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Enable Pack
            </Link>
          </div>
        )}
      </div>
      <p className="font-sans text-xs text-ink-secondary leading-relaxed text-pretty">
        {pack.description}
      </p>
      {piNote && (
        <p className="font-sans text-[11px] text-ink-muted leading-relaxed text-pretty">
          <code className="font-mono text-ink-secondary">{ESI_SCOPE.MANAGE_PLANETS}</code>:{' '}
          {piNote}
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
    <section aria-label="OAuth scope packs" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-sans text-xs font-medium text-ink-secondary">OAuth Scope Packs</h3>
        {isMockMode && (
          <span className="font-sans text-[11px] text-accent">Simulated in Demo</span>
        )}
      </div>

      {isMockMode && (
        <p className="font-sans text-xs text-ink-secondary leading-relaxed text-pretty">
          Demo fleet runs offline with simulated telemetry. Connect a live EVE pilot to authorize
          real CCP scope packs.
        </p>
      )}

      {lockedPacks.length > 0 && (
        <div className="space-y-1">
          <p className="font-sans text-[11px] font-medium text-ink-muted">
            Available optional packs ({lockedPacks.length})
          </p>
          <div className="divide-y divide-line/50 border-t border-b border-line/60">
            {lockedPacks.map((pack) => (
              <ScopePackRow
                key={pack.id}
                pack={pack}
                characterId={characterId}
                granted={false}
                unknownLegacy={false}
                isMockMode={isMockMode}
              />
            ))}
          </div>
        </div>
      )}

      <details open={lockedPacks.length === 0} className="space-y-1">
        <summary className="py-1 cursor-pointer font-sans text-xs font-medium text-ink-secondary hover:text-ink-primary select-none rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {unknownLegacy
            ? `Scope packs (${grantedPacks.length})`
            : `Granted scope packs (${grantedPacks.length})`}
        </summary>
        <div className="divide-y divide-line/50 border-t border-b border-line/60">
          {grantedPacks.map((pack) => (
            <ScopePackRow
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
