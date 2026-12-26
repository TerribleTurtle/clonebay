import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { decodeAndValidateEveSsoJwt } from '../../../src/auth/esiAuth';
import { exchangeCodeForToken } from '../../../src/services/esi/ssoClient';
import { getAdjustedNow, resetGlobalPauseForTests } from '../../../src/services/esi/esiRateLimit';
import { EveSsoJwtPayloadSchema } from '../../../src/schemas/auth';
import mockOauth from '../../fixtures/mockOauth.json';

describe('ssoClient', () => {
  const mockClientId = 'client_123';
  const mockRedirectUri = 'http://localhost/callback';
  const mockCode = 'code_123';
  const mockCodeVerifier = 'verifier_123';

  const NOW_SEC = 1717424000;

  beforeEach(() => {
    resetGlobalPauseForTests();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW_SEC * 1000));
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    resetGlobalPauseForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const createMockToken = (payload: Record<string, unknown>) => {
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payloadStr = btoa(JSON.stringify(payload));
    const signature = btoa('signature');
    return `${header}.${payloadStr}.${signature}`;
  };

  const decodeFixtureJwtPayload = (): Record<string, unknown> => {
    const payloadSegment = mockOauth.access_token.split('.')[1];
    if (!payloadSegment) {
      throw new Error('Invalid mockOauth.access_token JWT fixture');
    }
    const normalized = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const validated = EveSsoJwtPayloadSchema.parse(JSON.parse(atob(padded)));
    return { ...validated };
  };

  const buildValidPayload = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
    ...decodeFixtureJwtPayload(),
    iss: 'login.eveonline.com',
    sub: 'CHARACTER:EVE:123456',
    name: 'Test Character',
    azp: mockClientId,
    aud: [mockClientId, 'EVE Online'],
    exp: NOW_SEC + 1200,
    scp: ['esi-skills.read_skills.v1'],
    ...overrides,
  });

  const mockTokenResponse = (payload: Record<string, unknown>) => {
    const mockResponse = {
      ...mockOauth,
      access_token: createMockToken(payload),
    };

    vi.mocked(fetch).mockImplementation(
      async () => new Response(JSON.stringify(mockResponse), { status: 200 })
    );

    return mockResponse;
  };

  it('should successfully exchange code and decode JWT base64 manually', async () => {
    const mockPayload = buildValidPayload();
    const mockResponse = mockTokenResponse(mockPayload);

    const result = await exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri);
    
    expect(result.characterId).toBe('123456');
    expect(result.characterName).toBe('Test Character');
    expect(result.accessToken).toBe(mockResponse.access_token);
    expect(result.scopes).toEqual(['esi-skills.read_skills.v1']);
  });

  it('normalizes single-string and omitted scp claims from EVE SSO JWT', async () => {
    mockTokenResponse(buildValidPayload({ scp: 'esi-wallet.read_character_wallet.v1' }));
    const singleResult = await exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri);
    expect(singleResult.scopes).toEqual(['esi-wallet.read_character_wallet.v1']);

    const noScpPayload = buildValidPayload();
    delete noScpPayload['scp'];
    mockTokenResponse(noScpPayload);
    const emptyResult = await exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri);
    expect(emptyResult.scopes).toEqual([]);
  });

  it('accepts https://login.eveonline.com issuer and aud-only client match', async () => {
    const payload = buildValidPayload({ iss: 'https://login.eveonline.com', aud: mockClientId });
    delete payload['azp'];
    mockTokenResponse(payload);

    const result = await exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri);
    expect(result.characterId).toBe('123456');
  });

  it('rejects untrusted or missing iss claim', async () => {
    mockTokenResponse(buildValidPayload({ iss: 'https://attacker.example.com' }));
    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow();

    const noIss = buildValidPayload();
    delete noIss['iss'];
    mockTokenResponse(noIss);
    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow();
  });

  it('rejects mismatched or missing azp and aud claims', async () => {
    mockTokenResponse(buildValidPayload({ azp: 'other_client_id' }));
    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow('azp');

    mockTokenResponse(buildValidPayload({ aud: ['EVE Online'] }));
    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow('aud');

    const missingAudience = buildValidPayload();
    delete missingAudience['azp'];
    delete missingAudience['aud'];
    mockTokenResponse(missingAudience);
    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow('azp or aud');
  });

  it('enforces Exact Zero Boundary on JWT exp claim (exp <= iat/nowSec rejects, exp > iat/nowSec passes)', async () => {
    mockTokenResponse(buildValidPayload({ iat: NOW_SEC, exp: NOW_SEC }));
    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow('expired');

    await expect(
      decodeAndValidateEveSsoJwt(createMockToken(buildValidPayload({ exp: NOW_SEC })), mockClientId)
    ).rejects.toThrow('expired');

    mockTokenResponse(buildValidPayload({ iat: NOW_SEC, exp: NOW_SEC + 1 }));
    const validAtPlusOne = await exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri);
    expect(validAtPlusOne.characterId).toBe('123456');
  });

  it('should fail loudly on network drop', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('Network drop'));

    await expect(exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri))
      .rejects.toThrow('Network error exchanging code for token');
  });

  it('should fail loudly on invalid scp scopes structure (Zod parsing error)', async () => {
    mockTokenResponse(buildValidPayload({ scp: { invalid: 'type' } }));

    await expect(exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri))
      .rejects.toThrow();
  });

  it('wraps malformed JSON in token response and JWT payload generically without echoing raw secrets', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response('not-json-containing-secret-xyz987', { status: 200 })
    );

    const tokenErr = await exchangeCodeForToken(
      mockCode,
      mockCodeVerifier,
      mockClientId,
      mockRedirectUri
    ).catch((e: unknown) => e);
    expect(tokenErr).toBeInstanceOf(Error);
    expect(tokenErr instanceof Error ? tokenErr.message : '').not.toContain('secret-xyz987');

    const badJwt = `${btoa('{"alg":"RS256"}')}.${btoa('{broken_json_secret_token_leak')}.${btoa('sig')}`;
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ ...mockOauth, access_token: badJwt }), { status: 200 })
    );

    const jwtErr = await exchangeCodeForToken(
      mockCode,
      mockCodeVerifier,
      mockClientId,
      mockRedirectUri
    ).catch((e: unknown) => e);
    expect(jwtErr).toBeInstanceOf(Error);
    expect(jwtErr instanceof Error ? jwtErr.message : '').toBe('Failed to decode JWT payload.');
    expect(jwtErr instanceof Error ? jwtErr.message : '').not.toContain('broken_json_secret_token_leak');
  });

  it('surfaces HTTP 502 status cleanly on HTML error pages and attaches AbortSignal timeout', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response('<html>502 Bad Gateway</html>', { status: 502 })
    );

    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow('Failed to fetch token: HTTP 502');

    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      'https://login.eveonline.com/v2/oauth/token',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('accepts fresh sign-in JWT under +25m fast client clock without Date header by deriving CCP time from exp - expires_in', async () => {
    const serverNowSec = NOW_SEC;
    const fastClientNowSec = serverNowSec + 25 * 60;
    vi.setSystemTime(new Date(fastClientNowSec * 1000));

    // Fresh sign-in with NO Date header (real browser CORS behavior) succeeds via exp - expires_in
    const validResponse = {
      ...mockOauth,
      expires_in: 1200,
      access_token: createMockToken(
        buildValidPayload({ iat: serverNowSec, exp: serverNowSec + 1200 })
      ),
    };
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(validResponse), { status: 200 })
    );

    const result = await exchangeCodeForToken(
      mockCode,
      mockCodeVerifier,
      mockClientId,
      mockRedirectUri
    );
    expect(result.characterId).toBe('123456');
    expect(Math.floor(getAdjustedNow() / 1000)).toBe(serverNowSec);

    // Exact Zero Boundary still rejects when exp === iat even with expires_in > 0 and no Date header
    const zeroExpResponse = {
      ...mockOauth,
      expires_in: 1200,
      access_token: createMockToken(buildValidPayload({ iat: serverNowSec, exp: serverNowSec })),
    };
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(zeroExpResponse), { status: 200 })
    );
    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow('expired');
  });

  it('rejects pre-epoch expired JWT without iat, enforces Date header Exact Zero Boundary, and aborts hung token exchange at 15s', async () => {
    // 1. Pre-epoch expired token with omitted iat (exp <= expires_in -> serverNowSec <= 0) must reject
    const preEpochPayload = buildValidPayload({ exp: 600 });
    delete preEpochPayload['iat'];
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ...mockOauth,
          expires_in: 1200,
          access_token: createMockToken(preEpochPayload),
        }),
        { status: 200 }
      )
    );
    await expect(
      exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri)
    ).rejects.toThrow('expired');

    // 2. Exact Zero Boundary on HTTP Date header referenceNowMs (exp === serverDateSec rejects; exp === serverDateSec + 1 passes)
    const serverDateMs = NOW_SEC * 1000;
    await expect(
      decodeAndValidateEveSsoJwt(
        createMockToken(buildValidPayload({ iat: NOW_SEC - 60, exp: NOW_SEC })),
        mockClientId,
        { referenceNowMs: serverDateMs }
      )
    ).rejects.toThrow('expired');

    const validAtDatePlusOne = await decodeAndValidateEveSsoJwt(
      createMockToken(buildValidPayload({ iat: NOW_SEC - 60, exp: NOW_SEC + 1 })),
      mockClientId,
      { referenceNowMs: serverDateMs }
    );
    expect(validAtDatePlusOne.characterId).toBe('123456');

    // 3. Actual 15s AbortController timeout fires and rejects hung exchangeCodeForToken
    vi.useFakeTimers();
    vi.mocked(fetch).mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        })
    );
    const pending = exchangeCodeForToken(mockCode, mockCodeVerifier, mockClientId, mockRedirectUri);
    const expectation = expect(pending).rejects.toThrow('Network error exchanging code for token');
    await vi.advanceTimersByTimeAsync(15_000);
    await expectation;
  });
});


