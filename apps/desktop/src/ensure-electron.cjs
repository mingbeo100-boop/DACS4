const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../../..');

function resolveElectronDir() {
  const pkgPath = require.resolve('electron/package.json', {
    paths: [path.resolve(__dirname, '..'), REPO_ROOT],
  });
  return path.dirname(pkgPath);
}

function getExistingElectronBinary(electronDir) {
  const pathTxt = path.join(electronDir, 'path.txt');
  if (!fs.existsSync(pathTxt)) return null;
  const rel = fs.readFileSync(pathTxt, 'utf8').trim();
  if (!rel) return null;
  const full = path.join(electronDir, 'dist', rel);
  return fs.existsSync(full) ? full : null;
}

async function ensureElectronBinary() {
  let electronDir;
  try {
    electronDir = resolveElectronDir();
  } catch {
    return null;
  }

  const existing = getExistingElectronBinary(electronDir);
  if (existing) return existing;

  const pkg = JSON.parse(
    fs.readFileSync(path.join(electronDir, 'package.json'), 'utf8'),
  );
  const { downloadArtifact } = require('@electron/get');
  console.log(`[Peek Desktop] Đang tải/giải nén Electron v${pkg.version}...`);

  const zipPath = await downloadArtifact({
    version: pkg.version,
    artifactName: 'electron',
    platform: process.platform,
    arch: process.arch,
  });

  const distDir = path.join(electronDir, 'dist');
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  if (process.platform === 'win32') {
    const tarRes = spawnSync('tar.exe', ['-xf', zipPath, '-C', distDir], {
      stdio: 'inherit',
    });
    if (tarRes.status !== 0) {
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${distDir.replace(/'/g, "''")}' -Force`,
        ],
        { stdio: 'inherit' },
      );
    }
    const dtsSrc = path.join(distDir, 'electron.d.ts');
    const dtsDst = path.join(electronDir, 'electron.d.ts');
    if (fs.existsSync(dtsSrc)) {
      fs.renameSync(dtsSrc, dtsDst);
    }
    fs.writeFileSync(path.join(electronDir, 'path.txt'), 'electron.exe', 'utf8');
  } else {
    execFileSync('unzip', ['-q', '-o', zipPath, '-d', distDir], {
      stdio: 'inherit',
    });
    const rel = process.platform === 'darwin' ? 'Electron.app/Contents/MacOS/Electron' : 'electron';
    fs.writeFileSync(path.join(electronDir, 'path.txt'), rel, 'utf8');
  }

  return getExistingElectronBinary(electronDir);
}

if (require.main === module) {
  ensureElectronBinary()
    .then((bin) => {
      if (!bin) {
        console.error('[Peek Desktop] Không tìm thấy Electron sau khi cài đặt');
        process.exit(1);
      }
      console.log('[Peek Desktop] Electron sẵn sàng:', bin);
    })
    .catch((err) => {
      console.error('[Peek Desktop] Lỗi chuẩn bị Electron:', err);
      process.exit(1);
    });
}

module.exports = { ensureElectronBinary };
