import { describe, expect, it } from 'vitest';
import {
  GROUP_ADMIN_DEFAULT_PASS,
  getGroupAdminPass,
  isGroupAdmin,
  setGroupAdminSession,
  updateGroupAdminPass,
  verifyGroupAdminPass,
  type StorageLike,
} from '../admin-auth';

function memStorage(): StorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

describe('admin-auth', () => {
  it('defaults to locked session and default local preview passphrase', () => {
    const local = memStorage();
    const session = memStorage();
    expect(isGroupAdmin(session)).toBe(false);
    expect(getGroupAdminPass(local)).toBe(GROUP_ADMIN_DEFAULT_PASS);
    expect(verifyGroupAdminPass(GROUP_ADMIN_DEFAULT_PASS, local)).toBe(true);
    expect(verifyGroupAdminPass('wrong-pass', local)).toBe(false);
  });

  it('supports unlocking, locking, and updating local passphrase with min length guard', () => {
    const local = memStorage();
    const session = memStorage();
    setGroupAdminSession(true, session);
    expect(isGroupAdmin(session)).toBe(true);
    setGroupAdminSession(false, session);
    expect(isGroupAdmin(session)).toBe(false);

    expect(updateGroupAdminPass('123', local).ok).toBe(false);
    expect(updateGroupAdminPass('secret-2026', local).ok).toBe(true);
    expect(verifyGroupAdminPass(GROUP_ADMIN_DEFAULT_PASS, local)).toBe(false);
    expect(verifyGroupAdminPass('secret-2026', local)).toBe(true);
  });
});
