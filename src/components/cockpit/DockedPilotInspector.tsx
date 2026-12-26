import React, { useEffect, useId, useRef } from 'react';
import { PilotInspectorBody } from './PilotInspectorBody';
import { useCockpit } from './useCockpit';

export const DockedPilotInspector: React.FC = () => {
  const {
    characters,
    configs,
    filteredPilots,
    pilots,
    selectedPilotId,
    inspectorOpen,
    isMockMode,
    isPreviewMode,
    nowMs,
    selectPilot,
    closeInspector,
    removePilot,
    updatePilotRoleTag,
    updatePilotNote,
  } = useCockpit();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const headingId = useId();

  const activeStatus = selectedPilotId ? characters[selectedPilotId] : undefined;
  const activeConfig = selectedPilotId ? configs[selectedPilotId] : undefined;
  const pilotIds = (filteredPilots.length > 0 ? filteredPilots : pilots).map((p) => p.characterId);
  const shouldShowModal = inspectorOpen && Boolean(selectedPilotId && activeStatus);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute('closedby', 'any');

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
  }, [shouldShowModal]);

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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={closeInspector}
      onPointerDown={(event) => {
        pressedOutsideRef.current = isPointerOutside(event);
      }}
      onPointerUp={(event) => {
        if (pressedOutsideRef.current && isPointerOutside(event)) {
          closeInspector();
        }
        pressedOutsideRef.current = false;
      }}
      className="cb-drawer m-0 ml-auto h-dvh max-h-dvh w-full max-w-[420px] bg-bay border-l border-control/80 p-0 text-ink-primary rounded-none open:flex open:flex-col"
    >
      {shouldShowModal && selectedPilotId && activeStatus && (
        <PilotInspectorBody
          key={selectedPilotId}
          characterId={selectedPilotId}
          status={activeStatus}
          config={activeConfig}
          isMockMode={isMockMode}
          isPreviewMode={isPreviewMode}
          nowMs={nowMs}
          pilotIds={pilotIds}
          headingId={headingId}
          headingTag="h2"
          onSelectPilot={(id) => selectPilot(id, true)}
          onUpdateRoleTag={updatePilotRoleTag}
          onUpdateNote={updatePilotNote}
          onRemovePilot={removePilot}
          onClose={closeInspector}
        />
      )}
    </dialog>
  );
};
