/* eslint-disable @next/next/no-img-element */

const NUMERIC_CHARACTER_ID_REGEX = /^\d+$/;
const MAX_INITIALS = 2;

interface CharacterPortraitProps {
  characterId: string | number;
  characterName: string;
  isMockMode?: boolean;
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
}: CharacterPortraitProps) {
  const normalizedId = String(characterId).trim();
  const isNumericId = NUMERIC_CHARACTER_ID_REGEX.test(normalizedId);

  if (isMockMode || !isNumericId) {
    return (
      <div
        role="img"
        aria-label={`${characterName} portrait`}
        className="w-16 h-16 sm:w-24 sm:h-24 border border-zinc-800 bg-zinc-900 flex-shrink-0 flex items-center justify-center font-mono font-bold text-lg sm:text-2xl text-zinc-400 tracking-wider select-none"
      >
        {getInitials(characterName)}
      </div>
    );
  }

  return (
    <div className="w-16 h-16 sm:w-24 sm:h-24 border border-zinc-800 bg-zinc-900 flex-shrink-0">
      {/* Next.js <Image> is banned per architecture rules, using standard <img> */}
      <img
        src={`https://images.evetech.net/characters/${normalizedId}/portrait?size=128`}
        alt={`${characterName} portrait`}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
  );
}
