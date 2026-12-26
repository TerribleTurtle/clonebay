import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CharacterStatusBoard } from '../../../src/components/ui/CharacterStatusBoard';
import { TooltipProvider } from '../../../src/components/ui/tooltip';

const renderWithTooltips = (ui: React.ReactElement) =>
  render(<TooltipProvider delayDuration={200}>{ui}</TooltipProvider>);

describe('CharacterStatusBoard', () => {
  it('renders focusable status buttons with StatusGlyph and semantic classes', () => {
    const statuses = {
      skill: 'green' as const,
      pi: 'yellow' as const,
      indy: 'red' as const,
      mail: 'offline' as const,
      war: 'green' as const,
    };

    renderWithTooltips(
      <CharacterStatusBoard statuses={statuses} alerts={{ indy: ['No jobs running'] }} />
    );

    const skillBtn = screen.getByRole('button', { name: /SKILL/i });
    expect(skillBtn).toHaveClass('text-ink-secondary');

    const piBtn = screen.getByRole('button', { name: /PI/i });
    expect(piBtn).toHaveClass('text-status-yellow');

    const indyBtn = screen.getByRole('button', { name: /INDY/i });
    expect(indyBtn).toHaveClass('text-status-red');

    const mailBtn = screen.getByRole('button', { name: /MAIL/i });
    expect(mailBtn).toHaveClass('opacity-70');
  });

  it('hides indicators when visibility is toggled off', () => {
    const statuses = {
      skill: 'green' as const,
      pi: 'green' as const,
      indy: 'green' as const,
      mail: 'green' as const,
      war: 'green' as const,
    };
    const visibility = {
      trackSkills: false,
      trackPi: true,
      trackIndy: true,
      trackMail: true,
      trackWar: true,
    };
    renderWithTooltips(<CharacterStatusBoard statuses={statuses} visibility={visibility} />);

    expect(screen.queryByRole('button', { name: /SKILL/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PI/i })).toBeInTheDocument();
  });
});
