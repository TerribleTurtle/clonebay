const NUMERIC_CHARACTER_ID_REGEX = /^\d+$/;
const MAX_INITIALS = 2;
const PORTRAIT_SIZE_PX = 80;

interface CharacterPortraitProps {
  characterId: string | number;
  characterName: string;
  isMockMode?: boolean;
  size?: 'sm' | 'card' | 'md';
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    return '??';
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, MAX_INITIALS).toUpperCase();
  }
  return parts
    .slice(0, MAX_INITIALS)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}

export function CharacterPortrait({
  characterId,
  characterName,
  isMockMode = false,
  size = 'md',
}: CharacterPortraitProps) {
  const normalizedId = String(characterId).trim();
  const isNumericId = NUMERIC_CHARACTER_ID_REGEX.test(normalizedId);
  const boxClass =
    size === 'sm'
      ? 'w-11 h-11 text-sm'
      : size === 'card'
        ? 'w-14 h-14 text-base'
        : 'w-16 h-16 sm:w-20 sm:h-20 text-lg sm:text-xl';

  if (isMockMode || !isNumericId) {
    return (
      <div
        role="img"
        aria-label={`${characterName} portrait`}
        className={`${boxClass} border border-line bg-elevated shrink-0 flex items-center justify-center font-mono font-semibold text-ink-secondary tracking-wider select-none rounded-none`}
      >
        {getInitials(characterName)}
      </div>
    );
  }

  return (
    <div className={`${boxClass} border border-line bg-elevated shrink-0 rounded-none overflow-hidden`}>
      <img
        src={`https://images.evetech.net/characters/${normalizedId}/portrait?size=128`}
        alt={`${characterName} portrait`}
        width={PORTRAIT_SIZE_PX}
        height={PORTRAIT_SIZE_PX}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
  );
}
