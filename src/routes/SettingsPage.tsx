import { useRef } from 'react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { StatusGlyph } from '../components/ui/StatusGlyph';
import { toast } from '../hooks/use-toast';
import { useDataWipe } from '../hooks/useDataWipe';
import { Link } from '../lib/navigation';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';
import { formatCompactIsk } from '../utils/formatters';
import { useSettingsForm } from './settings/useSettingsForm';

export const metadata: RouteMetadata = {
  title: 'Settings | Clone Bay (Unofficial)',
  description:
    'Configure local wallet alert thresholds and manage browser-stored EVE SSO data.',
  robots: {
    index: false,
    follow: false,
  },
};

const BUILT_IN_RULES = [
  {
    domain: 'Skill Queue',
    red: 'Empty queue or under 24 hours remaining',
    yellow: '1 to 3 days remaining',
    green: 'More than 3 days queued',
  },
  {
    domain: 'Planetary Interaction',
    red: 'Extractor stopped/expired, storage 100% full, or unrouted materials',
    yellow: 'Extractor ending under 12 hours or storage above 85%',
    green: 'All extractors active over 12 hours and storage nominal',
  },
  {
    domain: 'Industry Jobs',
    red: 'Job ready for delivery, paused, or empty manufacturing slot',
    yellow: 'Active job completing in under 12 hours',
    green: 'All manufacturing slots active over 12 hours',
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
    <div className="w-full max-w-5xl mx-auto space-y-6 text-ink-primary font-sans">
      <header className="border-b border-line pb-4 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">Settings</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Configure global wallet alert thresholds, inspect alert rules, and manage local browser
            storage.
          </p>
        </div>
        <Link
          href="/debug"
          className="min-h-[36px] inline-flex items-center px-3 rounded-sm border border-control bg-panel font-mono text-xs uppercase tracking-wider text-ink-secondary hover:border-accent hover:text-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Diagnostic Logs
        </Link>
      </header>

      <section className="space-y-3" aria-labelledby="threshold-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="threshold-heading"
            className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary"
          >
            Global Wallet Thresholds
          </h2>
          {isDirty && (
            <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
              Unsaved changes
            </span>
          )}
        </div>
        <p className="text-sm text-ink-secondary max-w-[65ch]">
          Set the default ISK balances that trigger Yellow and Red wallet alerts. Individual pilots
          can override these values in the Pilot Inspector.
        </p>

        <form
          onSubmit={onFormSubmit}
          noValidate
          className="flex flex-col gap-5 bg-panel border border-line p-5 rounded-none"
        >
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="yellow-thresh"
                className="font-mono text-xs uppercase tracking-wider text-status-yellow"
              >
                Wallet ISK Warning (Yellow)
              </label>
              <span className="font-mono text-xs text-ink-secondary tabular-nums">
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
            {errors['walletYellowThreshold'] && (
              <p
                id="yellow-thresh-error"
                role="alert"
                className="text-status-red text-xs mt-1 flex items-center gap-1.5"
              >
                <StatusGlyph status="red" size="sm" />
                <span>{errors['walletYellowThreshold']}</span>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="red-thresh"
                className="font-mono text-xs uppercase tracking-wider text-status-red"
              >
                Wallet ISK Critical (Red)
              </label>
              <span className="font-mono text-xs text-ink-secondary tabular-nums">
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
            {errors['walletRedThreshold'] && (
              <p
                id="red-thresh-error"
                role="alert"
                className="text-status-red text-xs mt-1 flex items-center gap-1.5"
              >
                <StatusGlyph status="red" size="sm" />
                <span>{errors['walletRedThreshold']}</span>
              </p>
            )}
          </div>

          <div className="pt-4 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 border-t border-line">
            <Button type="submit" variant="primary">
              Save Settings
            </Button>
            <Button type="button" variant="ghost" onClick={onResetDefaults}>
              Reset to Defaults
            </Button>
          </div>
        </form>
      </section>

      <section className="space-y-3" aria-labelledby="alert-rules-heading">
        <h2
          id="alert-rules-heading"
          className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary"
        >
          Built-In Alert Rules
        </h2>
        <div className="border border-line bg-panel divide-y divide-line rounded-none">
          {BUILT_IN_RULES.map((rule) => (
            <div key={rule.domain} className="p-4 space-y-2">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
                {rule.domain}
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="border border-line bg-canvas p-2.5 rounded-sm space-y-1">
                  <dt className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-status-red">
                    <StatusGlyph status="red" size="sm" />
                    <span>Red</span>
                  </dt>
                  <dd className="text-ink-secondary leading-relaxed text-pretty">{rule.red}</dd>
                </div>
                <div className="border border-line bg-canvas p-2.5 rounded-sm space-y-1">
                  <dt className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-status-yellow">
                    <StatusGlyph status="yellow" size="sm" />
                    <span>Yellow</span>
                  </dt>
                  <dd className="text-ink-secondary leading-relaxed text-pretty">{rule.yellow}</dd>
                </div>
                <div className="border border-line bg-canvas p-2.5 rounded-sm space-y-1">
                  <dt className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-status-green">
                    <StatusGlyph status="green" size="sm" />
                    <span>Green</span>
                  </dt>
                  <dd className="text-ink-secondary leading-relaxed text-pretty">{rule.green}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="data-management-heading">
        <h2
          id="data-management-heading"
          className="font-mono text-xs font-semibold uppercase tracking-wider text-status-red"
        >
          Data Management
        </h2>
        <div className="bg-panel border border-status-red/50 p-5 space-y-4 rounded-none">
          <p className="text-sm text-ink-secondary max-w-[65ch] leading-relaxed">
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
        </div>
      </section>
    </div>
  );
}
