const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../../..');
const DESKTOP_ROOT = path.resolve(__dirname, '..');
const RUNTIME_DIR = path.join(DESKTOP_ROOT, 'runtime');
const ROOT_NM = path.join(REPO_ROOT, 'node_modules');
const SERVER_NM = path.join(REPO_ROOT, 'apps', 'server', 'node_modules');
const WEB_DIST_DIR = path.join(REPO_ROOT, 'apps', 'web', 'dist');

function findPkgDir(pkgName) {
  const candidates = [
    path.join(SERVER_NM, pkgName),
    path.join(ROOT_NM, pkgName),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function copyFilteredDir(src, dst, filterFn) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (filterFn && !filterFn(entry.name, srcPath, entry.isDirectory())) {
      continue;
    }
    if (entry.isDirectory()) {
      copyFilteredDir(srcPath, dstPath, filterFn);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function collectRuntimePackages(roots) {
  const collected = new Set();
  const stack = [...roots];

  while (stack.length > 0) {
    const name = stack.pop();
    if (!name || collected.has(name)) continue;
    const pkgDir = findPkgDir(name);
    if (!pkgDir) continue;
    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) continue;

    let pkg;
    try {
      pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    } catch {
      continue;
    }

    if (Array.isArray(pkg.os) && !pkg.os.includes(process.platform)) continue;
    if (Array.isArray(pkg.cpu) && !pkg.cpu.includes(process.arch)) continue;

    collected.add(name);
    const deps = {
      ...(pkg.dependencies || {}),
      ...(pkg.optionalDependencies || {}),
    };
    for (const dep of Object.keys(deps)) {
      if (!collected.has(dep)) stack.push(dep);
    }
  }

  return Array.from(collected);
}

function main() {
  console.log('[Peek Package] 1/4 Kiem tra & build frontend dist...');
  if (!fs.existsSync(path.join(WEB_DIST_DIR, 'index.html'))) {
    execFileSync(
      process.platform === 'win32' ? 'npm.cmd' : 'npm',
      ['run', 'build:web'],
      { cwd: REPO_ROOT, stdio: 'inherit', shell: process.platform === 'win32' },
    );
  }

  console.log('[Peek Package] 2/4 Tao icon.ico & don runtime...');
  execFileSync(process.execPath, [path.join(__dirname, 'make-ico.cjs')], {
    stdio: 'inherit',
  });

  fs.rmSync(RUNTIME_DIR, { recursive: true, force: true });
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });

  console.log('[Peek Package] 3/4 Dong goi backend server.cjs bang esbuild...');
  const esbuildJs = path.join(ROOT_NM, 'esbuild', 'bin', 'esbuild');
  const serverEntry = path.join(REPO_ROOT, 'apps', 'server', 'src', 'index.ts');
  const outServer = path.join(RUNTIME_DIR, 'server.cjs');

  execFileSync(
    process.execPath,
    [
      esbuildJs,
      serverEntry,
      '--bundle',
      '--platform=node',
      '--target=node22',
      '--format=cjs',
      `--outfile=${outServer}`,
      '--external:bcrypt',
      '--external:sharp',
      '--external:@prisma/client',
      '--external:.prisma',
    ],
    { cwd: REPO_ROOT, stdio: 'inherit' },
  );

  console.log('[Peek Package] 4/4 Chep web-dist, native modules (.prisma, bcrypt, sharp) va seed DB...');
  copyFilteredDir(WEB_DIST_DIR, path.join(RUNTIME_DIR, 'web-dist'));

  const runtimeNm = path.join(RUNTIME_DIR, 'vendor_modules');
  fs.mkdirSync(runtimeNm, { recursive: true });

  const pkgs = collectRuntimePackages(['bcrypt', 'sharp', '@prisma/client']);
  for (const name of pkgs) {
    const src = findPkgDir(name);
    if (!src) continue;
    copyFilteredDir(src, path.join(runtimeNm, name), (entryName) => {
      if (entryName.endsWith('.d.ts') || entryName.endsWith('.map')) return false;
      return true;
    });
  }

  const dotPrismaClient = findPkgDir(path.join('.prisma', 'client'));
  if (!dotPrismaClient) {
    throw new Error('Khong tim thay node_modules/.prisma/client - hay chay npm run db:generate');
  }
  copyFilteredDir(dotPrismaClient, path.join(runtimeNm, '.prisma', 'client'), (entryName) => {
    if (entryName.includes('.tmp')) return false;
    if (entryName.endsWith('.d.ts') || entryName.endsWith('.wasm')) return false;
    return true;
  });

  const seedDir = path.join(RUNTIME_DIR, 'seed');
  fs.mkdirSync(seedDir, { recursive: true });

  const localDb = path.join(REPO_ROOT, 'apps', 'server', 'prisma', 'dev.db');
  if (fs.existsSync(localDb)) {
    fs.copyFileSync(localDb, path.join(seedDir, 'dev.db'));
  }

  const localEnv = path.join(REPO_ROOT, 'apps', 'server', '.env');
  const exampleEnv = path.join(REPO_ROOT, 'apps', 'server', '.env.example');
  if (fs.existsSync(localEnv)) {
    fs.copyFileSync(localEnv, path.join(seedDir, '.env'));
  } else if (fs.existsSync(exampleEnv)) {
    fs.copyFileSync(exampleEnv, path.join(seedDir, '.env'));
  }

  // Kiem tra nhanh server.cjs nap duoc day du native modules qua NODE_PATH=vendor_modules
  const probe = spawnSync(
    process.execPath,
    [
      '-e',
      `require('bcrypt'); require('sharp'); require('@prisma/client'); console.log('NATIVE RUNTIME DEPS OK');`,
    ],
    {
      cwd: RUNTIME_DIR,
      env: { ...process.env, NODE_PATH: runtimeNm },
      encoding: 'utf8',
    },
  );
  if (probe.status !== 0) {
    console.error(probe.stderr);
    throw new Error('Kiem tra native dependencies trong runtime/ that bai');
  }
  process.stdout.write(probe.stdout);
  console.log('[Peek Package] Hoan tat chuan bi runtime tai:', RUNTIME_DIR);
}

main();
