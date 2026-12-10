const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chatvcb', {
  isElectron: true,
  /** Album: chọn thư mục một lần; trả { token, name } hoặc null nếu huỷ (saveFolder.cjs) */
  pickSaveFolder(message) {
    return ipcRenderer.invoke('chatvcb:pick-save-folder', String(message ?? ''));
  },
  saveToFolder(token, filename, bytes) {
    return ipcRenderer.invoke('chatvcb:save-to-folder', token, filename, bytes);
  },
  releaseSaveFolder(token) {
    ipcRenderer.send('chatvcb:release-save-folder', token);
  },
  notify(payload) {
    ipcRenderer.send('chatvcb:notify', payload);
  },
  isWindowFocused() {
    return ipcRenderer.sendSync('chatvcb:focused');
  },
  isAway() {
    return ipcRenderer.sendSync('chatvcb:away');
  },
  onAwayChange(handler) {
    const listener = (_event, away) => handler(Boolean(away));
    ipcRenderer.on('chatvcb:away-changed', listener);
    return () => ipcRenderer.removeListener('chatvcb:away-changed', listener);
  },
  setBadge(count) {
    ipcRenderer.send('chatvcb:badge', count);
  },
  callAlert(on) {
    ipcRenderer.send('chatvcb:call-alert', Boolean(on));
  },
  onOpenRoom(handler) {
    const listener = (_event, roomId, topicId) => handler(roomId, topicId);
    ipcRenderer.on('chatvcb:open-room', listener);
    return () => ipcRenderer.removeListener('chatvcb:open-room', listener);
  },
  onLoginCallback(handler) {
    const listener = (_event, url) => handler(url);
    ipcRenderer.on('chatvcb:login-callback', listener);
    // Deep link tới lúc trang chưa tải xong (mở app bằng chính liên kết đó) được main giữ lại
    ipcRenderer.send('chatvcb:login-ready');
    return () => ipcRenderer.removeListener('chatvcb:login-callback', listener);
  },
});
