import React from 'react';
import { CCP_LEGAL_NOTICE, REPO_URL } from '../../config/constants';
import { Link } from '../../lib/navigation';
import { formatRelativeTime } from '../../utils/formatters';
import { useCockpit } from './useCockpit';

export const StatusMicroBar: React.FC = () => {
  const { isMockMode, isPreviewMode, lastPolled, nowMs, toggleMockMode } = useCockpit();
  const modeLabel = isMockMode ? 'Demo worker' : isPreviewMode ? 'Preview' : 'Live ESI';
  const modeDot = isMockMode
    ? 'bg-status-yellow'
    : isPreviewMode
      ? 'bg-accent'
      : 'bg-status-green';

  return (
    <footer className="shrink-0 bg-rail border-t border-line/70 px-4 py-1.5 pb-14 md:pb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-sans text-[11px] text-ink-muted tabular-nums">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 text-ink-secondary">
          <span className={`inline-block w-1.5 h-1.5 ${modeDot}`} aria-hidden="true" />
          {modeLabel}
        </span>
        {!isPreviewMode && (
          <span>Synced {formatRelativeTime(lastPolled, nowMs)}</span>
        )}
        <button
          type="button"
          onClick={() => {
            void toggleMockMode();
          }}
          className="text-ink-muted hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          {isMockMode ? 'Switch to live' : 'Demo worker'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="hidden lg:inline text-ink-muted" title={CCP_LEGAL_NOTICE}>
          Browser-only · Unofficial EVE fan tool
        </span>
        <Link
          href="/trust"
          className="text-ink-secondary hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          Trust
        </Link>
        <Link
          href="/privacy"
          className="text-ink-secondary hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          Privacy
        </Link>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-ink-secondary hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          GitHub
        </a>
      </div>
    </footer>
  );
};
