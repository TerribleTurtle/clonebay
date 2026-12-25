import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CharacterSettingsDialog } from '../../../src/components/ui/CharacterSettingsDialog';
import { CORE_CHORES_SCOPES, PI_SCOPE_READ_ONLY_NOTE } from '../../../src/config/scopePacks';
import { useCharacterConfigStore } from '../../../src/store/useCharacterConfigStore';

describe('CharacterSettingsDialog', () => {
  it('does not render when isOpen is false', () => {
    const { container } = render(
      <CharacterSettingsDialog characterId="char-1" isOpen={false} onClose={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders and defaults to General tab', () => {
    useCharacterConfigStore.setState({ configs: {} });
    
    render(
      <CharacterSettingsDialog characterId="char-1" isOpen={true} onClose={vi.fn()} />
    );
    expect(screen.getByRole('heading', { name: /Settings \/\/ char-1/i })).toBeInTheDocument();
    expect(screen.getByText('General Configuration')).toBeInTheDocument();
  });

  it('switches tabs and toggles visibility', () => {
    const mockOnClose = vi.fn();
    useCharacterConfigStore.setState({
      configs: { 123: { visibility: { trackSkills: true, trackPi: true, trackIndy: true, trackMail: true, trackWar: true }, overrides: {} } }
    });
    render(
      <CharacterSettingsDialog characterId="123" isOpen={true} onClose={mockOnClose} />
    );
    
    // Switch to Visibility Tab
    fireEvent.click(screen.getByRole('button', { name: /Visibility/i }));
    expect(screen.getByText('Module Visibility')).toBeInTheDocument();
    
    // Toggle SKILL_TRACKING
    const skillCheckbox = screen.getByLabelText('SKILL_TRACKING');
    expect(skillCheckbox).toBeInTheDocument();
    fireEvent.click(skillCheckbox);
    
    const config = useCharacterConfigStore.getState().configs[123];
    expect(config?.visibility.trackSkills).toBe(false);
  });

  it('renders characterName in heading when provided and applies truncate classes', () => {
    useCharacterConfigStore.setState({ configs: {} });
    render(
      <CharacterSettingsDialog characterId="char-1" characterName="Pilot Alpha" isOpen={true} onClose={vi.fn()} />
    );
    const heading = screen.getByRole('heading', { name: /Settings \/\/ Pilot Alpha/i });
    expect(heading).toBeInTheDocument();
    expect(heading).toHaveClass('truncate', 'min-w-0', 'pr-2');
  });

  it('applies overflow-hidden on outer body wrapper to pin tabs', () => {
    useCharacterConfigStore.setState({ configs: {} });
    const { container } = render(
      <CharacterSettingsDialog characterId="char-1" isOpen={true} onClose={vi.fn()} />
    );
    const bodyWrapper = container.querySelector('.max-h-\\[85vh\\]');
    expect(bodyWrapper).toBeInTheDocument();
    expect(bodyWrapper).toHaveClass('overflow-hidden');
  });

  it('defaults WAR_TRACKING to checked for unconfigured characters and toggles to false', () => {
    useCharacterConfigStore.setState({ configs: {} });
    render(
      <CharacterSettingsDialog characterId="char-unconfigured" isOpen={true} onClose={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Visibility/i }));
    const warCheckbox = screen.getByLabelText('WAR_TRACKING');
    expect(warCheckbox).toBeChecked();

    fireEvent.click(warCheckbox);
    expect(useCharacterConfigStore.getState().configs['char-unconfigured']?.visibility.trackWar).toBe(false);
  });

  it('displays OAuth scope packs, PI read-only explanation, and Add Scopes links for locked packs', () => {
    useCharacterConfigStore.setState({ configs: {} });
    render(
      <CharacterSettingsDialog
        characterId="2112345678"
        characterName="Pilot Alpha"
        grantedScopes={CORE_CHORES_SCOPES}
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Core Chores')).toBeInTheDocument();
    expect(screen.getByText('Intel & Comms')).toBeInTheDocument();
    expect(screen.getByText('Corp Director')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(PI_SCOPE_READ_ONLY_NOTE))).toBeInTheDocument();
    expect(screen.getByText('Enabled')).toBeInTheDocument();

    const addLinks = screen.getAllByRole('link', { name: /Add Scopes/i });
    expect(addLinks.map((el) => el.getAttribute('href'))).toEqual([
      '/auth/login?characterId=2112345678&packs=intel',
      '/auth/login?characterId=2112345678&packs=corp',
    ]);
  });
});
