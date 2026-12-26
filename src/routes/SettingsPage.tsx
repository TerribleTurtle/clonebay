import { useRef } from 'react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { StatusGlyph } from '../components/ui/StatusGlyph';
import { toast } from '../hooks/use-toast';
import { useDataWipe } from '../hooks/useDataWipe';
import { Link } from '../lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';
import type { FleetSortPreference } from '../store/useSettingsStore';
import { formatCompactIsk } from '../utils/formatters';
import { SettingsAlertsSection } from './settings/SettingsAlertsSection';
import { SettingsPilotsSection } from './settings/SettingsPilotsSection';
import { useSettingsForm } from './settings/useSettingsForm';

export const metadata: RouteMetadata = {
  title: 'Settings | Clone Bay (Unofficial)',
  description:
    'Configure fleet display preferences, wallet thresholds, timer alerts, and local browser data.',
  robots: {
    index: false,
    follow: false,
  },
};

const SORT_OPTIONS: ReadonlyArray<{ id: FleetSortPreference; label: string }> = [
  { id: 'alerts', label: 'Urgency first' },
  { id: 'timer', label: 'Soonest timer' },
  { id: 'isk', label: 'ISK balance' },
  { id: 'name', label: 'Alphabetical' },
];

const YELLOW_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: '250M', value: 250_000_000 },
  { label: '500M', value: 500_000_000 },
  { label: '1B', value: 1_000_000_000 },
  { label: '5B', value: 5_000_000_000 },
];

const RED_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: '50M', value: 50_000_000 },
  { label: '100M', value: 100_000_000 },
  { label: '250M', value: 250_000_000 },
  { label: '500M', value: 500_000_000 },
];

const BUILT_IN_RULES = [
  {
    domain: 'Skill Queue',
    red: 'Empty queue or under 24h left',
    yellow: '1 to 3 days left',
    green: 'Over 3 days queued',
  },
  {
    domain: 'Planetary Interaction',
    red: 'Expired extractor, full storage, or unrouted materials',
    yellow: 'Under 12h left or storage over 85%',
    green: 'Over 12h active and storage nominal',
  },
  {
    domain: 'Industry Jobs',
    red: 'Job ready for delivery, paused, or idle slot',
    yellow: 'Job finishing under 12h',
    green: 'All slots active over 12h',
  },
] as const;

export default function SettingsPage() {
  useDocumentMetadata(metadata);
  const { handleWipeData } = useDataWipe();
  const { mounted, draftSettings, setDraftSettings, isDirty, errors, handleSave, settings } =
    useSettingsForm();
  const yellowInputRef = useRef<HTMLInputElement>(null);
  const redInputRef = useRef<HTMLInputElement>(null);

  if (!mounted) {
    return null;
  }

  const onFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const outcome = handleSave();
    if (!outcome.ok) {
      if (outcome.firstErrorField === 'walletYellowThreshold') {
        yellowInputRef.current?.focus();
      } else {
        redInputRef.current?.focus();
      }
      return;
    }
    toast({
      type: 'success',
      title: 'Settings Saved',
      description: 'Global wallet alert thresholds updated locally.',
    });
  };

  const onResetDefaults = () => {
    settings.resetToDefaults();
    toast({
      type: 'default',
      title: 'Defaults Restored',
      description: 'Wallet thresholds reset to 500M Yellow and 100M Red.',
    });
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-8 text-ink-primary font-sans">
      <header className="border-b border-line/70 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">Settings</h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          Adjust fleet sorting, wallet alert levels, timer notifications, and local browser data.
        </p>
      </header>

      <section aria-labelledby="fleet-display-heading" className="space-y-3">
        <div>
          <h2 id="fleet-display-heading" className="text-base font-semibold text-ink-primary">
            Fleet Display
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Choose the default order for pilot cards on Overview and rows on Fleet Matrix.
          </p>
        </div>

        <div
          role="group"
          aria-label="Default pilot sort order"
          className="flex flex-wrap items-center gap-2"
        >
          {SORT_OPTIONS.map((opt) => {
            const active = settings.sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => settings.setSortBy(opt.id)}
                className={`h-9 px-3.5 rounded-sm border text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? 'bg-panel border-accent text-ink-primary'
                    : 'border-line bg-canvas text-ink-secondary hover:text-ink-primary hover:border-control'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="threshold-heading" className="space-y-4 pt-8 border-t border-line/60">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="threshold-heading" className="text-base font-semibold text-ink-primary">
              Global Wallet Thresholds
            </h2>
            <p className="mt-1 text-sm text-ink-secondary max-w-[65ch] text-pretty">
              Default ISK balances that trigger Yellow and Red wallet alerts. Override any pilot
              individually in the slide-over drawer.
            </p>
          </div>
          {isDirty && <span className="text-xs font-medium text-accent">Unsaved changes</span>}
        </div>

        <form onSubmit={onFormSubmit} noValidate className="space-y-6 bg-panel border border-line/70 p-5 rounded-none">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="yellow-thresh" className="text-sm font-medium text-ink-primary">
                Wallet ISK Warning (Yellow)
              </label>
              <span className="font-mono text-xs text-status-yellow tabular-nums">
                {Number.isFinite(draftSettings.walletYellowThreshold) &&
                draftSettings.walletYellowThreshold >= 0
                  ? `= ${formatCompactIsk(draftSettings.walletYellowThreshold)} ISK`
                  : '--'}
              </span>
            </div>
            <Input
              ref={yellowInputRef}
              id="yellow-thresh"
              name="walletYellowThreshold"
              type="number"
              inputMode="numeric"
              autoComplete="off"
              min="0"
              tabularNums
              value={draftSettings.walletYellowThreshold}
              onChange={(e) =>
                setDraftSettings((prev) => ({
                  ...prev,
                  walletYellowThreshold: Number(e.target.value),
                }))
              }
              aria-invalid={Boolean(errors['walletYellowThreshold'])}
              aria-describedby={errors['walletYellowThreshold'] ? 'yellow-thresh-error' : undefined}
            />
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Yellow threshold presets">
              {YELLOW_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setDraftSettings((prev) => ({ ...prev, walletYellowThreshold: preset.value }))
                  }
                  className={`h-7 px-2.5 rounded-sm border font-mono text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    draftSettings.walletYellowThreshold === preset.value
                      ? 'border-accent text-accent bg-accent-tint'
                      : 'border-line bg-canvas text-ink-secondary hover:text-ink-primary hover:border-control'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {errors['walletYellowThreshold'] && (
              <p
                id="yellow-thresh-error"
                role="alert"
                className="text-status-red text-xs flex items-center gap-1.5"
              >
                <StatusGlyph status="red" size="sm" />
                <span>{errors['walletYellowThreshold']}</span>
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="red-thresh" className="text-sm font-medium text-ink-primary">
                Wallet ISK Critical (Red)
              </label>
              <span className="font-mono text-xs text-status-red tabular-nums">
                {Number.isFinite(draftSettings.walletRedThreshold) &&
                draftSettings.walletRedThreshold >= 0
                  ? `= ${formatCompactIsk(draftSettings.walletRedThreshold)} ISK`
                  : '--'}
              </span>
            </div>
            <Input
              ref={redInputRef}
              id="red-thresh"
              name="walletRedThreshold"
              type="number"
              inputMode="numeric"
              autoComplete="off"
              min="0"
              tabularNums
              value={draftSettings.walletRedThreshold}
              onChange={(e) =>
                setDraftSettings((prev) => ({
                  ...prev,
                  walletRedThreshold: Number(e.target.value),
                }))
              }
              aria-invalid={Boolean(errors['walletRedThreshold'])}
              aria-describedby={errors['walletRedThreshold'] ? 'red-thresh-error' : undefined}
            />
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Red threshold presets">
              {RED_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setDraftSettings((prev) => ({ ...prev, walletRedThreshold: preset.value }))
                  }
                  className={`h-7 px-2.5 rounded-sm border font-mono text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    draftSettings.walletRedThreshold === preset.value
                      ? 'border-accent text-accent bg-accent-tint'
                      : 'border-line bg-canvas text-ink-secondary hover:text-ink-primary hover:border-control'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {errors['walletRedThreshold'] && (
              <p
                id="red-thresh-error"
                role="alert"
                className="text-status-red text-xs flex items-center gap-1.5"
              >
                <StatusGlyph status="red" size="sm" />
                <span>{errors['walletRedThreshold']}</span>
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-line/60 flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" variant="primary">
              Save Settings
            </Button>
            <Button type="button" variant="ghost" onClick={onResetDefaults}>
              Reset to Defaults
            </Button>
          </div>
        </form>
      </section>

      <SettingsAlertsSection />

      <SettingsPilotsSection />

      <section aria-labelledby="reference-heading" className="space-y-4 pt-8 border-t border-line/60">
        <h2 id="reference-heading" className="text-base font-semibold text-ink-primary">
          Alert Reference &amp; Security
        </h2>

        <details className="border border-line/70 bg-panel rounded-none">
          <summary className="px-4 py-3 text-sm font-medium text-ink-primary cursor-pointer select-none hover:bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
            How alert colors work (Skill Queue, PI, Industry)
          </summary>
          <div className="border-t border-line/60 divide-y divide-line/50 px-4">
            {BUILT_IN_RULES.map((rule) => (
              <div key={rule.domain} className="py-3.5 grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-2 text-xs">
                <span className="font-medium text-ink-primary">{rule.domain}</span>
                <dl className="space-y-1.5">
                  <div className="flex items-baseline gap-2">
                    <dt className="text-status-red font-medium w-12 shrink-0">Red</dt>
                    <dd className="text-ink-secondary">{rule.red}</dd>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <dt className="text-status-yellow font-medium w-12 shrink-0">Warn</dt>
                    <dd className="text-ink-secondary">{rule.yellow}</dd>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <dt className="text-status-green font-medium w-12 shrink-0">OK</dt>
                    <dd className="text-ink-secondary">{rule.green}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-5 text-sm">
          <Link
            href="/trust"
            className="text-ink-secondary hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            Trust &amp; Security
          </Link>
          <Link
            href="/privacy"
            className="text-ink-secondary hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            Privacy Protocol
          </Link>
          <Link
            href="/debug"
            className="text-ink-secondary hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            Diagnostic Logs
          </Link>
        </div>
      </section>

      <section aria-labelledby="data-management-heading" className="space-y-3 pt-8 border-t border-status-red/40">
        <h2 id="data-management-heading" className="text-base font-semibold text-status-red">
          Local Browser Data
        </h2>
        <p className="text-sm text-ink-secondary leading-relaxed">
          Clone Bay has no backend server. Your EVE SSO tokens, cached ESI responses, per-pilot
          overrides, and diagnostic logs live only inside this browser.
        </p>
        <Button
          variant="destructive"
          onClick={() =>
            void handleWipeData(
              'WARNING: This will wipe all SSO tokens and ESI cache. You will need to log back in. Continue?'
            )
          }
        >
          Wipe All Local Browser Data
        </Button>
      </section>
    </div>
  );
}
