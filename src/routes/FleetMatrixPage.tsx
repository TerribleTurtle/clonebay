import { DockedPilotInspector } from '../components/cockpit/DockedPilotInspector';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';

export const metadata: RouteMetadata = {
  title: 'Fleet Matrix | Clone Bay (Unofficial)',
  description: 'Full-viewport multibox fleet telemetry matrix across all connected EVE Online pilots.',
  alternates: { canonical: '/fleet' },
};

export default function FleetMatrixPage() {
  useDocumentMetadata(metadata);

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
      <div className="flex-1 min-w-0 overflow-y-auto cb-scroll p-4">
        <h1 className="font-mono text-sm font-semibold uppercase tracking-wider text-ink-primary">
          Fleet Matrix
        </h1>
      </div>
      <DockedPilotInspector />
    </div>
  );
}
