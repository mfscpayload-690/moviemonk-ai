import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { getPageMetadata, getSeoTags, type EntityMetadata } from '../lib/pageSeo';

const SeoDetails = createContext<(details?: string) => void>(() => {});

export function RouteSeo({ pathname, search, children }: { pathname: string; search: string; children: ReactNode }) {
  const [serializedDetails, setDetails] = useState<string>();

  useLayoutEffect(() => {
    const details = serializedDetails ? JSON.parse(serializedDetails) as EntityMetadata : undefined;
    const preview = document.documentElement.hasAttribute('data-seo-preview');
    const tags = getSeoTags(getPageMetadata(pathname, search, details), preview);

    const existing = new Map(Array.from(document.head.querySelectorAll('[data-seo]'), (element) => [
      element.getAttribute('data-seo'), element,
    ]));

    for (const { key, element, attrs, text } of tags) {
      const current = existing.get(key);
      const node = current || document.createElement(element);
      node.setAttribute('data-seo', key);
      for (const [name, value] of Object.entries(attrs)) {
        if (node.getAttribute(name) !== value) node.setAttribute(name, value);
      }
      if (text !== undefined && node.textContent !== text) node.textContent = text;
      if (!current) document.head.appendChild(node);
      existing.delete(key);
    }
    for (const stale of existing.values()) stale.remove();
  }, [pathname, search, serializedDetails]);

  return <SeoDetails.Provider value={setDetails}>{children}</SeoDetails.Provider>;
}

// Detail content supplies facts to the route owner when its data is available.
export default function SeoHead(details: EntityMetadata) {
  const setDetails = useContext(SeoDetails);
  const serialized = JSON.stringify(details);

  useLayoutEffect(() => {
    setDetails(serialized);
    return () => setDetails(undefined);
  }, [serialized, setDetails]);

  return null;
}
