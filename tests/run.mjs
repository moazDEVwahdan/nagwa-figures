import { rolldown } from 'rolldown';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const dir = mkdtempSync(join(tmpdir(), 'figure-tests-'));
try {
  for (const entry of ['core', 'interaction', 'solids', 'spatial-tools', 'csv', 'custom', 'custom-workspace', 'render', 'axes','drag-marks','functions','crossings','symbols','mechanics','mechanics-gallery','clips']) {
    const bundle = await rolldown({
      input: `tests/${entry}.ts`, platform: 'node', external: ['node:assert/strict', 'node:fs'],
      transform: { jsx: 'react-jsx' },
      plugins: [{
        name: 'test-font-assets',
        resolveId(source) { if (source.endsWith('.woff2?url')) return '\0font:' + require.resolve(source.slice(0, -4)); },
        load(id) { if (id.startsWith('\0font:')) return `export default ${JSON.stringify('data:font/woff2;base64,' + readFileSync(id.slice(6)).toString('base64'))}`; },
      }],
    });
    const file = join(dir, `${entry}.mjs`);
    await bundle.write({ file, format: 'esm' }); await bundle.close();
    const code = spawnSync(process.execPath, [file], { stdio: 'inherit' }).status ?? 1;
    if (code) { process.exitCode = code; break; }
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
