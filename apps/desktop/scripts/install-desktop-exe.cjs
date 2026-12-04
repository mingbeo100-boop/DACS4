const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DESKTOP_ROOT = path.resolve(__dirname, '..');
const UNPACKED_SRC = path.join(DESKTOP_ROOT, 'release', 'win-unpacked');
const ICON_PATH = path.join(DESKTOP_ROOT, 'assets', 'icon.ico');
const INSTALL_DIR = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'Programs',
  'Peek',
);
const TARGET_UNPACKED_EXE = path.join(INSTALL_DIR, 'Peek.exe');
const DESKTOP_DIR = execFileSync(
  'powershell.exe',
  ['-NoProfile', '-Command', "[Environment]::GetFolderPath('Desktop')"],
  { encoding: 'utf8' },
).trim();
const DESKTOP_LAUNCHER_EXE = path.join(DESKTOP_DIR, 'Peek.exe');
const CSC_PATH = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';

function stopExistingPeekInstances() {
  if (process.platform !== 'win32') return;
  spawnSync('taskkill', ['/IM', 'Peek.exe', '/T', '/F'], {
    windowsHide: true,
    stdio: 'ignore',
  });
}

function mirrorUnpackedRuntime() {
  fs.mkdirSync(INSTALL_DIR, { recursive: true });
  const res = spawnSync(
    'robocopy',
    [UNPACKED_SRC, INSTALL_DIR, '/MIR', '/NFL', '/NDL', '/NJH', '/NJS', '/NC', '/NS'],
    { stdio: 'inherit', windowsHide: true },
  );
  // Robocopy ma 0..7 la thanh cong (1 = copied files, 3 = copied + extra)
  if ((res.status ?? 99) > 7) {
    throw new Error(`Robocopy thất bại với mã ${res.status}`);
  }
}

function compileInstantLauncher() {
  if (!fs.existsSync(CSC_PATH)) {
    throw new Error('Không tìm thấy .NET csc.exe để biên dịch launcher nhanh');
  }

  const csSource = path.join(os.tmpdir(), `PeekLauncher_${Date.now()}.cs`);
  const escapedTarget = TARGET_UNPACKED_EXE.replace(/\\/g, '\\\\');
  const code = `using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

static class PeekLauncher {
  [STAThread]
  static void Main(string[] args) {
    string target = "${escapedTarget}";
    if (!File.Exists(target)) {
      MessageBox.Show("Không tìm thấy tệp chạy Peek tại:\\n" + target, "Peek", MessageBoxButtons.OK, MessageBoxIcon.Warning);
      return;
    }
    var psi = new ProcessStartInfo {
      FileName = target,
      Arguments = string.Join(" ", args),
      WorkingDirectory = Path.GetDirectoryName(target),
      UseShellExecute = false
    };
    psi.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
    Process.Start(psi);
  }
}
`;
  fs.writeFileSync(csSource, code, 'utf8');
  try {
    execFileSync(
      CSC_PATH,
      [
        '/nologo',
        '/target:winexe',
        '/optimize+',
        `/win32icon:${ICON_PATH}`,
        '/r:System.Windows.Forms.dll',
        `/out:${DESKTOP_LAUNCHER_EXE}`,
        csSource,
      ],
      { stdio: 'inherit' },
    );
  } finally {
    fs.rmSync(csSource, { force: true });
  }
}

function main() {
  if (!fs.existsSync(path.join(UNPACKED_SRC, 'Peek.exe'))) {
    throw new Error('Chưa thấy release/win-unpacked/Peek.exe — hãy chạy build dir trước');
  }
  stopExistingPeekInstances();
  mirrorUnpackedRuntime();
  compileInstantLauncher();
  const stat = fs.statSync(DESKTOP_LAUNCHER_EXE);
  console.log('[Peek Instant Installer] Đã cài bản mở tức thì tại:', INSTALL_DIR);
  console.log('[Peek Instant Installer] Launcher ngoài Desktop:', DESKTOP_LAUNCHER_EXE, `(${stat.size} bytes)`);
}

main();
