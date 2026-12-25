import { useEffect } from 'react';

export interface RouteMetadata {
  title: string;
  description: string;
  robots?: {
    index: boolean;
    follow: boolean;
  };
  alternates?: {
    canonical: string;
  };
}

const BASE_CANONICAL_ORIGIN = 'https://clonebay.terribleturtles.dev';

function upsertMetaByName(name: string, content: string | null) {
  const existing = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (content === null) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('content', content);
    return;
  }
  const meta = document.createElement('meta');
  meta.setAttribute('name', name);
  meta.setAttribute('content', content);
  document.head.appendChild(meta);
}

function upsertCanonicalLink(canonicalPath: string | null) {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonicalPath === null) {
    existing?.remove();
    return;
  }
  const resolved = new URL(canonicalPath, BASE_CANONICAL_ORIGIN).toString();
  if (existing) {
    existing.setAttribute('href', resolved);
    return;
  }
  const link = document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', resolved);
  document.head.appendChild(link);
}

export function useDocumentMetadata(metadata: RouteMetadata) {
  useEffect(() => {
    document.title = metadata.title;
    upsertMetaByName('description', metadata.description);

    if (metadata.robots) {
      const directives = [
        metadata.robots.index ? 'index' : 'noindex',
        metadata.robots.follow ? 'follow' : 'nofollow',
      ].join(', ');
      upsertMetaByName('robots', directives);
    } else {
      upsertMetaByName('robots', null);
    }

    upsertCanonicalLink(metadata.alternates?.canonical ?? null);
  }, [metadata]);
}
