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
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="thresholds-heading" className="font-sans text-xs font-medium text-ink-secondary">
          Wallet Thresholds
        </h3>
        {!isIskInherit && (
          <button
            type="button"
            onClick={() => handleModeChange(true)}
            className="font-sans text-xs text-accent hover:text-accent-hover rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Use global default
          </button>
        )}
      </div>

      <div className="space-y-3.5 bg-panel/70 border border-line/60 p-3.5 rounded-none">
        <div className="flex flex-wrap items-center gap-2 font-sans text-xs">
          <label className="flex h-8 cursor-pointer items-center gap-2 border border-line bg-canvas px-2.5 rounded-sm hover:border-control">
            <input
              type="radio"
              name={radioName}
              checked={isIskInherit}
              onChange={() => handleModeChange(true)}
              className="accent-accent"
            />
            <span className={isIskInherit ? 'text-ink-primary font-medium' : 'text-ink-secondary'}>
              Global default
            </span>
          </label>
          <label className="flex h-8 cursor-pointer items-center gap-2 border border-line bg-canvas px-2.5 rounded-sm hover:border-control">
            <input
              type="radio"
              name={radioName}
              checked={!isIskInherit}
              onChange={() => handleModeChange(false)}
              className="accent-accent"
            />
            <span className={!isIskInherit ? 'text-accent font-medium' : 'text-ink-secondary'}>
              Custom override
            </span>
          </label>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={yellowId} className="font-sans text-xs text-status-yellow">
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
              <label htmlFor={redId} className="font-sans text-xs text-status-red">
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
