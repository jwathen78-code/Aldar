import { app, BrowserWindow, protocol, net, session } from 'electron';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist');
protocol.registerSchemesAsPrivileged([{
  scheme: 'aldar',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
}]);

// One native process per Windows account; cross-device sync cannot control it.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  const deny = () => ({ action: 'deny' });
  app.whenReady().then(() => {
    if (!existsSync(path.join(root, 'index.html'))) {
      throw new Error('Compile the Aldar Vite UI before running the Windows shell.');
    }

    protocol.handle('aldar', request => {
      let url;
      try { url = new URL(request.url); }
      catch { return new Response('Invalid request', { status: 400 }); }
      if (url.hostname !== 'app' || request.method !== 'GET') {
        return new Response('Forbidden', { status: 403 });
      }
      let decoded;
      try { decoded = decodeURIComponent(url.pathname); }
      catch { return new Response('Invalid path', { status: 400 }); }
      if (decoded.includes('\\') || decoded.includes('\0')) {
        return new Response('Invalid path', { status: 400 });
      }
      let candidate = path.resolve(root, '.' + decoded);
      if (candidate !== root && !candidate.startsWith(root + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!existsSync(candidate) || !statSync(candidate).isFile()) {
        if (path.extname(candidate)) return new Response('Not found', { status: 404 });
        candidate = path.join(root, 'index.html');
      }
      return net.fetch(pathToFileURL(candidate).toString());
    });

    // No permission can be granted by a webpage/model without a verified
    // native two-factor session and an explicit allowlisted capability.
    const isolatedSession = session.fromPartition('persist:aldar-desktop');
    isolatedSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    isolatedSession.setPermissionCheckHandler(() => false);
    isolatedSession.webRequest.onBeforeRequest((details, callback) => {
      callback({ cancel: !details.url.startsWith('aldar://app/') });
    });
    isolatedSession.webRequest.onHeadersReceived((details, callback) => {
      const headers = { ...details.responseHeaders };
      if (details.url.startsWith('aldar://app/')) {
        headers['Content-Security-Policy'] = [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
          "img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; " +
          "connect-src 'self'; worker-src 'self'; object-src 'none'; frame-src 'none'; " +
          "base-uri 'none'; form-action 'none'"
        ];
      }
      callback({ responseHeaders: headers });
    });
    const win = new BrowserWindow({
      width: 1280, height: 820, minWidth: 900, minHeight: 580,
      backgroundColor: '#090B0E',
      title: 'Aldar — Windows Development Preview',
      show: false,
      webPreferences: {
        partition: 'persist:aldar-desktop',
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
        devTools: false,
      },
    });
    win.webContents.setWindowOpenHandler(deny);
    win.webContents.on('will-navigate', event => event.preventDefault());
    win.webContents.on('will-redirect', event => event.preventDefault());
    win.once('ready-to-show', () => win.show());
    void win.loadURL('aldar://app/index.html');
  }).catch(error => {
    console.error('Aldar preview cannot start:', error.message);
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
}
