import { Button, Flex, message as antMessage, Spin, Typography } from 'antd';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';
import { SessionExpiredError } from '@/api/session';
import {
  exchangeLoginCode,
  initialLoginError,
  takeInitialLoginCode,
} from '@/features/auth/googleLogin';
import { LoginPage } from '@/features/auth/LoginPage';
import { MeetingSession } from '@/features/meetings/MeetingSession';
import { parseMeetHash } from '@/features/meetings/meet';
import { parseSheetHash } from '@/features/docs/sheet';
import { SheetSession } from '@/features/docs/SheetSession';
import { queryClient } from '@/lib/queryClient';
import { AppTheme } from '@/theme/AppTheme';
import { PwaUpdateBanner } from '@/components/PwaUpdateBanner';
import { dropPushSubscription } from '@/lib/push';
import type { User } from '@/types';

const ChatPage = lazy(async () => {
  const mod = await import('@/features/chat/ChatPage');
  return { default: mod.ChatPage };
});

type Boot = 'loading' | 'ready' | 'offline';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [boot, setBoot] = useState<Boot>('loading');
  const [meet, setMeet] = useState(() => parseMeetHash());
  const [sheet, setSheet] = useState(() => parseSheetHash());

  const [loginError, setLoginError] = useState(initialLoginError);
  const booted = useRef(false);

  const loadSession = useCallback(async (loginCode?: string) => {
    setBoot('loading');
    if (loginCode) {
      try {
        const session = await exchangeLoginCode(loginCode);
        setUser(session.user);
        setBoot('ready');
        return;
      } catch (err) {
        setLoginError(err instanceof Error ? err.message : 'Không đăng nhập được.');
      }
    }
    try {
      const session = await api.session();
      setUser(session.user);
      setBoot('ready');
    } catch (err) {
      setBoot(err instanceof SessionExpiredError ? 'ready' : 'offline');
    }
  }, []);

  useEffect(() => {
    // StrictMode chạy effect hai lần: lần hai gọi session() song song với lúc đổi mã Google, 401 sẽ đăng xuất luôn
    if (booted.current) {
      return;
    }
    booted.current = true;
    // Dọn dữ liệu phiên của bản cũ
    localStorage.removeItem('chatvcb.token');
    localStorage.removeItem('chatvcb.user');
    void loadSession(takeInitialLoginCode());
  }, [loadSession]);

  useEffect(() => {
    const onHash = () => {
      setMeet(parseMeetHash());
      setSheet(parseSheetHash());
    };
    const onUnauthorized = () => {
      // Keep the push subscription: it is shared by every tab and installed window of this site, and BE already
      // stops pushing to a dead session (PushService.withLiveSession). The next login re-binds this device.
      queryClient.clear();
      setUser(null);
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('chatvcb:unauthorized', onUnauthorized);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('chatvcb:unauthorized', onUnauthorized);
    };
  }, []);

  useEffect(() => {
    const onUserRefreshed = (event: Event) => {
      const detail = (event as CustomEvent<User>).detail;
      if (detail) {
        setUser(detail);
      }
    };
    window.addEventListener('chatvcb:user-refreshed', onUserRefreshed);
    return () => window.removeEventListener('chatvcb:user-refreshed', onUserRefreshed);
  }, []);

  useEffect(() => {
    if (!user && !meet && !sheet) {
      void import('@/features/chat/ChatPage');
    }
  }, [meet, sheet, user]);

  return (
    <AppTheme>
      <PwaUpdateBanner />
      {boot === 'loading' ? (
        <div className="login-shell">
          <Spin size="large" />
        </div>
      ) : boot === 'offline' ? (
        <div className="login-shell">
          <Flex vertical align="center" gap={12}>
            <Typography.Text>Không kết nối được máy chủ</Typography.Text>
            <Button type="primary" onClick={() => void loadSession()}>
              Thử lại
            </Button>
          </Flex>
        </div>
      ) : !user ? (
        <LoginPage
          initialError={loginError}
          onLoggedIn={(next) => {
            setLoginError('');
            setUser(next.user);
          }}
        />
      ) : (
        <Suspense
          fallback={
            <div className="login-shell">
              <Spin size="large" />
            </div>
          }
        >
          {sheet ? (
            <SheetSession user={user} />
          ) : meet ? (
            <MeetingSession user={user} code={meet.code} />
          ) : (
          <ChatPage
            user={user}
            onUserUpdate={(next) => setUser(next.user)}
            onLogout={async () => {
              try {
                // Gỡ Web Push của máy này khi phiên còn sống, để người sau dùng máy không nhận tin của mình
                await dropPushSubscription();
                await api.logout();
                queryClient.clear();
                setUser(null);
              } catch {
                // JS không xóa được cookie httpOnly: báo lỗi thay vì giả vờ đã thoát
                void antMessage.error('Không đăng xuất được, thử lại.');
              }
            }}
          />
          )}
        </Suspense>
      )}
    </AppTheme>
  );
}
