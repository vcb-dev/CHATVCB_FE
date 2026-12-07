import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';
import type { User } from '@/types';
import { MockEmailLogin } from './MockEmailLogin';
import {
  exchangeLoginCode,
  isDesktopApp,
  parseDesktopCallback,
  startGoogleLogin,
} from './googleLogin';

type Props = {
  /** Lỗi BE gửi về sau khi chọn tài khoản Google (email chưa được cấp quyền...) */
  initialError?: string;
  onLoggedIn: (payload: { user: User }) => void;
};

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

export function LoginPage({ initialError = '', onLoggedIn }: Props) {
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const loggedIn = useRef(onLoggedIn);
  loggedIn.current = onLoggedIn;
  // BE decides which options show; if it cannot be reached, only Google is offered
  const providers = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: () => api.authProviders(),
    staleTime: 5 * 60_000,
    retry: 0,
  });
  const googleReady = providers.data?.google !== false;

  useEffect(() => {
    setError(initialError);
  }, [initialError]);

  useEffect(() => {
    // App desktop: trình duyệt hệ thống mở lại app bằng chatvcb://login?login_code=…
    return window.chatvcb?.onLoginCallback?.((url) => {
      const { code, error: reason } = parseDesktopCallback(url);
      setWaiting(false);
      if (!code) {
        setError(reason || 'Không đăng nhập được bằng Google.');
        return;
      }
      setError('');
      setLoading(true);
      exchangeLoginCode(code)
        .then((session) => loggedIn.current(session))
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Không đăng nhập được.');
        })
        .finally(() => setLoading(false));
    });
  }, []);

  function onGoogle() {
    setError('');
    if (isDesktopApp()) {
      setWaiting(true);
    } else {
      setLoading(true);
    }
    startGoogleLogin();
  }

  return (
    <div className="login-shell">
      <Card className="login-card" variant="borderless">
        <div
          className="login-brand"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'var(--ui-primary)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            C
          </div>
          <span
            style={{
              fontSize: 20,
              fontWeight: 700,
              color: 'var(--ui-text)',
              letterSpacing: '0.04em',
            }}
          >
            CHATVCB
          </span>
        </div>
        <Typography.Title level={2} style={{ margin: '0 0 8px', fontSize: 20 }}>
          Đăng nhập
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 20 }}>
          Dùng tài khoản Google đã được admin cấp quyền vào ChatVCB.
        </Typography.Paragraph>
        {error ? <Alert type="error" title={error} showIcon style={{ marginBottom: 16 }} /> : null}
        {waiting ? (
          <Alert
            type="info"
            title="Hoàn tất đăng nhập trên trình duyệt vừa mở, app sẽ tự vào."
            showIcon
            style={{ marginBottom: 16 }}
          />
        ) : null}
        <Button
          size="large"
          block
          icon={<GoogleIcon />}
          loading={loading}
          disabled={!googleReady}
          onClick={onGoogle}
        >
          {waiting ? 'Mở lại trang Google' : 'Đăng nhập bằng Google'}
        </Button>
        {providers.data?.password ? (
          <MockEmailLogin
            onError={setError}
            onLoggedIn={(session) => loggedIn.current(session)}
          />
        ) : null}
      </Card>
    </div>
  );
}
