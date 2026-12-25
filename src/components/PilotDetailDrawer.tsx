import React, { useEffect, useId, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCharacterPresenter } from '../hooks/useCharacterPresenter';
import { useNowMs } from '../hooks/useNowMs';
import { Link } from '../lib/navigation';
import { useBoundStore } from '../store/useBoundStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { CharacterPortrait } from './ui/CharacterPortrait';
import { DrawerScopePacks } from './ui/DrawerScopePacks';
import { DrawerTimersSection } from './ui/DrawerTimersSection';

export interface PilotDetailDrawerProps {
  characterId: string | null;
  onClose: () => void;
}

export const PilotDetailDrawer: React.FC<PilotDetailDrawerProps> = ({
  characterId,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const headingId = useId();
  const isOpen = characterId !== null;
  const nowMs = useNowMs(isOpen);

  const status = useBoundStore(
    useShallow((state) => (characterId ? state.characters[characterId] : undefined))
  );
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const presenter = useCharacterPresenter(status, characterId ?? '', nowMs);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && presenter) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen, presenter]);

  if (!characterId || !presenter || !status) {
    return <dialog ref={dialogRef} className="hidden" aria-hidden="true" />;
  }

  const isPointerOutside = (event: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  const { timers, metrics, alerts } = presenter;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={onClose}
      onPointerDown={(event) => {
        pressedOutsideRef.current = isPointerOutside(event);
      }}
      onPointerUp={(event) => {
        if (pressedOutsideRef.current && isPointerOutside(event)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-xl bg-eve-void border-l border-eve-border p-0 text-zinc-100 open:flex open:flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-eve-border bg-eve-panel p-4">
        <div className="flex items-center gap-3 min-w-0">
          <CharacterPortrait
            characterId={characterId}
            characterName={presenter.displayName}
            isMockMode={isMockMode}
          />
          <div className="min-w-0 space-y-1">
            <h1 id={headingId} className="font-sans text-lg font-semibold text-zinc-100 truncate">
              {presenter.displayName}
            </h1>
            <p className="font-mono text-xs text-eve-cryo truncate">{presenter.locationText}</p>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
              <span className="text-zinc-400">
                ISK: <span className="text-status-yellow font-semibold">{presenter.isk}</span>
              </span>
              <span className="text-zinc-400">
                SP: <span className="text-status-green font-semibold">{presenter.totalSp}</span>
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close pilot details"
          className="border border-eve-border bg-eve-void px-2.5 py-1.5 font-mono text-xs text-zinc-400 hover:border-status-red/60 hover:text-status-red transition-colors min-h-[36px] min-w-[36px]"
        >
          [X]
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 font-mono text-xs tabular-nums">
        {presenter.authExpired && (
          <div
            role="alert"
            className="border border-status-yellow/60 bg-status-yellow/10 p-3 flex items-center justify-between gap-3"
          >
            <div>
              <p className="font-semibold uppercase text-status-yellow">OAuth Session Expired</p>
              <p className="font-sans text-xs text-zinc-300">
                Re-authenticate this pilot to resume live ESI polling.
              </p>
            </div>
            <Link
              href={`/auth/login?characterId=${encodeURIComponent(characterId)}`}
              className="shrink-0 border border-status-yellow bg-status-yellow/20 px-3 py-1.5 text-status-yellow font-semibold uppercase"
            >
              Re-Auth
            </Link>
          </div>
        )}

        <DrawerTimersSection
          status={status}
          activeSkillFinishAt={timers.activeSkillFinishAt}
          queueFinishAt={timers.queueFinishAt}
          piTimers={timers.piTimers}
          indyTimers={timers.indyTimers}
          piAlerts={alerts.pi}
          indyAlerts={alerts.indy}
          nowMs={nowMs}
        />

        <section aria-label="Ship, clones, and comms summary" className="grid grid-cols-2 gap-2">
          <div className="border border-eve-border bg-eve-panel p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">Active Ship</p>
            <p className="font-sans text-xs text-zinc-100 truncate mt-0.5">{metrics.activeShip}</p>
          </div>
          <div className="border border-eve-border bg-eve-panel p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">Jump Fatigue</p>
            <p className="text-xs text-zinc-100 mt-0.5">{metrics.fatigueTimer}</p>
          </div>
          <div className="border border-eve-border bg-eve-panel p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">Jump Clones</p>
            <p className="text-xs text-zinc-100 mt-0.5">
              {metrics.clonesCount} / {metrics.maxClones}
            </p>
          </div>
          <div className="border border-eve-border bg-eve-panel p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">Orders / Mail</p>
            <p className="text-xs text-zinc-100 mt-0.5">
              {metrics.activeOrders} orders · {metrics.unreadMail} unread
            </p>
          </div>
        </section>

        <DrawerScopePacks
          characterId={characterId}
          grantedScopes={presenter.grantedScopes}
          isMockMode={isMockMode}
        />
      </div>
    </dialog>
  );
};
