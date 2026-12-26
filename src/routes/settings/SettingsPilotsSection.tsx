import React, { useState } from 'react';
import { CharacterPortrait } from '../../components/ui/CharacterPortrait';
import { requestConfirm } from '../../hooks/useConfirm';
import { toast } from '../../hooks/use-toast';
import { Link } from '../../lib/navigation';
import { CharacterService } from '../../services/CharacterService';
import { useBoundStore } from '../../store/useBoundStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { logger } from '../../utils/logger';

export const SettingsPilotsSection: React.FC = () => {
  const characters = useBoundStore((state) => state.characters);
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [togglingDemo, setTogglingDemo] = useState(false);

  const liveEntries = isMockMode ? [] : Object.entries(characters);

  const handleToggleDemo = async () => {
    if (togglingDemo) return;
    setTogglingDemo(true);
    try {
      await CharacterService.toggleMockMode(isMockMode);
    } catch (error) {
      logger.error('[Settings] Failed to toggle demo mode:', error);
      toast({
        type: 'error',
        title: 'Demo Mode Error',
        description: 'Could not switch demo mode right now.',
      });
    } finally {
      setTogglingDemo(false);
    }
  };

  const handleRemovePilot = async (charId: string, name: string) => {
    const confirmed = await requestConfirm({
      title: `Remove ${name}`,
      description:
        'Removes local EVE SSO tokens, cached ESI responses, per-pilot overrides, and logs for this character from this browser.',
      confirmLabel: 'Remove Pilot',
      cancelLabel: 'Cancel',
      variant: 'destructive',
    });
    if (!confirmed) return;
    setBusyId(charId);
    try {
      await CharacterService.removeAndReload(charId);
    } catch (error) {
      logger.error(`[Settings] Failed to remove character ${charId}:`, error);
      toast({
        type: 'error',
        title: 'Remove Failed',
        description: `Could not remove ${name}. Try again.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-labelledby="pilots-demo-heading" className="space-y-4 pt-8 border-t border-line/60">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="pilots-demo-heading" className="text-base font-semibold text-ink-primary">
            Connected Pilots &amp; Demo Mode
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage characters stored in this browser or test the live polling worker offline.
          </p>
        </div>
        <Link
          href="/auth/login"
          className="text-xs font-medium text-accent hover:text-accent-hover transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          + Connect Pilot
        </Link>
      </div>

      {liveEntries.length > 0 ? (
        <ul className="divide-y divide-line/50 border-t border-b border-line/60">
          {liveEntries.map(([charId, status]) => {
            const displayName = status.name || `Pilot ${charId}`;
            return (
              <li key={charId} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CharacterPortrait
                    characterId={charId}
                    characterName={displayName}
                    isMockMode={false}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-primary truncate">{displayName}</p>
                    <p className="text-xs text-ink-muted truncate">
                      {status.locationName || 'Unknown system'}
                      {status.shipTypeName ? ` · ${status.shipTypeName}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === charId}
                  onClick={() => {
                    void handleRemovePilot(charId, displayName);
                  }}
                  className="h-8 px-3 rounded-sm border border-line text-xs text-ink-secondary hover:border-status-red/60 hover:text-status-red transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                >
                  {busyId === charId ? 'Removing...' : 'Remove'}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="border-t border-b border-line/60 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-ink-primary">
              {isMockMode ? 'Live Demo Worker active' : 'No live EVE pilots connected'}
            </p>
            <p className="text-xs text-ink-secondary mt-0.5">
              {isMockMode
                ? 'Polling simulated fleet timers offline without touching live tokens.'
                : 'Overview currently shows an in-memory preview with zero storage writes.'}
            </p>
          </div>
          <button
            type="button"
            disabled={togglingDemo}
            onClick={() => {
              void handleToggleDemo();
            }}
            className="h-8 px-3 rounded-sm border border-control bg-panel text-xs text-ink-primary hover:border-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
          >
            {isMockMode ? 'Exit Demo Mode' : 'Start Demo Mode'}
          </button>
        </div>
      )}
    </section>
  );
};
