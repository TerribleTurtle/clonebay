import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import PrivacyPage, { metadata as privacyMetadata } from '../../../src/routes/PrivacyPage';

describe('PrivacyPage', () => {
  it('links to /trust, /settings, and CCP authorized-apps revocation portal without legacy community URL', () => {
    render(<PrivacyPage />);

    const links = screen.getAllByRole('link');
    const hrefs = links.map((link) => link.getAttribute('href'));

    expect(hrefs).toContain('/trust');
    expect(hrefs).toContain('/settings');
    expect(hrefs).toContain('https://developers.eveonline.com/authorized-apps');
    expect(hrefs).not.toContain('https://community.eveonline.com');

    const ccpRevokeLink = links.find(
      (link) => link.getAttribute('href') === 'https://developers.eveonline.com/authorized-apps'
    );
    expect(ccpRevokeLink).toBeDefined();
    expect(ccpRevokeLink).toHaveAttribute('target', '_blank');
    expect(ccpRevokeLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('discloses plain-JSON IndexedDB storage, SDE/PKCE keys, and full debounce + 4-store wipe mechanics', () => {
    render(<PrivacyPage />);

    // Plain-JSON IndexedDB token disclosure + Same-Origin isolation
    expect(screen.getByText(/eve_auth_tokens/)).toBeInTheDocument();
    expect(screen.getByText(/plain JSON/i)).toBeInTheDocument();
    expect(screen.getByText(/without application-level encryption/i)).toBeInTheDocument();
    expect(screen.getByText(/Same-Origin Policy/i)).toBeInTheDocument();

    // IndexedDB SDE, name, notification, wallet journal, and ESI HTTP caches
    expect(screen.queryByText(/sde_type_\*/)).not.toBeInTheDocument();
    expect(screen.getByText(/sde_system_\*/)).toBeInTheDocument();
    expect(screen.getByText(/\/universe\/systems\/\*/)).toBeInTheDocument();
    expect(screen.getByText(/eve_name_cache/)).toBeInTheDocument();
    expect(screen.getByText(/eve_notifications_/)).toBeInTheDocument();
    expect(screen.getByText(/eve_wallet_journal_/)).toBeInTheDocument();
    expect(screen.queryByText(/game type icons|item icons/i)).not.toBeInTheDocument();

    // localStorage & sessionStorage keys (including oauth_state + code_verifier and clonebay-storage fields)
    expect(screen.getByText(/clonebay-storage/)).toBeInTheDocument();
    expect(screen.getByText(/mailContext/)).toBeInTheDocument();
    expect(screen.getByText(/structures/i, { selector: 'code' })).toBeInTheDocument();
    expect(screen.getByText(/clonebay-settings/)).toBeInTheDocument();
    expect(screen.getByText(/eve-character-config-storage/)).toBeInTheDocument();
    expect(screen.getByText(/eve-log-store/)).toBeInTheDocument();
    expect(screen.getByText(/eve_mock_mode/)).toBeInTheDocument();
    expect(screen.getByText(/oauth_state/)).toBeInTheDocument();
    expect(screen.getByText(/code_verifier/)).toBeInTheDocument();
    expect(screen.getByText(/oauth_pending_target/)).toBeInTheDocument();
    expect(screen.getByText(/oauth_auth_feedback/)).toBeInTheDocument();
    expect(screen.getByText(/^scopes$/, { selector: 'code' })).toBeInTheDocument();

    // Wipe mechanics: debounce cancellation + all 4 Zustand stores + standardized wipe label
    expect(screen.getAllByText(/Wipe All Local Browser Data/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/debounced persistence timers/i)).toBeInTheDocument();
    expect(screen.getByText(/useBoundStore/)).toBeInTheDocument();
    expect(screen.getByText(/useCharacterConfigStore/)).toBeInTheDocument();
    expect(screen.getByText(/useLogStore/)).toBeInTheDocument();
    expect(screen.getByText(/useSettingsStore/)).toBeInTheDocument();
    expect(privacyMetadata.alternates?.canonical).toBe('/privacy');
  });
});
