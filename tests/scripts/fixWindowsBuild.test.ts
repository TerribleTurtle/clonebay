import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixWindowsBuild } from '../../scripts/fix-windows-build.mjs';

describe('scripts/fix-windows-build.mjs', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(os.tmpdir(), 'clonebay-winbuild-'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('recursively flattens 1-level and deeply nested __next.*/**/__PAGE__.txt directories and removes empty directories bottom-up', () => {
    // 1-level route: out/settings/__next.settings/__PAGE__.txt
    const settingsNextDir = path.join(tmpDir, 'settings', '__next.settings');
    mkdirSync(settingsNextDir, { recursive: true });
    writeFileSync(path.join(settingsNextDir, '__PAGE__.txt'), 'settings-rsc-payload', 'utf8');
    writeFileSync(path.join(tmpDir, 'settings', 'index.html'), '<html>settings</html>', 'utf8');

    // 2-level nested routes: out/auth/login/__next.auth/login/__PAGE__.txt & out/auth/callback/__next.auth/callback/__PAGE__.txt
    const loginNestedDir = path.join(tmpDir, 'auth', 'login', '__next.auth', 'login');
    mkdirSync(loginNestedDir, { recursive: true });
    writeFileSync(path.join(loginNestedDir, '__PAGE__.txt'), 'auth-login-rsc', 'utf8');
    writeFileSync(path.join(loginNestedDir, '_head.txt'), 'auth-login-head', 'utf8');

    const callbackNestedDir = path.join(tmpDir, 'auth', 'callback', '__next.auth', 'callback');
    mkdirSync(callbackNestedDir, { recursive: true });
    writeFileSync(path.join(callbackNestedDir, '__PAGE__.txt'), 'auth-callback-rsc', 'utf8');

    // 3-level nested route: out/a/b/c/__next.a/b/c/__PAGE__.txt
    const deepNestedDir = path.join(tmpDir, 'a', 'b', 'c', '__next.a', 'b', 'c');
    mkdirSync(deepNestedDir, { recursive: true });
    writeFileSync(path.join(deepNestedDir, '__PAGE__.txt'), 'deep-rsc', 'utf8');

    fixWindowsBuild(tmpDir);

    // Flattened target files exist with intact contents
    expect(readFileSync(path.join(tmpDir, 'settings', '__next.settings.__PAGE__.txt'), 'utf8')).toBe(
      'settings-rsc-payload'
    );
    expect(readFileSync(path.join(tmpDir, 'settings', 'index.html'), 'utf8')).toBe(
      '<html>settings</html>'
    );
    expect(
      readFileSync(path.join(tmpDir, 'auth', 'login', '__next.auth.login.__PAGE__.txt'), 'utf8')
    ).toBe('auth-login-rsc');
    expect(
      readFileSync(path.join(tmpDir, 'auth', 'login', '__next.auth.login._head.txt'), 'utf8')
    ).toBe('auth-login-head');
    expect(
      readFileSync(
        path.join(tmpDir, 'auth', 'callback', '__next.auth.callback.__PAGE__.txt'),
        'utf8'
      )
    ).toBe('auth-callback-rsc');
    expect(
      readFileSync(path.join(tmpDir, 'a', 'b', 'c', '__next.a.b.c.__PAGE__.txt'), 'utf8')
    ).toBe('deep-rsc');

    // Empty __next.* directories and intermediate subdirectories are removed bottom-up
    expect(existsSync(settingsNextDir)).toBe(false);
    expect(existsSync(path.join(tmpDir, 'auth', 'login', '__next.auth'))).toBe(false);
    expect(existsSync(path.join(tmpDir, 'auth', 'callback', '__next.auth'))).toBe(false);
    expect(existsSync(path.join(tmpDir, 'a', 'b', 'c', '__next.a'))).toBe(false);

    // Idempotent second run leaves flattened files untouched
    fixWindowsBuild(tmpDir);
    expect(
      readFileSync(path.join(tmpDir, 'auth', 'login', '__next.auth.login.__PAGE__.txt'), 'utf8')
    ).toBe('auth-login-rsc');
  });
});
