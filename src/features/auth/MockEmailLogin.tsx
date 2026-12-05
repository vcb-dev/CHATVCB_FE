import { Button, Divider, Input } from 'antd';
import { useState } from 'react';
import { api } from '@/api/client';
import type { User } from '@/types';

/**
 * TEMPORARY test-phase login: email only, every account shares this password in the DB.
 * LoginPage shows it only while BE `/auth/providers` says `password: true` (always in dev;
 * in production only with AUTH_PASSWORD_LOGIN=true), so unsetting that env hides it.
 */
const MOCK_PASSWORD = '123456';

type Props = {
  onLoggedIn: (payload: { user: User }) => void;
  onError: (message: string) => void;
};

export function MockEmailLogin({ onLoggedIn, onError }: Props) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    const value = email.trim();
    if (!value) {
      onError('Nhập email.');
      return;
    }
    onError('');
    setLoading(true);
    try {
      onLoggedIn(await api.devPasswordLogin(value, MOCK_PASSWORD));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không đăng nhập được.');
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <>
        <Divider plain style={{ fontSize: 12 }}>
          hoặc
        </Divider>
        <Button block onClick={() => setOpen(true)}>
          Đăng nhập bằng email
        </Button>
      </>
    );
  }

  return (
    <>
      <Divider plain style={{ fontSize: 12 }}>
        Đăng nhập bằng email (bản test)
      </Divider>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Input
          autoFocus
          placeholder="Email đã có trong hệ thống"
          value={email}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setEmail(event.target.value)}
          onPressEnter={() => void submit()}
        />
        <Button type="primary" block loading={loading} onClick={() => void submit()}>
          Đăng nhập
        </Button>
        <Button
          type="link"
          block
          onClick={() => {
            setOpen(false);
            onError('');
          }}
        >
          Quay lại
        </Button>
      </div>
    </>
  );
}
