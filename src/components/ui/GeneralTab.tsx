import { ESI_SCOPE, isPackGranted, SCOPE_PACKS } from '../../config/scopePacks';
import { Link } from '../../lib/navigation';

interface GeneralTabProps {
  characterId?: string;
  grantedScopes?: readonly string[] | undefined;
}

export function GeneralTab({ characterId, grantedScopes }: GeneralTabProps) {
  return (
    <div className="space-y-4">
      <h3 className="mb-4 border-b border-zinc-800 pb-2 text-amber-500 uppercase tracking-widest">
        General Configuration
      </h3>
      <p className="text-sm text-zinc-500">
        Configure core identity settings and opt-in EVE SSO scope packs for this character.
      </p>

      <div className="space-y-3 pt-2">
        <h4 className="text-xs font-bold uppercase tracking-widest text-zinc-300">
          OAuth Scope Packs
        </h4>
        {SCOPE_PACKS.map((pack) => {
          const granted = isPackGranted(grantedScopes, pack.id);
          const piNote = pack.scopeNotes?.[ESI_SCOPE.MANAGE_PLANETS];
          const addScopesHref = characterId
            ? `/auth/login?characterId=${encodeURIComponent(characterId)}&packs=${pack.id}`
            : `/auth/login?packs=${pack.id}`;

          return (
            <div
              key={pack.id}
              className="border border-eve-border bg-eve-panel p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-zinc-100 uppercase tracking-wider">
                  {pack.label}
                </span>
                {granted ? (
                  <span className="border border-status-green/50 bg-status-green/10 px-2 py-0.5 text-[11px] uppercase tracking-wider text-status-green">
                    Enabled
                  </span>
                ) : (
                  <Link
                    href={addScopesHref}
                    className="border border-status-cyan/60 bg-status-cyan/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-status-cyan hover:bg-status-cyan/20 transition-colors"
                  >
                    Add Scopes
                  </Link>
                )}
              </div>
              <p className="text-xs text-zinc-400">{pack.description}</p>
              {piNote && (
                <p className="border-l-2 border-status-yellow/60 pl-2 text-[11px] text-zinc-400">
                  <code className="text-zinc-300">{ESI_SCOPE.MANAGE_PLANETS}</code>: {piNote}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
