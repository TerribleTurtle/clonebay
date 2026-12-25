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
    <div className="flex flex-1 flex-col items-center justify-center font-mono text-zinc-300 p-6">
      <h1 className="mb-3 text-2xl font-display font-bold uppercase tracking-widest text-status-yellow border-b border-eve-border pb-2">
        404 // Signal Lost
      </h1>
      <p className="mb-6 text-xs text-zinc-400 uppercase tracking-wider text-center">
        Requested navigation vector does not exist on this terminal.
      </p>
      <Link
        href="/"
        className="border border-status-cyan bg-status-cyan/10 hover:bg-status-cyan/20 text-status-cyan px-6 py-2 uppercase tracking-widest text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan"
      >
        Return to Terminal
      </Link>
    </div>
  );
}
