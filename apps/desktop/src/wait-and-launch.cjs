const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { ensureElectronBinary } = require('./ensure-electron.cjs');

const SERVER_HEALTH = 'http://127.0.0.1:4000/api/v1/health';
const WEB_URL = 'http://localhost:5173';
const DESKTOP_ROOT = path.resolve(__dirname, '..');

async function isUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForReady() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const [apiOk, webOk] = await Promise.all([isUp(SERVER_HEALTH), isUp(WEB_URL)]);
    if (apiOk && webOk) return;
    await new Promise((r) => setTimeout(r, 450));
  }
  throw new Error('Timeout chờ Server (:4000) và Web (:5173) sẵn sàng');
}

function resolveBrowserAppFallback() {
  if (process.platform !== 'win32') return null;
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ];
  for (const exe of candidates) {
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

async function main() {
  await waitForReady();

  let electronBinary = null;
  try {
    electronBinary = await ensureElectronBinary();
  } catch (err) {
    console.warn('[Peek Desktop] Không thể chuẩn bị Electron:', err?.message || err);
  }

  if (electronBinary) {
    /** @type {NodeJS.ProcessEnv} */
    const childEnv = {
      ...process.env,
      PEEK_DESKTOP_URL: WEB_URL,
    };
    // Dam bao chay o che do cua so Electron GUI ngay ca khi goi tu terminal IDE
    delete childEnv.ELECTRON_RUN_AS_NODE;

    const child = spawn(electronBinary, ['.'], {
      cwd: DESKTOP_ROOT,
      env: childEnv,
      stdio: 'inherit',
    });

    const forwardSignal = (sig) => {
      try {
        child.kill(sig);
      } catch {
        // Bo qua neu da dong
      }
    };
    process.on('SIGINT', () => forwardSignal('SIGINT'));
    process.on('SIGTERM', () => forwardSignal('SIGTERM'));

    child.on('exit', (code) => {
      process.exit(code ?? 0);
    });
    return;
  }

  const fallbackExe = resolveBrowserAppFallback();
  if (fallbackExe) {
    console.log('[Peek Desktop] Mở qua App Window:', fallbackExe);
    const appDataProfile = path.join(DESKTOP_ROOT, '.app-profile');
    const child = spawn(
      fallbackExe,
      [`--app=${WEB_URL}`, `--user-data-dir=${appDataProfile}`],
      { stdio: 'ignore' },
    );
    child.on('exit', (code) => process.exit(code ?? 0));
    return;
  }

  throw new Error('Không tìm thấy Electron hoặc trình duyệt hỗ trợ chế độ App Window');
}

main().catch((err) => {
  console.error('[Peek Desktop Launcher]', err);
  process.exit(1);
});
