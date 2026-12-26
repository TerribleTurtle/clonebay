import { Link } from '../lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';

export const metadata: RouteMetadata = {
  title: '404 Not Found | Clone Bay (Unofficial)',
  description: 'Requested Clone Bay route was not found.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFoundPage() {
  useDocumentMetadata(metadata);

  return (
    <div className="flex flex-1 flex-col items-center justify-center text-ink-primary py-12 text-center space-y-4">
      <div className="max-w-md w-full border border-line bg-panel p-6 sm:p-8 space-y-4 rounded-none">
        <h1 className="text-2xl font-sans font-semibold tracking-tight text-ink-primary">
          404: Page Not Found
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed">
          The requested page does not exist in Clone Bay. Return to the fleet dashboard to monitor
          your pilots.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center justify-center px-5 py-2 rounded-sm bg-accent text-canvas font-mono text-xs font-semibold uppercase tracking-wider hover:bg-accent-hover transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel"
          >
            Return to Fleet
          </Link>
        </div>
      </div>
    </div>
  );
}
