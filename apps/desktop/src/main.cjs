const {
  app,
  BrowserWindow,
  Menu,
  desktopCapturer,
  dialog,
  ipcMain,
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
const ICON_PATH = path.join(
  __dirname,
  process.platform === 'win32' ? '../assets/icon.ico' : '../assets/icon.png',
);
const FALLBACK_PNG_ICON = path.join(__dirname, '../assets/icon.png');
const DEFAULT_PORT = 4000;
const DEV_URL = process.env.PEEK_DESKTOP_URL || '';

app.setName('Peek');
app.setPath('userData', path.join(app.getPath('appData'), 'Peek'));

/** @type {import('node:child_process').ChildProcess | null} */
let ownedServerProc = null;
/** @type {BrowserWindow | null} */
let splashWindow = null;
/** @type {BrowserWindow | null} */
let mainWindow = null;
let cachedAppUrl = '';
let mainReadyToShow = false;
let splashCompleted = false;
/** @type {NodeJS.Timeout | null} */
let splashFallbackTimer = null;

function isTrustedOrigin(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1';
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

/**
 * Thu bind tren host cu the (undefined = wildcard ::/0.0.0.0 giong Node http.Server)
 */
function tryListenOnHost(port, host) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(null));
    srv.once('listening', () => {
      const addr = srv.address();
      const freePort = addr && typeof addr === 'object' ? addr.port : port;
      srv.close(() => resolve(freePort));
    });
    if (host) {
      srv.listen(port, host);
    } else {
      srv.listen(port);
    }
  });
}

/**
 * Chi coi la cong trong khi ca wildcard (::/0.0.0.0) lan 127.0.0.1 deu bind duoc.
 * Tren Windows, bind 127.0.0.1 co the van thanh cong du tien trinh khac dang giu [::]:port.
 */
async function tryListenPort(port) {
  const wildcardPort = await tryListenOnHost(port, undefined);
  if (!wildcardPort) return null;
  const loopbackPort = await tryListenOnHost(wildcardPort, '127.0.0.1');
  if (!loopbackPort) return null;
  return loopbackPort;
}

async function resolveFreeDesktopPort() {
  const preferred = await tryListenPort(DEFAULT_PORT);
  if (preferred) return preferred;
  for (let i = 0; i < 6; i += 1) {
    const ephemeral = await tryListenPort(0);
    if (ephemeral) return ephemeral;
  }
  throw new Error('Không tìm được cổng localhost trống cho máy chủ Peek Desktop');
}

/**
 * Cho backend do Peek tu khoi chay phan hoi ca /api/v1/health lan trang HTML giao dien.
 */
async function waitForOwnedBackend(proc, targetOrigin, errMessage) {
  const healthUrl = `${targetOrigin}/api/v1/health`;
  let exited = false;
  let exitCode = null;
  proc.once('exit', (code) => {
    exited = true;
    exitCode = code;
  });

  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (exited) {
      throw new Error(`${errMessage} (mã thoát ${String(exitCode)})`);
    }
    if ((await isUrlReachable(healthUrl)) && (await servesHtml(targetOrigin))) {
      return targetOrigin;
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(errMessage);
}

function initPackagedUserData(runtimeDir) {
  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(path.join(userDataDir, 'uploads', 'thumbs'), { recursive: true });

  const seedDir = path.join(runtimeDir, 'seed');
  const dbPath = path.join(userDataDir, 'dev.db');
  const seedDb = path.join(seedDir, 'dev.db');
  if (!fs.existsSync(dbPath) && fs.existsSync(seedDb)) {
    fs.copyFileSync(seedDb, dbPath);
  }

  const envPath = path.join(userDataDir, '.env');
  const seedEnv = path.join(seedDir, '.env');
  if (!fs.existsSync(envPath) && fs.existsSync(seedEnv)) {
    fs.copyFileSync(seedEnv, envPath);
  }

  return { userDataDir, dbPath, envPath };
}

async function startPackagedBackend() {
  const runtimeDir = path.join(process.resourcesPath, 'runtime');
  const serverScript = path.join(runtimeDir, 'server.cjs');
  const webDistDir = path.join(runtimeDir, 'web-dist');
  const { userDataDir, dbPath, envPath } = initPackagedUserData(runtimeDir);

  const targetPort = await resolveFreeDesktopPort();
  const targetOrigin = `http://127.0.0.1:${targetPort}`;

  /** @type {NodeJS.ProcessEnv} */
  const serverEnv = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'production',
    NODE_PATH: path.join(runtimeDir, 'vendor_modules'),
    PORT: String(targetPort),
    DATABASE_URL: `file:${dbPath.replace(/\\/g, '/')}`,
    CLIENT_ORIGIN: targetOrigin,
    PEEK_SERVE_WEB: '1',
    PEEK_WEB_DIST_DIR: webDistDir,
    PEEK_DATA_DIR: userDataDir,
    ...(fs.existsSync(envPath) ? { PEEK_ENV_PATH: envPath } : {}),
  };

  ownedServerProc = spawn(process.execPath, [serverScript], {
    cwd: runtimeDir,
    env: serverEnv,
    stdio: 'ignore',
    windowsHide: true,
  });

  return waitForOwnedBackend(
    ownedServerProc,
    targetOrigin,
    `Không thể khởi động máy chủ Peek trên cổng ${targetPort}`,
  );
}

async function ensureBackendRunning() {
  if (app.isPackaged) {
    return startPackagedBackend();
  }

  const defaultOrigin = `http://127.0.0.1:${DEFAULT_PORT}`;
  if (fs.existsSync(WEB_DIST_INDEX) && (await servesHtml(defaultOrigin))) {
    return defaultOrigin;
  }

  if (
    (await isUrlReachable('http://localhost:5173')) &&
    (await isUrlReachable(`${defaultOrigin}/api/v1/health`))
  ) {
    return 'http://localhost:5173';
  }

  const targetPort = await resolveFreeDesktopPort();
  const targetOrigin = `http://127.0.0.1:${targetPort}`;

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

  return waitForOwnedBackend(
    ownedServerProc,
    targetOrigin,
    `Không thể khởi động máy chủ Peek Desktop trên cổng ${targetPort}`,
  );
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

function clearSplashFallbackTimer() {
  if (splashFallbackTimer) {
    clearTimeout(splashFallbackTimer);
    splashFallbackTimer = null;
  }
}

function closeSplashWindow() {
  clearSplashFallbackTimer();
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
  }
  splashWindow = null;
}

function tryRevealMainWindow() {
  if (!splashCompleted || !mainReadyToShow) return;
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.focus();
  closeSplashWindow();
}

function createSplashWindow(resolvedIcon, appOriginPromise, isReplay = false) {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.focus();
    return;
  }

  splashCompleted = false;
  clearSplashFallbackTimer();

  splashWindow = new BrowserWindow({
    width: 900,
    height: 500,
    transparent: true,
    frame: false,
    thickFrame: false,
    backgroundColor: '#00000000',
    hasShadow: false,
    alwaysOnTop: true,
    center: true,
    resizable: false,
    skipTaskbar: true,
    show: false,
    paintWhenInitiallyHidden: true,
    icon: resolvedIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  splashWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed() && !splashCompleted) {
      splashWindow.show();
      splashWindow.focus();
    }
  });

  // Phong ho qua 8.5s khong nhan duoc IPC splash-complete de tranh kẹt an app
  splashFallbackTimer = setTimeout(() => {
    if (!splashCompleted) {
      splashCompleted = true;
      if (isReplay) {
        closeSplashWindow();
      } else {
        tryRevealMainWindow();
      }
    }
  }, 8_500);

  splashWindow.on('closed', () => {
    clearSplashFallbackTimer();
    splashWindow = null;
    if (!splashCompleted) {
      splashCompleted = true;
      if (!isReplay) {
        tryRevealMainWindow();
      }
    }
  });

  void appOriginPromise.then((origin) => {
    if (!splashWindow || splashWindow.isDestroyed()) return;
    const splashUrl = new URL(origin);
    splashUrl.searchParams.set('window', 'splash');
    void splashWindow.loadURL(splashUrl.toString());
  });
}

async function createDesktopWindows() {
  Menu.setApplicationMenu(null);
  configurePermissions();

  const resolvedIcon = fs.existsSync(ICON_PATH)
    ? ICON_PATH
    : fs.existsSync(FALLBACK_PNG_ICON)
      ? FALLBACK_PNG_ICON
      : undefined;

  const isSmoke = process.env.PEEK_SMOKE_TEST === '1';

  // Khoi chay backend song song ngay luc mo cua so de giam do tre
  const targetUrlPromise = DEV_URL
    ? Promise.resolve(DEV_URL)
    : ensureBackendRunning();

  mainReadyToShow = false;
  mainWindow = new BrowserWindow({
    title: 'Peek',
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#070B19',
    icon: resolvedIcon,
    autoHideMenuBar: true,
    show: false,
    paintWhenInitiallyHidden: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (isSmoke) {
    splashCompleted = true;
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
  } else {
    mainWindow.once('ready-to-show', () => {
      mainReadyToShow = true;
      tryRevealMainWindow();
    });
    createSplashWindow(resolvedIcon, targetUrlPromise, false);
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
    closeSplashWindow();
  });

  const appUrl = await targetUrlPromise;
  cachedAppUrl = appUrl;
  if (mainWindow && !mainWindow.isDestroyed()) {
    await mainWindow.loadURL(appUrl);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.setAppUserModelId('com.peek.dacs4.desktop');

  app.on('second-instance', () => {
    if (splashWindow && !splashWindow.isDestroyed() && !splashCompleted) {
      splashWindow.focus();
      return;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    ipcMain.on('splash-complete', () => {
      splashCompleted = true;
      if (mainReadyToShow) {
        tryRevealMainWindow();
      } else if (!mainWindow || mainWindow.isDestroyed()) {
        closeSplashWindow();
      }
    });

    ipcMain.on('replay-splash', () => {
      if (!cachedAppUrl) return;
      const resolvedIcon = fs.existsSync(ICON_PATH)
        ? ICON_PATH
        : fs.existsSync(FALLBACK_PNG_ICON)
          ? FALLBACK_PNG_ICON
          : undefined;
      createSplashWindow(resolvedIcon, Promise.resolve(cachedAppUrl), true);
    });

    void createDesktopWindows().catch((err) => {
      console.error('[Peek Desktop] Lỗi khởi động cửa sổ App:', err);
      if (process.env.PEEK_SMOKE_TEST !== '1') {
        dialog.showErrorBox(
          'Không thể mở Peek',
          err instanceof Error ? err.message : String(err),
        );
      }
      killOwnedServer();
      app.exit(1);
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
