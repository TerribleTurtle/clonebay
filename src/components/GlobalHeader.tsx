import React, { useEffect, useRef, useState } from 'react';
import { Link, usePathname } from '../lib/navigation';

const NAV_ITEMS = [
  { href: '/', label: 'Fleet' },
  { href: '/trust', label: 'Trust & Legal' },
  { href: '/settings', label: 'Settings' },
] as const;

function isNavActive(pathname: string, href: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === href;
}

export const GlobalHeader: React.FC = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
        toggleBtnRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  return (
    <header className="sticky top-0 z-40 w-full bg-panel border-b border-line">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel rounded-sm py-2 min-h-[44px]"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <svg
              className="w-3.5 h-3.5 text-accent shrink-0"
              viewBox="0 0 12 12"
              aria-hidden="true"
              focusable="false"
            >
              <polygon points="6,1 11,6 6,11 1,6" fill="currentColor" />
            </svg>
            <span
              translate="no"
              className="font-mono font-semibold tracking-[0.16em] text-ink-primary uppercase text-sm"
            >
              CLONE<span className="text-accent">_</span>BAY
            </span>
          </Link>

          <nav aria-label="Primary Navigation" className="hidden md:flex items-center h-14 gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-14 inline-flex items-center px-3 font-mono text-xs font-medium uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    active
                      ? 'text-ink-primary border-b-2 border-accent'
                      : 'text-ink-secondary hover:text-ink-primary border-b-2 border-transparent'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/trust"
            className="hidden sm:inline-flex items-center gap-2 min-h-[32px] px-2.5 py-1 rounded-sm border border-line bg-canvas font-mono text-[11px] uppercase tracking-wider text-ink-secondary hover:border-control hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="inline-block w-1.5 h-1.5 bg-status-green" aria-hidden="true" />
            Local-only
          </Link>

          <button
            ref={toggleBtnRef}
            type="button"
            className="md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-sm text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle mobile menu"
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-nav"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              {isMobileMenuOpen ? (
                <path strokeLinecap="square" strokeLinejoin="miter" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="square" strokeLinejoin="miter" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {isMobileMenuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Mobile Navigation"
          className="fixed inset-x-0 top-14 bottom-0 z-50 bg-canvas/95 border-t border-line overscroll-contain overflow-y-auto px-4 py-6 flex flex-col gap-2 md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`min-h-[44px] px-4 py-3 rounded-sm border font-mono text-sm font-medium uppercase tracking-wider flex items-center justify-between transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? 'border-accent bg-accent-tint text-ink-primary'
                    : 'border-line bg-panel text-ink-secondary hover:border-control hover:text-ink-primary'
                }`}
              >
                <span>{item.label}</span>
                {active && <span className="text-[11px] text-accent">Active</span>}
              </Link>
            );
          })}
          <Link
            href="/trust"
            onClick={() => setIsMobileMenuOpen(false)}
            className="mt-4 min-h-[44px] px-4 py-3 rounded-sm border border-line bg-panel font-mono text-xs uppercase tracking-wider text-ink-secondary flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="inline-block w-1.5 h-1.5 bg-status-green" aria-hidden="true" />
            Local-only browser architecture
          </Link>
        </nav>
      )}
    </header>
  );
};
