import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../android/', import.meta.url));
const windows = process.platform === 'win32';
const build = spawnSync(windows ? 'gradlew.bat' : './gradlew', ['assembleDebug', '--no-daemon'], {
  cwd,
  stdio: 'inherit',
  shell: windows,
});
if (build.error) console.error(build.error.message);
process.exit(build.status ?? 1);
