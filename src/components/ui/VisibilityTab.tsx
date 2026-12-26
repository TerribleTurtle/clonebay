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
  { key: 'trackSkills', label: 'Skill Queue', description: 'Training timers and empty queue alerts' },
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
      <div>
        <h3 id="visibility-heading" className="font-sans text-xs font-medium text-ink-secondary">
          Tracked Modules
        </h3>
        <p className="mt-0.5 font-sans text-xs text-ink-muted">
          Choose which timers and alerts show up for this pilot.
        </p>
      </div>

      <div className="divide-y divide-line/50 border-t border-b border-line/60">
        {VISIBILITY_OPTIONS.map(({ key, label, description }) => {
          const checked = charConfig.visibility[key] ?? false;
          const inputId = `vis-${characterId}-${key}`;
          return (
            <div
              key={key}
              className="flex items-start gap-3 py-2.5 hover:bg-panel/40 transition-colors duration-150"
            >
              <input
                id={inputId}
                type="checkbox"
                checked={checked}
                onChange={() => handleToggle(key)}
                className="mt-0.5 h-4 w-4 accent-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
              <label htmlFor={inputId} className="min-w-0 flex-1 cursor-pointer">
                <span className={`block font-sans text-xs font-medium ${checked ? 'text-ink-primary' : 'text-ink-muted'}`}>
                  {label}
                </span>
                <span className="block font-sans text-[11px] text-ink-muted">{description}</span>
              </label>
            </div>
          );
        })}
      </div>
    </section>
  );
}
