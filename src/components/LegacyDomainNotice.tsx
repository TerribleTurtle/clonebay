import React, { useState, useSyncExternalStore } from 'react';
import { SITE_URL } from '../config/constants';
import { useDataWipe } from '../hooks/useDataWipe';
import { usePathname } from '../lib/navigation';
import { getWindowHostname, isLegacyHost } from '../utils/legacyHost';
import { Button } from './ui/Button';
import { StatusGlyph } from './ui/StatusGlyph';

const subscribeNoop = () => () => {};
const getIsLegacyHostSnapshot = () => isLegacyHost(getWindowHostname());
const getServerIsLegacyHostSnapshot = () => false;

interface LegacyDomainNoticeProps {
  children?: React.ReactNode;
}

export function LegacyDomainNotice({ children }: LegacyDomainNoticeProps) {
  const isLegacy = useSyncExternalStore(
    subscribeNoop,
    getIsLegacyHostSnapshot,
    getServerIsLegacyHostSnapshot
  );
  const [isWiped, setIsWiped] = useState(false);
  const [isWiping, setIsWiping] = useState(false);

  const pathname = usePathname() || '';
  const { handleWipeData } = useDataWipe();

  if (children !== undefined && !isLegacy) {
    return <>{children}</>;
  }

  const currentPath = pathname ? (pathname.startsWith('/') ? pathname : `/${pathname}`) : '';
  const destinationUrl = `${SITE_URL}${currentPath}`;

  const onWipeClick = async () => {
    setIsWiping(true);
    try {
      const wiped = await handleWipeData(
        'Are you sure you want to wipe all local data on clonebay.app? This will remove all stored EVE SSO tokens and character settings from this browser.'
      );
      if (wiped) {
        setIsWiped(true);
      }
    } finally {
      setIsWiping(false);
    }
  };

  return (
    <div className="flex-1 w-full flex flex-col items-center justify-center py-6 font-sans">
      <div className="w-full max-w-3xl bg-panel border border-control border-l-2 border-l-accent p-5 sm:p-8 rounded-none space-y-6">
        <div className="border-b border-line pb-4 space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink-primary">
            Clone Bay has moved
          </h1>
          <p className="text-sm text-ink-secondary">
            Permanent address:{' '}
            <span className="font-mono text-accent font-semibold break-all">{SITE_URL}</span>
          </p>
        </div>

        <div>
          <a
            href={destinationUrl}
            className="inline-flex items-center justify-center w-full sm:w-auto max-w-full px-5 py-3 min-h-[44px] bg-accent text-canvas font-mono font-semibold uppercase tracking-wider text-xs sm:text-sm hover:bg-accent-hover transition-colors duration-150 rounded-sm break-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel"
          >
            Proceed to {destinationUrl}
          </a>
        </div>

        <div className="bg-canvas border border-line p-4 rounded-sm space-y-1.5">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-status-yellow flex items-center gap-2">
            <StatusGlyph status="yellow" size="sm" />
            <span>Authentication &amp; Storage Notice</span>
          </h2>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Because browser storage (IndexedDB and localStorage) is isolated per domain, your EVE
            SSO tokens, cached character data, and settings do not carry over from clonebay.app. You
            will need to sign your characters back in on the new site.
          </p>
        </div>

        <div className="bg-canvas border border-status-red/50 p-4 rounded-sm space-y-3">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-status-red flex items-center gap-2">
            <StatusGlyph status="red" size="sm" />
            <span>Old Site Data Wipe</span>
          </h2>
          <p className="text-sm text-ink-secondary leading-relaxed">
            To keep your browser clean, wipe all tokens and cached data stored under clonebay.app:
          </p>

          {isWiped ? (
            <div className="p-3 bg-status-green/10 border border-status-green/60 text-status-green font-mono text-xs rounded-sm flex items-center gap-2">
              <StatusGlyph status="green" size="sm" />
              <span>Browser data on this domain has been wiped successfully.</span>
            </div>
          ) : (
            <Button variant="destructive" loading={isWiping} onClick={() => void onWipeClick()}>
              {isWiping ? 'Wiping Data…' : "Wipe this browser's data on the old site"}
            </Button>
          )}
        </div>

        <div className="border-t border-line pt-4">
          <p className="text-ink-secondary text-xs leading-relaxed">
            You can also revoke any old Clone Bay grant at{' '}
            <a
              href="https://developers.eveonline.com/authorized-apps"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline hover:text-accent-hover break-all rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              https://developers.eveonline.com/authorized-apps
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
