import { useState, useSyncExternalStore } from 'react';
import { Button } from '../components/ui/Button';
import { toast } from '../hooks/use-toast';
import { Link } from '../lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';
import type { LogLevel } from '../schemas/storage';
import { StatePersistenceService } from '../services/StatePersistenceService';
import { useLogStore } from '../store/useLogStore';
import { logger } from '../utils/logger';

export const metadata: RouteMetadata = {
  title: 'Diagnostic Terminal | Clone Bay (Unofficial)',
  description: 'Local browser diagnostic logs for Clone Bay.',
  robots: {
    index: false,
    follow: false,
  },
};

const ISO_TIME_START = 11;
const ISO_TIME_END = 23;

type LevelFilter = 'all' | LogLevel;

const subscribeNoop = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

export default function DebugPage() {
  useDocumentMetadata(metadata);
  const logs = useLogStore((state) => state.logs);
  const clearLogs = useLogStore((state) => state.clearLogs);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  );

  const handlePurgeLogs = () => {
    clearLogs();
    StatePersistenceService.flush();
    toast({
      type: 'default',
      title: 'Logs Cleared',
      description: 'Local diagnostic logs have been cleared.',
    });
  };

  const filteredLogs =
    levelFilter === 'all' ? logs : logs.filter((entry) => entry.level === levelFilter);

  const handleCopyLogs = async () => {
    const formatted = filteredLogs
      .map((entry) => {
        const ts = new Date(entry.timestamp).toISOString();
        const extra = entry.data !== undefined ? ` ${JSON.stringify(entry.data)}` : '';
        return `${ts} [${entry.level.toUpperCase()}] [${entry.source}] ${entry.message}${extra}`;
      })
      .join('\n');

    try {
      await navigator.clipboard.writeText(formatted || 'No diagnostic logs.');
      toast({
        type: 'success',
        title: 'Logs Copied',
        description: `Copied ${filteredLogs.length} log entries to clipboard.`,
      });
    } catch (err) {
      logger.error('Failed to copy diagnostic logs to clipboard', err);
      toast({
        type: 'error',
        title: 'Copy Failed',
        description: 'Browser clipboard access was denied.',
      });
    }
  };

  if (!mounted) {
    return null;
  }

  const errorCount = logs.filter((l) => l.level === 'error').length;
  const warnCount = logs.filter((l) => l.level === 'warn').length;
  const infoCount = logs.filter((l) => l.level === 'info').length;

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 text-ink-primary font-sans">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
              Diagnostic Terminal
            </h1>
            <Link
              href="/settings"
              className="text-xs text-ink-muted hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              Back to Settings
            </Link>
          </div>
          <p className="text-sm text-ink-secondary">
            Token-redacted local browser logs for troubleshooting ESI polling and sign-in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={filteredLogs.length === 0}
            onClick={() => {
              void handleCopyLogs();
            }}
          >
            Copy Logs
          </Button>
          <Button size="sm" variant="destructive" onClick={handlePurgeLogs}>
            Purge Logs
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter log level">
        {(
          [
            { id: 'all', label: `All ${logs.length}` },
            { id: 'error', label: `Errors ${errorCount}` },
            { id: 'warn', label: `Warnings ${warnCount}` },
            { id: 'info', label: `Info ${infoCount}` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={levelFilter === item.id}
            onClick={() => setLevelFilter(item.id)}
            className={`h-8 px-3 rounded-sm border text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              levelFilter === item.id
                ? 'border-control bg-panel text-ink-primary font-medium'
                : 'border-transparent text-ink-secondary hover:text-ink-primary hover:bg-panel/50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="min-h-[260px] max-h-[60vh] overflow-auto cb-scroll bg-panel border border-line/70 p-4 rounded-none font-mono">
        {filteredLogs.length === 0 ? (
          <p className="font-sans text-sm text-ink-muted">No diagnostic events recorded yet.</p>
        ) : (
          <div className="flex flex-col divide-y divide-line/40">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className={`cb-log-row py-2 text-xs flex flex-wrap sm:flex-nowrap gap-2 sm:gap-4 tabular-nums ${
                  log.level === 'error'
                    ? 'text-status-red'
                    : log.level === 'warn'
                      ? 'text-status-yellow'
                      : 'text-ink-secondary'
                }`}
              >
                <span className="shrink-0 text-ink-muted">
                  {new Date(log.timestamp).toISOString().substring(ISO_TIME_START, ISO_TIME_END)}
                </span>
                <span
                  className={`shrink-0 w-16 uppercase font-medium ${
                    log.level === 'error'
                      ? 'text-status-red'
                      : log.level === 'warn'
                        ? 'text-status-yellow'
                        : 'text-accent'
                  }`}
                >
                  [{log.source}]
                </span>
                <span className="flex-1 break-all">
                  {log.message}
                  {log.data !== undefined && (
                    <span className="ml-2 text-ink-muted">{JSON.stringify(log.data)}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
