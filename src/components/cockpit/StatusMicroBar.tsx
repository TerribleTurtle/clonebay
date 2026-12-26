import React from 'react';
import { CCP_LEGAL_NOTICE, REPO_URL } from '../../config/constants';
import { Link } from '../../lib/navigation';
import { formatRelativeTime } from '../../utils/formatters';
import { useCockpit } from './useCockpit';

export const StatusMicroBar: React.FC = () => {
  const { isMockMode, isPreviewMode, lastPolled, nowMs } = useCockpit();
  const modeLabel = isMockMode ? 'DEMO WORKER' : isPreviewMode ? 'PREVIEW SNAPSHOT' : 'LIVE ESI';
  const modeTone = isMockMode
    ? 'text-status-yellow'
    : isPreviewMode
      ? 'text-accent'
      : 'text-status-green';

  return (
    <footer className="shrink-0 bg-rail border-t border-line px-3 py-1 pb-14 md:pb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-[10px] text-ink-muted tabular-nums">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`font-semibold uppercase tracking-wider ${modeTone}`}>{modeLabel}</span>
        <span>
          Sync:{' '}
          <span className="text-ink-secondary">
            {isPreviewMode ? 'In-Memory' : formatRelativeTime(lastPolled, nowMs)}
          </span>
        </span>
        <span className="hidden lg:inline text-ink-muted">
          1-4 Views · / Search · J/K Pilot
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="hidden xl:inline text-ink-muted truncate max-w-md" title={CCP_LEGAL_NOTICE}>
          Unofficial fan project · EVE Online is a trademark of CCP hf.
        </span>
        <Link
          href="/trust"
          className="text-ink-secondary hover:text-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          Trust
        </Link>
        <Link
          href="/privacy"
          className="text-ink-secondary hover:text-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          Privacy
        </Link>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-ink-secondary hover:text-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          GitHub
        </a>
      </div>
    </footer>
  );
};
