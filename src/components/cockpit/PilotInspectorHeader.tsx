import React from 'react';
import { CharacterPortrait } from '../ui/CharacterPortrait';

export interface PilotInspectorHeaderProps {
  characterId: string;
  displayName: string;
  subtitle: string;
  isMockOrPreview: boolean;
  headingId: string;
  headingTag: 'h1' | 'h2';
  canStep: boolean;
  currentIdx: number;
  totalPilots: number;
  onStep: (delta: number) => void;
  onClose?: () => void;
}

export const PilotInspectorHeader: React.FC<PilotInspectorHeaderProps> = ({
  characterId,
  displayName,
  subtitle,
  isMockOrPreview,
  headingId,
  headingTag,
  canStep,
  currentIdx,
  totalPilots,
  onStep,
  onClose,
}) => {
  const HeadingTag = headingTag;

  return (
    <div className="border-b border-line/70 px-5 py-4 shrink-0">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <CharacterPortrait
            characterId={characterId}
            characterName={displayName}
            isMockMode={isMockOrPreview}
            size="sm"
          />
          <div className="min-w-0">
            <HeadingTag id={headingId} className="font-sans text-base font-semibold text-ink-primary truncate">
              {displayName}
            </HeadingTag>
            <p className="font-sans text-xs text-ink-secondary truncate mt-0.5">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
          {canStep && (
            <div className="inline-flex items-center gap-0.5 mr-1">
              <button
                type="button"
                onClick={() => onStep(-1)}
                title="Previous pilot (K)"
                className="h-7 px-1.5 text-ink-secondary hover:text-ink-primary hover:bg-panel rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Prev <span className="sr-only">pilot</span>
              </button>
              <span className="text-ink-muted tabular-nums px-0.5">
                {currentIdx + 1}/{totalPilots}
              </span>
              <button
                type="button"
                onClick={() => onStep(1)}
                title="Next pilot (J)"
                className="h-7 px-1.5 text-ink-secondary hover:text-ink-primary hover:bg-panel rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Next <span className="sr-only">pilot</span>
              </button>
            </div>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close pilot details"
              title="Close (Esc)"
              className="h-7 w-7 inline-flex items-center justify-center text-ink-muted hover:text-ink-primary hover:bg-panel rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
                focusable="false"
              >
                <line x1="4" y1="4" x2="12" y2="12" />
                <line x1="12" y1="4" x2="4" y2="12" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
