const fsp = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');

// Lưu cả album vào một thư mục người dùng chọn MỘT lần (thay vì mỗi ảnh một hộp thoại "Lưu thành…").
// Trang chỉ cầm mã của thư mục, không biết đường dẫn, và chỉ ghi được tệp ảnh nằm ngay trong thư mục đó.
const SAVE_FOLDER_TTL_MS = 10 * 60 * 1000;
// Ảnh chat tối đa 50 MB (IMAGE_MAX_BYTES ở FE), chừa dư
const SAVE_IMAGE_MAX_BYTES = 60 * 1024 * 1024;
const SAVE_IMAGE_EXT = /\.(jpe?g|png|gif|webp)$/i;
// Ký tự cấm trong tên tệp trên Windows/macOS và ký tự điều khiển
const BAD_NAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;

/** Chỉ giữ phần tên (bỏ thư mục), bỏ ký tự cấm; null nếu không phải tên tệp ảnh hợp lệ */
function cleanImageName(filename) {
  const name = path.basename(String(filename)).replace(BAD_NAME_CHARS, '').trim();
  if (!name || name.startsWith('.') || !SAVE_IMAGE_EXT.test(name)) {
    return null;
  }
  return name;
}

/** Ghi tệp mới, không ghi đè: trùng tên thì thêm " (1)", " (2)"… như Finder/Chrome */
async function writeUnique(dir, name, bytes) {
  const ext = path.extname(name);
  const base = name.slice(0, -ext.length);
  for (let n = 0; n < 1000; n += 1) {
    const candidate = n === 0 ? name : `${base} (${n})${ext}`;
    try {
      await fsp.writeFile(path.join(dir, candidate), bytes, { flag: 'wx' });
      return candidate;
    } catch (err) {
      if (err && err.code !== 'EEXIST') {
        throw err;
      }
    }
  }
  throw new Error('Không đặt được tên tệp.');
}

function registerSaveFolderIpc({
  ipcMain,
  dialog,
  BrowserWindow,
  ttlMs = SAVE_FOLDER_TTL_MS,
  maxBytes = SAVE_IMAGE_MAX_BYTES,
  now = Date.now,
}) {
  /** token → { dir, senderId, expiresAt } */
  const folders = new Map();

  function folderFor(event, token) {
    const folder = folders.get(token);
    if (!folder || folder.senderId !== event.sender.id) {
      throw new Error('Không có quyền lưu vào thư mục này.');
    }
    if (folder.expiresAt < now()) {
      folders.delete(token);
      throw new Error('Thư mục lưu đã hết hạn.');
    }
    return folder;
  }

  ipcMain.handle('chatvcb:pick-save-folder', async (event, message) => {
    for (const [token, folder] of folders) {
      if (folder.expiresAt < now()) {
        folders.delete(token);
      }
    }
    const options = {
      title: 'Chọn thư mục lưu ảnh',
      message: String(message || 'Chọn thư mục lưu ảnh'),
      buttonLabel: 'Lưu vào đây',
      properties: ['openDirectory', 'createDirectory'],
    };
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    const dir = result.filePaths && result.filePaths[0];
    if (result.canceled || !dir) {
      return null;
    }
    const token = randomUUID();
    folders.set(token, { dir, senderId: event.sender.id, expiresAt: now() + ttlMs });
    return { token, name: path.basename(dir) };
  });

  ipcMain.handle('chatvcb:save-to-folder', async (event, token, filename, bytes) => {
    const folder = folderFor(event, token);
    const name = cleanImageName(filename);
    if (!name) {
      throw new Error('Tên tệp ảnh không hợp lệ.');
    }
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > maxBytes) {
      throw new Error('Dữ liệu ảnh không hợp lệ.');
    }
    return writeUnique(folder.dir, name, bytes);
  });

  ipcMain.on('chatvcb:release-save-folder', (event, token) => {
    const folder = folders.get(token);
    if (folder && folder.senderId === event.sender.id) {
      folders.delete(token);
    }
  });
}

module.exports = { registerSaveFolderIpc };
