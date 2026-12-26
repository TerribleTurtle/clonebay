import React from 'react';
import { CCP_LEGAL_NOTICE, REPO_URL, UNOFFICIAL_NOTICE } from '../config/constants';
import { Link } from '../lib/navigation';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full border-t border-line bg-panel font-mono text-xs text-ink-secondary mt-auto">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 py-5 flex flex-col gap-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-line pb-3">
          <p className="text-ink-secondary tracking-wide">
            {UNOFFICIAL_NOTICE}
          </p>
          <nav aria-label="Footer Navigation" className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-wider uppercase">
            <Link
              href="/privacy"
              className="min-h-[44px] inline-flex items-center px-2.5 text-ink-secondary hover:text-accent transition-colors duration-150 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Privacy
            </Link>
            <Link
              href="/trust"
              className="min-h-[44px] inline-flex items-center px-2.5 text-ink-secondary hover:text-accent transition-colors duration-150 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Trust &amp; Legal
            </Link>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center px-2.5 text-ink-secondary hover:text-accent transition-colors duration-150 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              GitHub
            </a>
          </nav>
        </div>

        <details className="text-xs text-ink-muted">
          <summary className="min-h-[44px] inline-flex items-center cursor-pointer hover:text-ink-secondary uppercase tracking-wider select-none rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            CCP Games Trademark &amp; IP Notice
          </summary>
          <p className="mt-2 text-ink-muted leading-relaxed border-l border-control pl-3 max-w-[72ch]">
            {CCP_LEGAL_NOTICE}
          </p>
        </details>
      </div>
    </footer>
  );
};
