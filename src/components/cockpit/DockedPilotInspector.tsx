import React, { useEffect, useId, useRef } from 'react';
import { PilotInspectorBody } from './PilotInspectorBody';
import { useCockpit } from './useCockpit';

const DESKTOP_BREAKPOINT_PX = 1024;

export const DockedPilotInspector: React.FC = () => {
  const {
    characters,
    configs,
    filteredPilots,
    pilots,
    selectedPilotId,
    mobileInspectorOpen,
    isMockMode,
    isPreviewMode,
    nowMs,
    selectPilot,
    closeMobileInspector,
    removePilot,
    updatePilotRoleTag,
    updatePilotNote,
  } = useCockpit();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const desktopHeadingId = useId();
  const mobileHeadingId = useId();

  const activeStatus = selectedPilotId ? characters[selectedPilotId] : undefined;
  const activeConfig = selectedPilotId ? configs[selectedPilotId] : undefined;
  const pilotIds = (filteredPilots.length > 0 ? filteredPilots : pilots).map((p) => p.characterId);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute('closedby', 'any');
    const isDesktop =
      typeof window !== 'undefined' && window.innerWidth >= DESKTOP_BREAKPOINT_PX;
    const shouldShowModal = mobileInspectorOpen && !isDesktop && Boolean(selectedPilotId && activeStatus);

    if (shouldShowModal) {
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
  }, [mobileInspectorOpen, selectedPilotId, activeStatus]);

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

  if (!selectedPilotId || !activeStatus) {
    return (
      <aside
        aria-label="Pilot Inspector"
        className="hidden lg:flex w-[340px] xl:w-[380px] shrink-0 border-l border-line bg-bay items-center justify-center p-6 font-mono text-xs text-ink-muted"
      >
        Select a pilot to inspect live telemetry.
      </aside>
    );
  }

  return (
    <>
      <aside
        aria-label="Pilot Inspector"
        className="hidden lg:flex lg:flex-col w-[340px] xl:w-[380px] shrink-0 border-l border-line bg-bay h-full min-h-0 overflow-hidden"
      >
        <PilotInspectorBody
          key={selectedPilotId}
          characterId={selectedPilotId}
          status={activeStatus}
          config={activeConfig}
          isMockMode={isMockMode}
          isPreviewMode={isPreviewMode}
          nowMs={nowMs}
          pilotIds={pilotIds}
          headingId={desktopHeadingId}
          headingTag="h2"
          onSelectPilot={(id) => selectPilot(id, false)}
          onUpdateRoleTag={updatePilotRoleTag}
          onUpdateNote={updatePilotNote}
          onRemovePilot={removePilot}
        />
      </aside>

      <dialog
        ref={dialogRef}
        aria-labelledby={mobileHeadingId}
        onClose={closeMobileInspector}
        onPointerDown={(event) => {
          pressedOutsideRef.current = isPointerOutside(event);
        }}
        onPointerUp={(event) => {
          if (pressedOutsideRef.current && isPointerOutside(event)) {
            closeMobileInspector();
          }
          pressedOutsideRef.current = false;
        }}
        className="cb-drawer m-0 ml-auto h-dvh max-h-dvh w-full max-w-md bg-bay border-l border-control p-0 text-ink-primary rounded-none open:flex open:flex-col lg:hidden"
      >
        <PilotInspectorBody
          key={`mobile-${selectedPilotId}`}
          characterId={selectedPilotId}
          status={activeStatus}
          config={activeConfig}
          isMockMode={isMockMode}
          isPreviewMode={isPreviewMode}
          nowMs={nowMs}
          pilotIds={pilotIds}
          headingId={mobileHeadingId}
          headingTag="h1"
          showCloseButton
          onSelectPilot={(id) => selectPilot(id, true)}
          onUpdateRoleTag={updatePilotRoleTag}
          onUpdateNote={updatePilotNote}
          onRemovePilot={removePilot}
          onClose={closeMobileInspector}
        />
      </dialog>
    </>
  );
};
