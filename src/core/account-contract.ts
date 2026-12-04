export const ACCOUNT_PATTERN = '[A-Za-z0-9_]{3,32}';
export const QQ_PATTERN = '[1-9][0-9]{4,11}';
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const INVITE_BATCH_MAX = 100;
export const CAPTCHA_LENGTH = 5;
export const QQ_BIND_TTL_MS = 5 * 60 * 1000;
export const normalizeAccount = (value: string) => value.trim().toLowerCase();
export const normalizeQq = (value: string) => value.trim();
