import { DockedPilotInspector } from '../components/cockpit/DockedPilotInspector';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';

export const metadata: RouteMetadata = {
  title: 'Industry & Skills | Clone Bay (Unofficial)',
  description: 'Cross-alt manufacturing, research jobs, idle slot alerts, and fleet skill queues.',
  alternates: { canonical: '/industry' },
};

export default function IndustrySkillsPage() {
  useDocumentMetadata(metadata);

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
      <div className="flex-1 min-w-0 overflow-y-auto cb-scroll p-4">
        <h1 className="font-mono text-sm font-semibold uppercase tracking-wider text-ink-primary">
          Industry &amp; Skills
        </h1>
      </div>
      <DockedPilotInspector />
    </div>
  );
}
