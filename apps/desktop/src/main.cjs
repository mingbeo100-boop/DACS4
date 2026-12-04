const {
  app,
  BrowserWindow,
  Menu,
  desktopCapturer,
  session,
  shell,
} = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../../..');
const SERVER_DIR = path.join(REPO_ROOT, 'apps', 'server');
const WEB_DIST_INDEX = path.join(REPO_ROOT, 'apps', 'web', 'dist', 'index.html');
const ICON_PATH = path.join(__dirname, '../assets/icon.png');
const DEFAULT_PORT = 4000;
const DEV_URL = process.env.PEEK_DESKTOP_URL || '';

/** @type {import('node:child_process').ChildProcess | null} */
let ownedServerProc = null;
/** @type {BrowserWindow | null} */
let mainWindow = null;

function isTrustedOrigin(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return (
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

async function isUrlReachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
    return res.ok;
  } catch {
    return false;
  }
}

async function servesHtml(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
    const ct = res.headers.get('content-type') || '';
    return res.ok && ct.includes('text/html');
  } catch {
    return false;
  }
}

function tryListenPort(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(null));
    srv.once('listening', () => {
      const addr = srv.address();
      const freePort = addr && typeof addr === 'object' ? addr.port : port;
      srv.close(() => resolve(freePort));
    });
    srv.listen(port, '127.0.0.1');
  });
}

async function resolveFreeDesktopPort() {
  const preferred = await tryListenPort(DEFAULT_PORT);
  if (preferred) return preferred;
  const ephemeral = await tryListenPort(0);
  if (ephemeral) return ephemeral;
  throw new Error('Không tìm được cổng localhost trống cho máy chủ Peek Desktop');
}

async function ensureBackendRunning() {
  const defaultOrigin = `http://127.0.0.1:${DEFAULT_PORT}`;
  if (fs.existsSync(WEB_DIST_INDEX) && (await servesHtml(defaultOrigin))) {
    return defaultOrigin;
  }

  if (await isUrlReachable('http://localhost:5173') && (await isUrlReachable(`${defaultOrigin}/api/v1/health`))) {
    return 'http://localhost:5173';
  }

  const targetPort = await resolveFreeDesktopPort();
  const targetOrigin = `http://127.0.0.1:${targetPort}`;
  const healthUrl = `${targetOrigin}/api/v1/health`;

  const tsxBin = path.join(
    REPO_ROOT,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'tsx.cmd' : 'tsx',
  );
  const cmd = fs.existsSync(tsxBin) ? tsxBin : 'npx.cmd';
  const args = fs.existsSync(tsxBin) ? ['src/index.ts'] : ['tsx', 'src/index.ts'];

  ownedServerProc = spawn(cmd, args, {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(targetPort),
      PEEK_SERVE_WEB: '1',
    },
    stdio: 'ignore',
    windowsHide: true,
    shell: process.platform === 'win32',
  });

  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (await isUrlReachable(healthUrl)) {
      return targetOrigin;
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Không thể khởi động máy chủ Peek Desktop trên cổng ${targetPort}`);
}

function killOwnedServer() {
  if (!ownedServerProc || !ownedServerProc.pid) return;
  const pid = ownedServerProc.pid;
  ownedServerProc = null;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    });
  } else {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      // Da thoat
    }
  }
}

function configurePermissions() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents.getURL();
    const allowed = new Set([
      'media',
      'mediaKeySystem',
      'notifications',
      'clipboard-read',
      'clipboard-sanitized-write',
      'display-capture',
    ]);
    callback(isTrustedOrigin(url) && allowed.has(permission));
  });

  ses.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
      });
      callback(sources[0] ? { video: sources[0] } : {});
    } catch {
      callback({});
    }
  });
}

async function createMainWindow() {
  Menu.setApplicationMenu(null);
  configurePermissions();

  mainWindow = new BrowserWindow({
    title: 'Peek',
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#07090F',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (process.env.PEEK_SMOKE_TEST !== '1') {
      mainWindow?.show();
    }
  });

  if (process.env.PEEK_SMOKE_TEST === '1') {
    mainWindow.webContents.once('did-fail-load', (_ev, code, desc) => {
      console.error('[Peek Desktop Smoke] Failed to load:', code, desc);
      killOwnedServer();
      app.exit(1);
    });

    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 900));
        const info = await mainWindow?.webContents.executeJavaScript(
          '({ url: location.href, title: document.title, rootChildren: document.getElementById("root")?.childElementCount || 0, isDesktop: Boolean(window.peekDesktop && window.peekDesktop.isDesktop) })',
        );
        console.log('[Peek Desktop Smoke] Loaded OK:', JSON.stringify(info));
        killOwnedServer();
        app.exit(info && info.rootChildren > 0 && info.isDesktop ? 0 : 1);
      } catch (err) {
        console.error('[Peek Desktop Smoke] Script check error:', err);
        killOwnedServer();
        app.exit(1);
      }
    });
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedOrigin(url)) {
      return { action: 'allow' };
    }
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (ev, url) => {
    if (!isTrustedOrigin(url)) {
      ev.preventDefault();
      void shell.openExternal(url);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (DEV_URL) {
    await mainWindow.loadURL(DEV_URL);
    return;
  }

  const appUrl = await ensureBackendRunning();
  await mainWindow.loadURL(appUrl);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.setAppUserModelId('com.peek.dacs4.desktop');

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    void createMainWindow().catch((err) => {
      console.error('[Peek Desktop] Lỗi khởi động cửa sổ App:', err);
      app.quit();
    });
  });

  app.on('window-all-closed', () => {
    killOwnedServer();
    app.quit();
  });

  app.on('will-quit', () => {
    killOwnedServer();
  });
}
