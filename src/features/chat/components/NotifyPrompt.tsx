import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, message } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { blockedNotifySteps, browserNotifyPermission, toggleNotify } from '@/lib/notify';
import { syncPushSubscription } from '@/lib/push';

/** Events the browser treats as a user gesture: Safari / iPhone / Firefox only allow the permission prompt inside one */
const GESTURES = ['click', 'touchend'] as const;

/**
 * Xin quyền thông báo mỗi lần vào web:
 * - Chưa hỏi: hộp xin quyền của trình duyệt hiện ở lần chạm đầu tiên trên trang (như vcbmanagement), mọi trình duyệt đều cho.
 * - Đã chặn: trình duyệt không cho trang hỏi lại, nên hiện các bước bật lại trong cài đặt. "Để sau" chỉ ẩn lần mở này.
 * - Bật lại xong quay về app: tự đăng ký Web Push, thanh nhắc tự ẩn.
 * Đã cho phép thì useChatNotifications tự đăng ký Web Push lúc mở app.
 */
export function NotifyPrompt() {
  const [permission, setPermission] = useState(browserNotifyPermission);
  const [later, setLater] = useState(false);
  const steps = useMemo(blockedNotifySteps, []);
  const previous = useRef(permission);

  // The user changes the permission in settings, then comes back to the app
  useEffect(() => {
    const refresh = () => setPermission(browserNotifyPermission());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    let status: PermissionStatus | null = null;
    void navigator.permissions
      ?.query({ name: 'notifications' })
      .then((result) => {
        status = result;
        result.onchange = refresh;
      })
      .catch(() => undefined);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      if (status) {
        status.onchange = null;
      }
    };
  }, []);

  useEffect(() => {
    if (previous.current === 'denied' && permission === 'granted') {
      void syncPushSubscription();
    }
    previous.current = permission;
  }, [permission]);

  useEffect(() => {
    if (permission !== 'default') {
      return;
    }
    const removeListeners = () =>
      GESTURES.forEach((name) => document.removeEventListener(name, onGesture, { capture: true }));
    function onGesture() {
      removeListeners();
      // Called straight from the gesture: toggleNotify requests the permission before its first await
      void toggleNotify(true).then(() => setPermission(browserNotifyPermission()));
    }
    GESTURES.forEach((name) => document.addEventListener(name, onGesture, { capture: true }));
    return removeListeners;
  }, [permission]);

  if (permission !== 'denied' || later) {
    return null;
  }

  const retry = () => {
    const now = browserNotifyPermission();
    if (now === 'denied') {
      void message.warning('Trình duyệt vẫn đang chặn thông báo. Làm theo các bước trên rồi bấm Thử lại.');
      return;
    }
    if (now === 'default') {
      // Firefox after clearing the block: ask right inside this click
      void toggleNotify(true).then(() => setPermission(browserNotifyPermission()));
      return;
    }
    setPermission(now);
    if (now === 'granted') {
      void message.success('Đã bật thông báo.');
    }
  };

  return (
    <div className="notify-prompt" role="dialog" aria-label="Thông báo đang bị chặn">
      <BellOutlined className="notify-prompt-icon" />
      <div className="notify-prompt-body">
        <strong>Thông báo đang bị chặn</strong>
        <span>Bật lại để nhận tin nhắn và cuộc gọi khi không mở CHATVCB:</span>
        <ol className="notify-prompt-steps">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <div className="notify-prompt-actions">
          <Button type="primary" size="small" onClick={retry}>
            Thử lại
          </Button>
          <Button type="text" size="small" onClick={() => setLater(true)}>
            Để sau
          </Button>
        </div>
      </div>
    </div>
  );
}
