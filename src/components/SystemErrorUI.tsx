import { useDataWipe } from '../hooks/useDataWipe';
import { Link } from '../lib/navigation';
import { Button } from './ui/Button';
import { StatusGlyph } from './ui/StatusGlyph';

interface SystemErrorUIProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export function SystemErrorUI({ error, reset }: SystemErrorUIProps) {
  const { handleWipeData } = useDataWipe();

  const onClearCacheClick = async () => {
    const wiped = await handleWipeData(
      'Clear all local Clone Bay browser cache, tokens, and settings to recover from a corrupted state?'
    );
    if (wiped) {
      reset();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] py-6 font-sans w-full">
      <div
        className="bg-panel border border-status-red/60 border-l-2 border-l-status-red p-6 max-w-2xl w-full rounded-none space-y-4"
        role="alert"
        aria-live="assertive"
        aria-describedby="error-message"
      >
        <div className="flex items-center gap-2.5 border-b border-line pb-3">
          <StatusGlyph status="red" />
          <h2 className="text-xl font-semibold text-status-red tracking-tight m-0">
            Unexpected Application Error
          </h2>
        </div>

        <div className="bg-canvas p-4 border border-line rounded-sm overflow-x-auto space-y-2">
          <p id="error-message" className="text-ink-primary font-mono text-xs break-words m-0">
            {error.message || 'An unexpected error occurred while rendering this view.'}
          </p>
          {error.digest && (
            <p className="text-ink-muted font-mono text-xs pt-2 border-t border-line m-0 uppercase tracking-wider">
              Digest: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 pt-2">
          <Button variant="primary" onClick={() => reset()}>
            Reload View
          </Button>
          <Link
            href="/debug"
            className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-sm border border-control bg-canvas font-mono text-xs uppercase tracking-wider text-ink-primary hover:border-accent hover:text-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Diagnostic Logs
          </Link>
          <Button
            variant="destructive"
            className="sm:ml-auto"
            onClick={() => void onClearCacheClick()}
          >
            Clear Local Cache
          </Button>
        </div>
      </div>
    </div>
  );
}
