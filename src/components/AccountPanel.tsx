import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { cloud, type ApiResult } from '../sync/client';
import { ACCOUNT_PATTERN, PASSWORD_MIN, PASSWORD_MAX } from '../core/account-contract';
import { AdminPanel } from './AdminPanel';

const STATUS_LABELS: Record<string, string> = {
  local: '本地',
  pending: '待同步',
  syncing: '同步中',
  synced: '已同步',
  offline: '离线',
  conflict: '待选择',
  error: '未同步',
};

const DIALOG_STATUS_LABELS: Record<string, string> = {
  local: '本地档案',
  pending: '待同步',
  syncing: '同步中…',
  synced: '已同步',
  offline: '离线保存',
  conflict: '进度有冲突',
  error: '同步未完成',
};

function formatCountdown(seconds: number) {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AccountPanel() {
  const state = useSyncExternalStore(cloud.subscribe, cloud.getSnapshot);
  const [open, setOpen] = useState(false);
  const [register, setRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [invitation, setInvitation] = useState('');
  const [answer, setAnswer] = useState('');
  const [captcha, setCaptcha] = useState<ApiResult<'createCaptcha'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [bindCode, setBindCode] = useState<ApiResult<'createQqBindCode'> | null>(null);
  const [bindNow, setBindNow] = useState(Date.now());
  const [copiedCode, setCopiedCode] = useState(false);
  const [unbindArmed, setUnbindArmed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('100bcards-account', show);
    return () => window.removeEventListener('100bcards-account', show);
  }, []);

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setRepeat('');
      setInvitation('');
      setAnswer('');
      setCaptcha(null);
      setError('');
      setConfirm(false);
      setBindCode(null);
      setCopiedCode(false);
      setUnbindArmed(false);
    }
  }, [open]);

  useEffect(() => {
    setAvatarFailed(false);
    setBindCode(null);
    setUnbindArmed(false);
  }, [state.user?.qq, state.user?.qqBoundAt, state.user?.qqAvatarUrl]);

  useEffect(() => {
    if (!bindCode) return;
    setBindNow(Date.now());
    const timer = window.setInterval(() => {
      const now = Date.now();
      setBindNow(now);
      if (now >= bindCode.expiresAt) setBindCode(null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [bindCode]);

  if (!state.enabled) return <span aria-hidden="true" />;

  const refreshCaptcha = async () => {
    setCaptcha(null);
    setAnswer('');
    setCaptcha(await cloud.captcha());
  };

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const generateBindCode = async () => {
    setCopiedCode(false);
    setUnbindArmed(false);
    const issued = await cloud.createQqBindCode();
    setBindCode(issued);
    setBindNow(Date.now());
  };

  const copyBindCode = async () => {
    if (!bindCode) return;
    await navigator.clipboard.writeText(bindCode.code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const statusTone = state.status || 'local';
  const shortStatus = STATUS_LABELS[statusTone] || '本地';
  const fullStatus = DIALOG_STATUS_LABELS[statusTone] || '本地档案';
  const alertText = error || (state.conflict ? '' : state.message);
  const monogram = (state.user?.username || '档').slice(0, 1).toUpperCase();
  const qqAvatarUrl = state.user?.qqAvatarUrl && !avatarFailed ? state.user.qqAvatarUrl : null;
  const remainingSec = bindCode ? Math.max(0, Math.ceil((bindCode.expiresAt - bindNow) / 1000)) : 0;

  return (
    <>
      <button
        type="button"
        className={`cloud-account-btn tone-${statusTone}${qqAvatarUrl ? ' has-avatar' : ''}`}
        onClick={() => setOpen(true)}
        aria-label="账号与云存档"
      >
        {qqAvatarUrl ? (
          <img
            className="cloud-btn-avatar"
            src={qqAvatarUrl}
            alt=""
            onError={() => setAvatarFailed(true)}
          />
        ) : (
          <i className="cloud-dot" aria-hidden="true" />
        )}
        <span className="cloud-account-name">{state.user ? state.user.username : '云存档'}</span>
        <small>{shortStatus}</small>
      </button>

      {createPortal(
        <dialog
          ref={dialog}
          className="cloud-dialog"
          aria-labelledby="cloudTitle"
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              const r = e.currentTarget.getBoundingClientRect();
              if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
                dialog.current?.close();
              }
            }
          }}
        >
          <div className="cloud-dialog-head">
            <div className="cloud-head-title">
              <h2 id="cloudTitle">云存档</h2>
              {state.ready && (
                <span className={`cloud-status-pill tone-${statusTone}`} role="status">
                  <i className="cloud-dot" aria-hidden="true" />
                  <span>{fullStatus}</span>
                  {state.lastSync && (
                    <time>{new Date(state.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                  )}
                </span>
              )}
            </div>
            <button
              type="button"
              className="cloud-close-btn"
              aria-label="关闭"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </div>

          <div className="cloud-dialog-body">
            {!state.ready ? (
              <p className="cloud-lead">正在读取本地档案…</p>
            ) : !state.user ? (
              <form
                className="cloud-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    if (register) {
                      if (!captcha) throw new Error('请先刷新图片验证码');
                      try {
                        await cloud.register({
                          username,
                          password,
                          passwordConfirmation: repeat,
                          invitation,
                          captchaId: captcha.id,
                          captchaAnswer: answer,
                        });
                      } catch (err) {
                        await refreshCaptcha().catch(() => {});
                        throw err;
                      }
                    } else {
                      await cloud.signIn(username, password);
                    }
                    setPassword('');
                    setRepeat('');
                    setInvitation('');
                    setAnswer('');
                    setCaptcha(null);
                  });
                }}
              >
                <p className="cloud-lead">不登录也能正常玩，登录后可多设备同步进度。</p>

                <div className="grp-mode-tabs cloud-mode-tabs" role="group" aria-label="登录方式">
                  <button
                    type="button"
                    aria-pressed={!register}
                    disabled={busy}
                    onClick={() => {
                      setRegister(false);
                      setError('');
                      setRepeat('');
                      setInvitation('');
                      setAnswer('');
                      setCaptcha(null);
                    }}
                  >
                    账号登录
                  </button>
                  <button
                    type="button"
                    aria-pressed={register}
                    disabled={busy}
                    onClick={() => {
                      setRegister(true);
                      void run(refreshCaptcha);
                    }}
                  >
                    邀请码注册
                  </button>
                </div>

                <div className="cloud-field">
                  <label className="grp-label" htmlFor="cloudUsername">
                    账号<span>3–32 位字母、数字或下划线</span>
                  </label>
                  <input
                    id="cloudUsername"
                    className="grp-input"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="输入账号名"
                    pattern={ACCOUNT_PATTERN}
                    minLength={3}
                    maxLength={32}
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={busy}
                  />
                </div>

                <div className={register ? 'cloud-field-row' : 'cloud-field'}>
                  <div className="cloud-field">
                    <label className="grp-label" htmlFor="cloudPassword">
                      密码{register && <span>8 位以上</span>}
                    </label>
                    <input
                      id="cloudPassword"
                      className="grp-input"
                      type="password"
                      autoComplete={register ? 'new-password' : 'current-password'}
                      placeholder={register ? '设置密码' : '输入密码'}
                      minLength={PASSWORD_MIN}
                      maxLength={PASSWORD_MAX}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={busy}
                    />
                  </div>
                  {register && (
                    <div className="cloud-field">
                      <label className="grp-label" htmlFor="cloudPasswordRepeat">
                        确认密码
                      </label>
                      <input
                        id="cloudPasswordRepeat"
                        className="grp-input"
                        type="password"
                        autoComplete="new-password"
                        placeholder="再输入一次"
                        minLength={PASSWORD_MIN}
                        maxLength={PASSWORD_MAX}
                        required
                        value={repeat}
                        onChange={(e) => setRepeat(e.target.value)}
                        disabled={busy}
                      />
                    </div>
                  )}
                </div>

                {register && (
                  <>
                    <div className="cloud-field">
                      <label className="grp-label" htmlFor="cloudInvitation">
                        邀请码
                      </label>
                      <input
                        id="cloudInvitation"
                        className="grp-input cloud-mono-input"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="向管理员获取邀请码"
                        required
                        maxLength={64}
                        value={invitation}
                        onChange={(e) => setInvitation(e.target.value)}
                        disabled={busy}
                      />
                    </div>

                    <div className="cloud-field">
                      <label className="grp-label" htmlFor="cloudCaptcha">
                        验证码<span>不区分大小写</span>
                      </label>
                      <div className="cloud-captcha-row">
                        <div className="cloud-captcha">
                          {captcha ? (
                            <img src={captcha.imageUrl} width="180" height="64" alt="图片验证码，请读出五位字母或数字" />
                          ) : (
                            <span className="cloud-captcha-loading">加载中…</span>
                          )}
                          <button
                            type="button"
                            className="cloud-btn-ghost"
                            disabled={busy}
                            onClick={() => void run(refreshCaptcha)}
                          >
                            换一张
                          </button>
                        </div>
                        <input
                          id="cloudCaptcha"
                          className="grp-input cloud-captcha-input"
                          autoComplete="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          placeholder="5 位字符"
                          minLength={5}
                          maxLength={5}
                          required
                          value={answer}
                          onChange={(e) => setAnswer(e.target.value)}
                          disabled={busy}
                        />
                      </div>
                    </div>

                    <p className="cloud-hint">暂不支持找回密码，注册后请记好账号密码。</p>
                  </>
                )}

                <div className="cloud-submit-row">
                  <button
                    className="cloud-btn-primary"
                    disabled={busy || (register && !captcha)}
                    type="submit"
                  >
                    {busy ? '请稍候…' : register ? '注册并登录' : '登录'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="cloud-signed-in">
                <div className="cloud-profile-card">
                  <div className={`cloud-avatar-badge${qqAvatarUrl ? ' has-photo' : ''}`}>
                    {qqAvatarUrl ? (
                      <img
                        className="cloud-avatar-img"
                        src={qqAvatarUrl}
                        alt={`${state.user.username} 的 QQ 头像`}
                        onError={() => setAvatarFailed(true)}
                      />
                    ) : (
                      <span aria-hidden="true">{monogram}</span>
                    )}
                  </div>
                  <div className="cloud-profile-meta">
                    <p className="cloud-identity">
                      <strong>{state.user.username}</strong>
                      {state.admin && <span className="cloud-role-tag">管理员</span>}
                    </p>
                    <small>
                      {state.user.qq ? `QQ ${state.user.qq} · ` : ''}
                      {state.owner === state.user.id ? '云同步已开启' : '尚未选择同步进度'}
                    </small>
                  </div>
                </div>

                {state.owner !== state.user.id ? (
                  <div className="cloud-section-card">
                    <h3>选择要使用的进度</h3>
                    <p className="cloud-hint">原游客本地档案会单独保留，不会丢失。</p>
                    <div className="cloud-stack-actions">
                      <button
                        type="button"
                        className="cloud-btn-primary"
                        disabled={busy}
                        onClick={() => void run(() => cloud.enroll('device'))}
                      >
                        使用本机进度并启用同步
                      </button>
                      <button
                        type="button"
                        className="cloud-btn-secondary"
                        disabled={busy || !state.remote?.payload}
                        onClick={() => void run(() => cloud.enroll('cloud'))}
                      >
                        载入云端进度
                      </button>
                      <button
                        type="button"
                        className="cloud-btn-ghost"
                        disabled={busy}
                        onClick={() => void run(() => cloud.resumeAccount())}
                      >
                        继续此账号的本机档案
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="cloud-section-card">
                    <p className="cloud-hint">进度会自动同步，群友问卷仅自己可见。</p>
                    <div className="cloud-actions">
                      <button
                        type="button"
                        className="cloud-btn-primary"
                        disabled={busy}
                        onClick={() => void run(() => cloud.reconcile())}
                      >
                        立即同步
                      </button>
                      <button
                        type="button"
                        className="cloud-btn-secondary"
                        onClick={() => cloud.exportData()}
                      >
                        导出进度
                      </button>
                      <button
                        type="button"
                        className="cloud-btn-secondary"
                        onClick={() => void run(() => cloud.exportRecoveries())}
                      >
                        恢复副本
                      </button>
                    </div>
                  </div>
                )}

                <div className="cloud-section-card cloud-qq-card">
                  <div className="cloud-bind-head">
                    <h3>QQ 绑定</h3>
                    <span className={`cloud-tag ${state.user.qq ? 'ok' : 'off'}`}>
                      {state.user.qq ? '已绑定' : '未绑定'}
                    </span>
                  </div>
                  {state.user.qq ? (
                    <>
                      <p className="cloud-hint">
                        已绑定 <strong>QQ {state.user.qq}</strong>，账号头像与群友卡会自动同步使用。
                      </p>
                      <div className="cloud-actions">
                        <button
                          type="button"
                          className="cloud-btn-secondary"
                          disabled={busy}
                          onClick={() => void run(generateBindCode)}
                        >
                          {bindCode ? '刷新换绑凭证' : '生成换绑凭证'}
                        </button>
                        <button
                          type="button"
                          className={unbindArmed ? 'cloud-btn-danger' : 'cloud-btn-ghost'}
                          disabled={busy}
                          onClick={() => {
                            if (!unbindArmed) {
                              setUnbindArmed(true);
                              return;
                            }
                            void run(async () => {
                              await cloud.unbindQq();
                              setUnbindArmed(false);
                              setBindCode(null);
                            });
                          }}
                        >
                          {unbindArmed ? '确认解绑' : '解除绑定'}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="cloud-hint">
                        在群内发送 <code>/绑定</code>，按提示发送账号名 <strong>{state.user.username}</strong> 与一次性凭证完成绑定。
                      </p>
                      {!bindCode && (
                        <div className="cloud-actions">
                          <button
                            type="button"
                            className="cloud-btn-secondary"
                            disabled={busy}
                            onClick={() => void run(generateBindCode)}
                          >
                            生成绑定凭证
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {bindCode && (
                    <div className="cloud-bind-voucher">
                      <div className="cloud-bind-voucher-top">
                        <code className="cloud-bind-code" id="cloudQqBindCode">
                          {bindCode.code}
                        </code>
                        <span className="cloud-bind-timer">剩余 {formatCountdown(remainingSec)}</span>
                      </div>
                      <p className="cloud-hint">一次性有效，群内校验通过后头像会自动刷新。</p>
                      <div className="cloud-actions">
                        <button
                          type="button"
                          className="cloud-btn-primary"
                          disabled={busy}
                          onClick={() => void run(copyBindCode)}
                        >
                          {copiedCode ? '已复制凭证' : '复制凭证'}
                        </button>
                        <button
                          type="button"
                          className="cloud-btn-ghost"
                          disabled={busy}
                          onClick={() => void run(generateBindCode)}
                        >
                          重新生成
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {state.conflict && (
                  <div className="cloud-conflict">
                    <h3>发现两份不同进度</h3>
                    <p>选一份继续，另一份会先备份在本机。</p>
                    <div className="cloud-actions">
                      <button
                        type="button"
                        className="cloud-btn-primary"
                        disabled={busy || !state.conflict.payload}
                        onClick={() => void run(() => cloud.resolve('cloud'))}
                      >
                        采用云端进度
                      </button>
                      <button
                        type="button"
                        className="cloud-btn-secondary"
                        disabled={busy}
                        onClick={() => void run(() => cloud.resolve('device'))}
                      >
                        采用本机进度
                      </button>
                      <button
                        type="button"
                        className="cloud-btn-ghost"
                        onClick={() => cloud.exportData('cloud')}
                      >
                        导出云端
                      </button>
                    </div>
                  </div>
                )}

                {state.admin && open && <AdminPanel />}

                <div className="cloud-footer-bar">
                  <button
                    type="button"
                    className="cloud-btn-secondary"
                    disabled={busy}
                    onClick={() => void run(() => cloud.logout())}
                  >
                    退出账号
                  </button>
                </div>

                {state.owner === state.user.id && (
                  <details className="cloud-danger">
                    <summary>
                      <span>云端数据管理</span>
                      <svg className="cloud-chevron" viewBox="0 0 16 16" aria-hidden="true">
                        <path
                          d="M4.5 6.2 8 9.8l3.5-3.6"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </summary>
                    <div className="cloud-danger-body">
                      <p className="cloud-hint">
                        重置云存档会保留群友卡；删除账号会同时撤回群友卡。操作前建议先导出备份。
                      </p>
                      <label className="grp-check">
                        <input
                          type="checkbox"
                          checked={confirm}
                          onChange={(e) => setConfirm(e.target.checked)}
                        />
                        <span>我已了解并做好备份</span>
                      </label>
                      <div className="cloud-actions">
                        <button
                          type="button"
                          className="cloud-btn-danger"
                          disabled={!confirm || busy}
                          onClick={() => void run(() => cloud.resetCloud())}
                        >
                          重置云存档
                        </button>
                        <button
                          type="button"
                          className="cloud-btn-danger"
                          disabled={!confirm || busy}
                          onClick={() => void run(() => cloud.deleteAccount())}
                        >
                          删除账号
                        </button>
                      </div>
                    </div>
                  </details>
                )}
              </div>
            )}

            {alertText && (
              <p className="grp-error-msg cloud-alert" role="alert">
                {alertText}
              </p>
            )}
          </div>
        </dialog>,
        document.body
      )}
    </>
  );
}
