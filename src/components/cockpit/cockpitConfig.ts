export type WorkbenchId = 'ops' | 'fleet' | 'pi' | 'industry';

export interface WorkbenchNavItem {
  readonly id: WorkbenchId;
  readonly href: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly shortcut: string;
}

export interface UtilityNavItem {
  readonly href: string;
  readonly label: string;
  readonly shortLabel: string;
}

export const WORKBENCH_NAV_ITEMS: readonly WorkbenchNavItem[] = [
  { id: 'ops', href: '/', label: 'Ops Desk', shortLabel: 'Ops', shortcut: '1' },
  { id: 'fleet', href: '/fleet', label: 'Fleet Matrix', shortLabel: 'Fleet', shortcut: '2' },
  { id: 'pi', href: '/pi', label: 'PI Colonies', shortLabel: 'PI', shortcut: '3' },
  { id: 'industry', href: '/industry', label: 'Industry & Skills', shortLabel: 'Indy', shortcut: '4' },
];

export const UTILITY_NAV_ITEMS: readonly UtilityNavItem[] = [
  { href: '/settings', label: 'Settings', shortLabel: 'Cfg' },
  { href: '/trust', label: 'Trust & Legal', shortLabel: 'Trust' },
  { href: '/debug', label: 'Diagnostics', shortLabel: 'Log' },
];

export function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed.length === 0 ? '/' : trimmed;
}

export function isWorkbenchRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return WORKBENCH_NAV_ITEMS.some((item) => item.href === normalized);
}

export function resolveRouteTitle(pathname: string): string {
  const normalized = normalizePathname(pathname);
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
