import React, { useId } from 'react';
import {
  PILOT_NOTE_MAX_LENGTH,
  ROLE_TAG_MAX_LENGTH,
} from '../../schemas/storage';
import { CharacterPortrait } from '../ui/CharacterPortrait';

export interface PilotInspectorHeaderProps {
  characterId: string;
  displayName: string;
  locationText: string;
  activeShip: string;
  isk: string;
  iskClass: string;
  totalSp: string;
  isMockOrPreview: boolean;
  headingId: string;
  headingTag: 'h1' | 'h2';
  canStep: boolean;
  currentIdx: number;
  totalPilots: number;
  showCloseButton: boolean;
  roleDraft: string;
  noteDraft: string;
  onRoleDraftChange: (value: string) => void;
  onNoteDraftChange: (value: string) => void;
  onCommitRole: () => void;
  onCommitNote: () => void;
  onStep: (delta: number) => void;
  onClose?: () => void;
}

export const PilotInspectorHeader: React.FC<PilotInspectorHeaderProps> = ({
  characterId,
  displayName,
  locationText,
  activeShip,
  isk,
  iskClass,
  totalSp,
  isMockOrPreview,
  headingId,
  headingTag,
  canStep,
  currentIdx,
  totalPilots,
  showCloseButton,
  roleDraft,
  noteDraft,
  onRoleDraftChange,
  onNoteDraftChange,
  onCommitRole,
  onCommitNote,
  onStep,
  onClose,
}) => {
  const roleInputId = useId();
  const noteInputId = useId();
  const HeadingTag = headingTag;

  return (
    <div className="border-b border-line bg-panel p-3 space-y-2.5 shrink-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <CharacterPortrait
            characterId={characterId}
            characterName={displayName}
            isMockMode={isMockOrPreview}
            size="sm"
          />
          <div className="min-w-0">
            <HeadingTag id={headingId} className="font-sans text-sm font-semibold text-ink-primary truncate">
              {displayName}
            </HeadingTag>
            <p className="font-mono text-[11px] text-accent truncate">
              {locationText} · {activeShip}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canStep && (
            <div className="inline-flex items-center border border-control bg-canvas rounded-sm font-mono text-[10px]">
              <button
                type="button"
                onClick={() => onStep(-1)}
                aria-label="Previous pilot"
                title="Previous pilot (K)"
                className="h-7 px-1.5 text-ink-secondary hover:text-ink-primary hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              >
                Prev
              </button>
              <span className="px-1.5 text-ink-muted tabular-nums border-x border-line">
                {currentIdx + 1}/{totalPilots}
              </span>
              <button
                type="button"
                onClick={() => onStep(1)}
                aria-label="Next pilot"
                title="Next pilot (J)"
                className="h-7 px-1.5 text-ink-secondary hover:text-ink-primary hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              >
                Next
              </button>
            </div>
          )}
          {showCloseButton && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close pilot inspector"
              className="h-7 px-2 border border-control bg-canvas rounded-sm font-mono text-[11px] text-ink-secondary hover:border-accent hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Close
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 font-mono text-[11px] tabular-nums">
        <span className="text-ink-muted">
          ISK <strong className={`${iskClass} font-semibold`}>{isk}</strong>
        </span>
        <span className="text-ink-muted">
          SP <strong className="text-ink-primary font-semibold">{totalSp}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-1.5 pt-1 border-t border-line/70">
        <div className="flex items-center gap-2">
          <label
            htmlFor={roleInputId}
            className="font-mono text-[10px] uppercase tracking-wider text-ink-muted w-10 shrink-0"
          >
            Role
          </label>
          <input
            id={roleInputId}
            type="text"
            maxLength={ROLE_TAG_MAX_LENGTH}
            value={roleDraft}
            onChange={(event) => onRoleDraftChange(event.target.value)}
            onBlur={onCommitRole}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.currentTarget.blur();
              }
            }}
            placeholder="e.g. PI / Indy, WH Scout"
            className="flex-1 h-7 px-2 bg-canvas border border-line rounded-sm font-mono text-[11px] text-accent placeholder:text-ink-muted focus-visible:outline-none focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent"
          />
        </div>
        <div className="flex items-start gap-2">
          <label
            htmlFor={noteInputId}
            className="font-mono text-[10px] uppercase tracking-wider text-ink-muted w-10 pt-1 shrink-0"
          >
            Note
          </label>
          <textarea
            id={noteInputId}
            rows={2}
            maxLength={PILOT_NOTE_MAX_LENGTH}
            value={noteDraft}
            onChange={(event) => onNoteDraftChange(event.target.value)}
            onBlur={onCommitNote}
            placeholder="Pilot checklist or operational note..."
            className="flex-1 px-2 py-1 bg-canvas border border-line rounded-sm font-sans text-xs text-ink-primary placeholder:text-ink-muted resize-none focus-visible:outline-none focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent"
          />
        </div>
      </div>
    </div>
  );
};
