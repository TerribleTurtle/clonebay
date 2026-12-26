import { useId, useState } from 'react';
import {
  DEFAULT_CHARACTER_CONFIG,
  useCharacterConfigStore,
} from '../../store/useCharacterConfigStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { formatCompactIsk } from '../../utils/formatters';
import { Input } from './Input';

interface ThresholdsTabProps {
  characterId: string;
}

export function ThresholdsTab({ characterId }: ThresholdsTabProps) {
  const charConfig =
    useCharacterConfigStore((state) => state.configs[characterId]) ?? DEFAULT_CHARACTER_CONFIG;
  const setOverride = useCharacterConfigStore((state) => state.setOverride);
  const clearOverride = useCharacterConfigStore((state) => state.clearOverride);

  const globalWalletYellow = useSettingsStore((state) => state.walletYellowThreshold);
  const globalWalletRed = useSettingsStore((state) => state.walletRedThreshold);

  const isIskInherit =
    charConfig.overrides.walletYellow === undefined &&
    charConfig.overrides.walletRed === undefined;

  const activeYellow = charConfig.overrides.walletYellow ?? globalWalletYellow;
  const activeRed = charConfig.overrides.walletRed ?? globalWalletRed;

  const [draftYellow, setDraftYellow] = useState<string | null>(null);
  const [draftRed, setDraftRed] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const yellowId = useId();
  const redId = useId();
  const errorId = useId();
  const radioName = `isk-inherit-${characterId}`;

  const yellowText = isIskInherit ? String(globalWalletYellow) : (draftYellow ?? String(activeYellow));
  const redText = isIskInherit ? String(globalWalletRed) : (draftRed ?? String(activeRed));

  const parsedYellow = yellowText.trim() === '' ? Number.NaN : Number(yellowText);
  const parsedRed = redText.trim() === '' ? Number.NaN : Number(redText);

  const handleModeChange = (inherit: boolean) => {
    setDraftYellow(null);
    setDraftRed(null);
    setValidationError(null);
    if (inherit) {
      clearOverride(characterId, 'walletYellow');
      clearOverride(characterId, 'walletRed');
    } else {
      setOverride(characterId, 'walletYellow', globalWalletYellow);
      setOverride(characterId, 'walletRed', globalWalletRed);
    }
  };

  const applyCustomValues = (nextYellowStr: string, nextRedStr: string) => {
    setDraftYellow(nextYellowStr);
    setDraftRed(nextRedStr);

    if (nextYellowStr.trim() === '' || nextRedStr.trim() === '') {
      setValidationError('Enter both Yellow and Red ISK thresholds.');
      return;
    }

    const nextYellow = Number(nextYellowStr);
    const nextRed = Number(nextRedStr);

    if (!Number.isFinite(nextYellow) || !Number.isFinite(nextRed) || nextYellow < 0 || nextRed < 0) {
      setValidationError('Thresholds must be non-negative numbers.');
      return;
    }

    if (nextRed >= nextYellow) {
      setValidationError('Red critical threshold must be strictly less than Yellow warning threshold.');
      return;
    }

    setValidationError(null);
    setOverride(characterId, 'walletYellow', nextYellow);
    setOverride(characterId, 'walletRed', nextRed);
  };

  return (
    <section aria-labelledby="thresholds-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
        <h3 id="thresholds-heading" className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
          Wallet ISK Thresholds
        </h3>
        {!isIskInherit && (
          <button
            type="button"
            onClick={() => handleModeChange(true)}
            className="font-mono text-[11px] uppercase tracking-wider text-accent hover:text-accent-hover min-h-[32px] px-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Revert to Global Default
          </button>
        )}
      </div>

      <div className="space-y-4 border border-line bg-panel p-4 rounded-sm">
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <label className="flex min-h-[36px] cursor-pointer items-center gap-2 border border-line bg-canvas px-3 py-1.5 rounded-sm hover:border-control">
            <input
              type="radio"
              name={radioName}
              checked={isIskInherit}
              onChange={() => handleModeChange(true)}
              className="accent-accent"
            />
            <span className={isIskInherit ? 'text-ink-primary font-semibold' : 'text-ink-secondary'}>
              Inherit Global
            </span>
          </label>
          <label className="flex min-h-[36px] cursor-pointer items-center gap-2 border border-line bg-canvas px-3 py-1.5 rounded-sm hover:border-control">
            <input
              type="radio"
              name={radioName}
              checked={!isIskInherit}
              onChange={() => handleModeChange(false)}
              className="accent-accent"
            />
            <span className={!isIskInherit ? 'text-accent font-semibold' : 'text-ink-secondary'}>
              Custom Override
            </span>
          </label>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={yellowId} className="font-mono text-xs uppercase tracking-wider text-status-yellow">
                Yellow Warning (ISK)
              </label>
              <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                {Number.isFinite(parsedYellow) && parsedYellow >= 0
                  ? `= ${formatCompactIsk(parsedYellow)} ISK`
                  : '--'}
              </span>
            </div>
            <Input
              id={yellowId}
              type="number"
              inputMode="numeric"
              min="0"
              tabularNums
              disabled={isIskInherit}
              value={yellowText}
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? errorId : undefined}
              onChange={(e) => applyCustomValues(e.target.value, redText)}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={redId} className="font-mono text-xs uppercase tracking-wider text-status-red">
                Red Critical (ISK)
              </label>
              <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                {Number.isFinite(parsedRed) && parsedRed >= 0
                  ? `= ${formatCompactIsk(parsedRed)} ISK`
                  : '--'}
              </span>
            </div>
            <Input
              id={redId}
              type="number"
              inputMode="numeric"
              min="0"
              tabularNums
              disabled={isIskInherit}
              value={redText}
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? errorId : undefined}
              onChange={(e) => applyCustomValues(yellowText, e.target.value)}
            />
          </div>

          {validationError && (
            <p id={errorId} role="alert" className="font-sans text-xs text-status-red">
              {validationError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
