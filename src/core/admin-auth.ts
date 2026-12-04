export const GROUP_ADMIN_SESSION_KEY = '100bcards-group-admin-v1';
export const GROUP_ADMIN_PASS_KEY = '100bcards-group-admin-pass-v1';
export const GROUP_ADMIN_DEFAULT_PASS = '100b-admin';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function safeLocal(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function safeSession(): StorageLike | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export function getGroupAdminPass(storage: StorageLike | null = safeLocal()): string {
  try {
    return storage?.getItem(GROUP_ADMIN_PASS_KEY) || GROUP_ADMIN_DEFAULT_PASS;
  } catch {
    return GROUP_ADMIN_DEFAULT_PASS;
  }
}

export function isGroupAdmin(session: StorageLike | null = safeSession()): boolean {
  try {
    return session?.getItem(GROUP_ADMIN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGroupAdminSession(on: boolean, session: StorageLike | null = safeSession()): void {
  try {
    if (!session) return;
    if (on) session.setItem(GROUP_ADMIN_SESSION_KEY, '1');
    else session.removeItem(GROUP_ADMIN_SESSION_KEY);
  } catch {
    // ignore private-mode storage errors
  }
}

// Extension seam: swap to server-backed account RBAC & session tokens in the Cloud Sync milestone.
export function verifyGroupAdminPass(code: string, storage: StorageLike | null = safeLocal()): boolean {
  return String(code || '').trim() === getGroupAdminPass(storage);
}

export function updateGroupAdminPass(
  newPass: string,
  storage: StorageLike | null = safeLocal(),
): { ok: true } | { ok: false; error: string } {
  const trimmed = String(newPass || '').trim();
  if (trimmed.length < 4) {
    return { ok: false, error: '口令长度需至少为 4 位' };
  }
  try {
    storage?.setItem(GROUP_ADMIN_PASS_KEY, trimmed);
  } catch {
    return { ok: false, error: '无法写入本地存储' };
  }
  return { ok: true };
}
