import {
  DEFAULT_CHARACTER_CONFIG,
  useCharacterConfigStore,
  type CharacterVisibility,
} from '../../store/useCharacterConfigStore';

interface VisibilityTabProps {
  characterId: string;
}

const VISIBILITY_OPTIONS: ReadonlyArray<{
  key: keyof CharacterVisibility;
  label: string;
  description: string;
}> = [
  { key: 'trackSkills', label: 'Skill Queue', description: 'Training countdowns and empty queue alerts' },
  { key: 'trackPi', label: 'Planetary Interaction', description: 'Extractor expiry and storage warnings' },
  { key: 'trackIndy', label: 'Industry Jobs', description: 'Active slots, ready jobs, and completion timers' },
  { key: 'trackMail', label: 'EVE Mail', description: 'Unread mail indicator and subject preview' },
  { key: 'trackWar', label: 'War Alerts', description: 'Active and pending corporation war notices' },
];

export function VisibilityTab({ characterId }: VisibilityTabProps) {
  const charConfig =
    useCharacterConfigStore((state) => state.configs[characterId]) ?? DEFAULT_CHARACTER_CONFIG;
  const setVisibility = useCharacterConfigStore((state) => state.setVisibility);

  const handleToggle = (key: keyof CharacterVisibility) => {
    setVisibility(characterId, key, !(charConfig.visibility[key] ?? false));
  };

  return (
    <section aria-labelledby="visibility-heading" className="space-y-3">
      <div className="border-b border-line pb-2">
        <h3 id="visibility-heading" className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
          Module Visibility
        </h3>
        <p className="mt-1 font-sans text-xs text-ink-secondary">
          Choose which telemetry modules appear for this pilot on Cards and Table rows.
        </p>
      </div>

      <div className="space-y-1.5">
        {VISIBILITY_OPTIONS.map(({ key, label, description }) => {
          const checked = charConfig.visibility[key] ?? false;
          const inputId = `vis-${characterId}-${key}`;
          return (
            <div key={key} className="relative">
              <input
                id={inputId}
                type="checkbox"
                checked={checked}
                onChange={() => handleToggle(key)}
                className="peer sr-only"
              />
              <label
                htmlFor={inputId}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 border border-line bg-panel px-3 py-2 rounded-sm transition-colors duration-150 hover:border-control hover:bg-elevated peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center border rounded-sm transition-colors duration-150 ${
                    checked ? 'border-accent bg-accent-tint' : 'border-control bg-canvas'
                  }`}
                >
                  {checked && <span className="h-2.5 w-2.5 bg-accent" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block font-sans text-xs font-semibold ${checked ? 'text-ink-primary' : 'text-ink-muted'}`}>
                    {label}
                  </span>
                  <span className="block font-sans text-[11px] text-ink-secondary">
                    {description}
                  </span>
                </span>
              </label>
            </div>
          );
        })}
      </div>
    </section>
  );
}
