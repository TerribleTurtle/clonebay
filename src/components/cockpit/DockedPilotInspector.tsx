import React, { useEffect, useId, useRef, useState } from 'react';
import { PilotInspectorBody } from './PilotInspectorBody';
import { useCockpit } from './useCockpit';

const DESKTOP_BREAKPOINT_PX = 1024;
const DESKTOP_MEDIA_QUERY = `(min-width: ${DESKTOP_BREAKPOINT_PX}px)`;

function getInitialIsDesktop(): boolean {
  if (typeof window === 'undefined') return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
  }
  return window.innerWidth >= DESKTOP_BREAKPOINT_PX;
}

export const DockedPilotInspector: React.FC = () => {
  const {
    characters,
    configs,
    filteredPilots,
    pilots,
    selectedPilotId,
    mobileInspectorOpen,
    desktopInspectorOpen,
    setDesktopInspectorOpen,
    isMockMode,
    isPreviewMode,
    nowMs,
    selectPilot,
    closeMobileInspector,
    removePilot,
    updatePilotRoleTag,
    updatePilotNote,
  } = useCockpit();

  const [isDesktop, setIsDesktop] = useState<boolean>(getInitialIsDesktop);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const desktopHeadingId = useId();
  const mobileHeadingId = useId();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncBreakpoint = (matches: boolean) => {
      setIsDesktop(matches);
      if (matches) {
        const dialog = dialogRef.current;
        if (dialog?.open) {
          if (typeof dialog.close === 'function') dialog.close();
          else dialog.removeAttribute('open');
        }
        closeMobileInspector();
      }
    };

    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
      syncBreakpoint(mql.matches);
      const handleChange = (event: MediaQueryListEvent) => syncBreakpoint(event.matches);
      mql.addEventListener('change', handleChange);
      return () => mql.removeEventListener('change', handleChange);
    }

    const handleResize = () => syncBreakpoint(window.innerWidth >= DESKTOP_BREAKPOINT_PX);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [closeMobileInspector]);

  const activeStatus = selectedPilotId ? characters[selectedPilotId] : undefined;
  const activeConfig = selectedPilotId ? configs[selectedPilotId] : undefined;
  const pilotIds = (filteredPilots.length > 0 ? filteredPilots : pilots).map((p) => p.characterId);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute('closedby', 'any');
    const shouldShowModal =
      !isDesktop && mobileInspectorOpen && Boolean(selectedPilotId && activeStatus);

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
  }, [isDesktop, mobileInspectorOpen, selectedPilotId, activeStatus]);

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
    if (!isDesktop || !desktopInspectorOpen) return null;
    return (
      <aside
        aria-label="Pilot Inspector"
        className="hidden lg:flex w-[320px] xl:w-[356px] shrink-0 border-l border-line/70 bg-bay items-center justify-center p-6 font-sans text-xs text-ink-muted"
      >
        Select a pilot to inspect live telemetry.
      </aside>
    );
  }

  if (isDesktop) {
    if (!desktopInspectorOpen) return null;
    return (
      <aside
        aria-label="Pilot Inspector"
        className="hidden lg:flex lg:flex-col w-[320px] xl:w-[356px] shrink-0 border-l border-line/70 bg-bay h-full min-h-0 overflow-hidden"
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
          showCloseButton
          closeLabel="Hide"
          closeAfterRemove={false}
          onSelectPilot={(id) => selectPilot(id, false)}
          onUpdateRoleTag={updatePilotRoleTag}
          onUpdateNote={updatePilotNote}
          onRemovePilot={removePilot}
          onClose={() => setDesktopInspectorOpen(false)}
        />
      </aside>
    );
  }

  return (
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
      {mobileInspectorOpen && (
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
      )}
    </dialog>
  );
};
