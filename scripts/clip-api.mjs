import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'clip_bg_server.py');
const tries = process.platform === 'win32'
  ? [['py', ['-3', script]], ['python', [script]]]
  : [['python3', [script]], ['python', [script]]];

function run(i) {
  const [cmd, args] = tries[i];
  const child = spawn(cmd, args, { stdio: 'inherit' });
  child.on('error', () => {
    if (i + 1 < tries.length) run(i + 1);
    else {
      console.error('Python 3 not found. Install Python, then: python -m pip install -r requirements-clip.txt');
      process.exit(1);
    }
  });
  child.on('exit', (code) => {
    if (code === 0 || code === null) process.exit(code ?? 0);
    if (i + 1 < tries.length && code === 9009) run(i + 1);
    else process.exit(code ?? 1);
  });
}

run(0);
