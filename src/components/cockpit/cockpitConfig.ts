export type WorkbenchId = 'overview' | 'pi' | 'industry';

export interface WorkbenchNavItem {
  readonly id: WorkbenchId;
  readonly href: string;
  readonly label: string;
  readonly shortcut: string;
}

export const WORKBENCH_NAV_ITEMS: readonly WorkbenchNavItem[] = [
  { id: 'overview', href: '/', label: 'Overview', shortcut: '1' },
  { id: 'pi', href: '/pi', label: 'PI', shortcut: '2' },
  { id: 'industry', href: '/industry', label: 'Industry', shortcut: '3' },
];

export function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed.length === 0 ? '/' : trimmed;
}

export function isWorkbenchRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return normalized === '/fleet' || WORKBENCH_NAV_ITEMS.some((item) => item.href === normalized);
}

export function resolveRouteTitle(pathname: string): string {
  const normalized = normalizePathname(pathname);
  if (normalized === '/fleet') return 'Fleet Matrix';
  const workbench = WORKBENCH_NAV_ITEMS.find((item) => item.href === normalized);
  if (workbench) return workbench.label;
  if (normalized === '/settings') return 'Settings';
  if (normalized === '/trust') return 'Trust & Legal';
  if (normalized === '/privacy') return 'Privacy Protocol';
  if (normalized === '/debug') return 'Diagnostics';
  if (normalized === '/auth/login') return 'EVE SSO Connect';
  if (normalized === '/auth/callback') return 'EVE SSO Callback';
  return 'Clone Bay';
}
