import { CockpitProvider } from '../components/cockpit/CockpitContext';
import { OpsDeskView } from '../components/cockpit/OpsDeskView';
import { useOptionalCockpit } from '../components/cockpit/useCockpit';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';

export const metadata: RouteMetadata = {
  title: 'Clone Bay | Unofficial Multibox Command Center',
  description:
    'An unofficial, open-source EVE Online dashboard I built to check skill queues, industry jobs, and planetary interaction across several characters in one place. It runs entirely in your browser with no backend.',
  alternates: {
    canonical: '/',
  },
};

export default function HomePage() {
  useDocumentMetadata(metadata);
  const cockpit = useOptionalCockpit();

  if (cockpit?.isInsideCockpit) {
    return <OpsDeskView />;
  }

  return (
    <CockpitProvider>
      <OpsDeskView />
    </CockpitProvider>
  );
}
