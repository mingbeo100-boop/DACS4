const { spawn } = require('node:child_process');
const path = require('node:path');
const { ensureElectronBinary } = require('./ensure-electron.cjs');

const DESKTOP_ROOT = path.resolve(__dirname, '..');

async function main() {
  const electronBinary = await ensureElectronBinary();
  if (!electronBinary) {
    throw new Error('Không tìm thấy file thực thi Electron');
  }

  const childEnv = { ...process.env };
  // Xoa ELECTRON_RUN_AS_NODE neu chay tu terminal IDE Electron (VS Code / Antigravity)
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
}

main().catch((err) => {
  console.error('[Peek Desktop]', err);
  process.exit(1);
});
