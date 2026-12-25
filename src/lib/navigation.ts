import { useMemo } from 'react';
import { Link, Route, Switch, useLocation } from 'wouter';
import { navigate, useSearch as useRawBrowserSearch } from 'wouter/use-browser-location';

export { Link, Route, Switch };

export interface AppRouter {
  push: (href: string) => void;
  replace: (href: string) => void;
}

const appRouter: AppRouter = {
  push: (href: string) => navigate(href),
  replace: (href: string) => navigate(href, { replace: true }),
};

export function useAppRouter(): AppRouter {
  return appRouter;
}

export function usePathname(): string {
  const [location] = useLocation();
  return location ?? '';
}

export function useQueryParams(): URLSearchParams {
  const rawSearch = useRawBrowserSearch();
  return useMemo(() => new URLSearchParams(rawSearch), [rawSearch]);
}
