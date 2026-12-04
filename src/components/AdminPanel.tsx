import { useState } from 'react';
import { cloud, type ApiBody, type ApiResult } from '../sync/client';
import { INVITE_BATCH_MAX } from '../core/account-contract';

const formatTime = (value: number) =>
  new Date(value).toLocaleString([], {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

export function AdminPanel() {
  const [page, setPage] = useState<ApiResult<'listInvitations'> | null>(null);
  const [tokens, setTokens] = useState<ApiResult<'listAdminTokens'>['items']>([]);
  const [count, setCount] = useState('5');
  const [days, setDays] = useState('7');
  const [label, setLabel] = useState('');
  const [tokenDays, setTokenDays] = useState('30');
  const [issued, setIssued] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = async (before?: number) => {
    const [invitations, credentials] = await Promise.all([
      cloud.api<ApiResult<'listInvitations'>>(`/admin/invitations${before ? `?before=${before}` : ''}`),
      cloud.api<ApiResult<'listAdminTokens'>>('/admin/tokens'),
    ]);
    setPage(invitations);
    setTokens(credentials.items);
  };

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setMessage('');
    try {
      await work();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const issueInvites = async () => {
    setIssued('');
    const body: ApiBody<'createInvitations'> = { count: Number(count), expiresInDays: Number(days) };
    const result = await cloud.api<ApiResult<'createInvitations'>>('/admin/invitations', 'POST', body);
    setIssued(result.codes.join('\n'));
    await refresh();
  };

  const issueToken = async () => {
    setToken('');
    const body: ApiBody<'createAdminToken'> = { label, expiresInDays: Number(tokenDays) };
    const result = await cloud.api<ApiResult<'createAdminToken'>>('/admin/tokens', 'POST', body);
    setToken(result.token);
    setLabel('');
    await refresh();
  };

  return (
    <details
      className="cloud-admin"
      onToggle={(e) => {
        if (e.currentTarget.open) void run(() => refresh());
        else {
          setIssued('');
          setToken('');
          setMessage('');
        }
      }}
    >
      <summary>
        <span>管理员 · 邀请码与 API</span>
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

      <div className="cloud-admin-body">
        <form
          className="cloud-admin-section"
          onSubmit={(e) => {
            e.preventDefault();
            void run(issueInvites);
          }}
        >
          <h3>批量生成邀请码</h3>
          <div className="cloud-inline-form">
            <label className="grp-label" htmlFor="adminInviteCount">
              数量
              <input
                className="grp-input"
                id="adminInviteCount"
                type="number"
                min={1}
                max={INVITE_BATCH_MAX}
                required
                value={count}
                onChange={(e) => setCount(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="grp-label" htmlFor="adminInviteDays">
              有效天数
              <input
                className="grp-input"
                id="adminInviteDays"
                type="number"
                min={1}
                max={30}
                required
                value={days}
                onChange={(e) => setDays(e.target.value)}
                disabled={busy}
              />
            </label>
            <button type="submit" className="cloud-btn-primary cloud-inline-submit" disabled={busy}>
              生成邀请码
            </button>
          </div>
        </form>

        {issued && (
          <div className="cloud-issued">
            <label className="grp-label" htmlFor="adminIssuedInvites">
              本批邀请码<span>仅展示这一次，请及时复制</span>
            </label>
            <textarea
              id="adminIssuedInvites"
              className="grp-input"
              readOnly
              rows={Math.min(8, issued.split('\n').length)}
              value={issued}
            />
            <div className="cloud-actions">
              <button
                type="button"
                className="cloud-btn-secondary"
                onClick={() =>
                  void run(async () => {
                    await navigator.clipboard.writeText(issued);
                    setMessage('已复制邀请码');
                  })
                }
              >
                复制全部
              </button>
              <button type="button" className="cloud-btn-ghost" onClick={() => setIssued('')}>
                收起明文
              </button>
            </div>
          </div>
        )}

        <div className="cloud-list-head">
          <h4>邀请码记录</h4>
          <div className="cloud-list-tools">
            <button
              type="button"
              className="cloud-btn-ghost"
              disabled={busy}
              onClick={() => void run(() => refresh())}
            >
              刷新
            </button>
            {page?.nextCursor && (
              <button
                type="button"
                className="cloud-btn-ghost"
                disabled={busy}
                onClick={() => void run(() => refresh(page.nextCursor!))}
              >
                更早记录
              </button>
            )}
          </div>
        </div>

        <ul className="cloud-admin-list" aria-label="邀请码记录">
          {page?.items.map((item) => {
            const active = !item.usedAt && !item.revokedAt && item.expiresAt > Date.now();
            const stateTag = item.usedAt
              ? '已使用'
              : item.revokedAt
                ? '已撤销'
                : item.expiresAt <= Date.now()
                  ? '已过期'
                  : '待使用';
            const stateTone = active ? 'ok' : item.usedAt ? 'used' : 'off';
            return (
              <li key={item.id}>
                <div className="cloud-record-info">
                  <div className="cloud-record-top">
                    <code>{item.hint}</code>
                    <span className={`cloud-tag ${stateTone}`}>{stateTag}</span>
                  </div>
                  <small>到期 {formatTime(item.expiresAt)}</small>
                </div>
                {active && (
                  <button
                    type="button"
                    className="cloud-btn-ghost cloud-revoke-btn"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await cloud.api(`/admin/invitations/${item.id}`, 'DELETE', {});
                        await refresh();
                      })
                    }
                  >
                    撤销
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {page && !page.items.length && <p className="cloud-empty-row">还没有邀请码记录</p>}

        <form
          className="cloud-admin-section cloud-admin-divider"
          onSubmit={(e) => {
            e.preventDefault();
            void run(issueToken);
          }}
        >
          <h3>API 凭证</h3>
          <p className="cloud-hint">用于群机器人发码与校验 QQ 绑定，无权读写玩家存档或问卷。</p>
          <div className="cloud-inline-form cloud-token-form">
            <label className="grp-label" htmlFor="adminTokenLabel">
              用途名称
              <input
                className="grp-input"
                id="adminTokenLabel"
                placeholder="如：群机器人"
                maxLength={40}
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="grp-label" htmlFor="adminTokenDays">
              有效天数
              <input
                className="grp-input"
                id="adminTokenDays"
                type="number"
                min={1}
                max={90}
                required
                value={tokenDays}
                onChange={(e) => setTokenDays(e.target.value)}
                disabled={busy}
              />
            </label>
            <button className="cloud-btn-secondary cloud-inline-submit" disabled={busy} type="submit">
              创建凭证
            </button>
          </div>
        </form>

        {token && (
          <div className="cloud-issued">
            <label className="grp-label" htmlFor="adminIssuedToken">
              API 凭证<span>仅展示这一次，请妥善保存</span>
            </label>
            <textarea id="adminIssuedToken" className="grp-input" readOnly rows={3} value={token} />
            <div className="cloud-actions">
              <button
                type="button"
                className="cloud-btn-secondary"
                onClick={() =>
                  void run(async () => {
                    await navigator.clipboard.writeText(token);
                    setMessage('已复制凭证');
                  })
                }
              >
                复制凭证
              </button>
              <button type="button" className="cloud-btn-ghost" onClick={() => setToken('')}>
                收起明文
              </button>
            </div>
          </div>
        )}

        <ul className="cloud-admin-list" aria-label="API 凭证记录">
          {tokens.map((item) => {
            const active = !item.revokedAt && item.expiresAt > Date.now();
            const stateTag = item.revokedAt ? '已撤销' : item.expiresAt <= Date.now() ? '已过期' : '有效';
            return (
              <li key={item.id}>
                <div className="cloud-record-info">
                  <div className="cloud-record-top">
                    <strong>{item.label}</strong>
                    <span className={`cloud-tag ${active ? 'ok' : 'off'}`}>{stateTag}</span>
                  </div>
                  <small>
                    {item.prefix}… · 到期 {formatTime(item.expiresAt)}
                  </small>
                </div>
                {active && (
                  <button
                    type="button"
                    className="cloud-btn-ghost cloud-revoke-btn"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await cloud.api(`/admin/tokens/${item.id}`, 'DELETE', {});
                        setToken('');
                        await refresh();
                      })
                    }
                  >
                    撤销
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {message && (
          <p className="grp-error-msg cloud-admin-msg" role="status">
            {message}
          </p>
        )}
      </div>
    </details>
  );
}
