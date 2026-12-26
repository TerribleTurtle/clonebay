import React, { useId, useState } from 'react';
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
  closeLabel?: string;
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
  closeLabel = 'Close',
  roleDraft,
  noteDraft,
  onRoleDraftChange,
  onNoteDraftChange,
  onCommitRole,
  onCommitNote,
  onStep,
  onClose,
}) => {
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const roleInputId = useId();
  const noteInputId = useId();
  const HeadingTag = headingTag;

  const finishEditing = () => {
    onCommitRole();
    onCommitNote();
    setIsEditingMeta(false);
  };

  return (
    <div className="border-b border-line/70 px-4 py-3.5 space-y-3 shrink-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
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
            <p className="font-sans text-xs text-ink-secondary truncate">
              {locationText} · {activeShip}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
          {canStep && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => onStep(-1)}
                title="Previous pilot (K)"
                className="h-7 px-1.5 text-ink-secondary hover:text-ink-primary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Prev <span className="sr-only">pilot</span>
              </button>
              <span className="text-ink-muted tabular-nums">
                {currentIdx + 1}/{totalPilots}
              </span>
              <button
                type="button"
                onClick={() => onStep(1)}
                title="Next pilot (J)"
                className="h-7 px-1.5 text-ink-secondary hover:text-ink-primary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Next <span className="sr-only">pilot</span>
              </button>
            </div>
          )}
          {showCloseButton && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-7 px-1.5 font-sans text-xs text-ink-muted hover:text-ink-primary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {closeLabel} <span className="sr-only">pilot inspector</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 font-mono text-xs tabular-nums">
        <span className="text-ink-muted">
          ISK <strong className={`${iskClass} font-medium`}>{isk}</strong>
        </span>
        <span className="text-ink-muted">
          SP <strong className="text-ink-primary font-medium">{totalSp}</strong>
        </span>
      </div>

      {isEditingMeta ? (
        <div className="space-y-2 pt-2 border-t border-line/50">
          <div className="flex items-center gap-2">
            <label htmlFor={roleInputId} className="font-sans text-[11px] text-ink-muted w-10 shrink-0">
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
                  finishEditing();
                }
              }}
              placeholder="e.g. PI / Indy, WH Scout"
              className="flex-1 h-7 px-2 bg-canvas border border-control rounded-sm font-sans text-xs text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:border-accent"
            />
          </div>
          <div className="flex items-start gap-2">
            <label htmlFor={noteInputId} className="font-sans text-[11px] text-ink-muted w-10 pt-1 shrink-0">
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
              className="flex-1 px-2 py-1 bg-canvas border border-control rounded-sm font-sans text-xs text-ink-primary placeholder:text-ink-muted resize-none focus-visible:outline-none focus-visible:border-accent"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={finishEditing}
              className="font-sans text-xs text-accent hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm px-1"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <div className="pt-2 border-t border-line/50 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-xs text-accent font-medium truncate">
              {roleDraft.trim() || 'No role tag'}
            </span>
            <button
              type="button"
              onClick={() => setIsEditingMeta(true)}
              className="font-sans text-[11px] text-ink-muted hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm shrink-0"
            >
              Edit role &amp; note
            </button>
          </div>
          {noteDraft.trim() && (
            <p className="font-sans text-xs text-ink-secondary leading-relaxed text-pretty">
              {noteDraft.trim()}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
