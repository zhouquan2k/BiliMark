import { build, context, type BuildOptions } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const watch = process.argv.includes('--watch');

// 构建时间戳，注入到 bundle 里（见 src/buildTag.ts），用于在 Console 确认浏览器
// 跑的是哪一次 build。'sv' locale 给出 "YYYY-MM-DD HH:MM:SS" 形式，取系统本地时区。
// watch 模式下时间戳固定为 watch 启动时刻（esbuild context 创建时求值一次）。
const BUILD_TIME = new Date().toLocaleString('sv').replace(',', '');

const sharedOptions: BuildOptions = {
    bundle: true,
    platform: 'browser',
    target: 'es2020',
    sourcemap: watch ? 'inline' : false,
    define: {
        __BUILD_TIME__: JSON.stringify(BUILD_TIME),
    },
};

const entries: BuildOptions[] = [
    {
        ...sharedOptions,
        entryPoints: [resolve(ROOT, 'src/bilibili/index.ts')],
        outfile: resolve(ROOT, 'dist/bilibili.js'),
        format: 'iife',
    },
    {
        ...sharedOptions,
        entryPoints: [resolve(ROOT, 'src/background/index.ts')],
        outfile: resolve(ROOT, 'dist/background.js'),
        format: 'esm',
    },
    {
        ...sharedOptions,
        entryPoints: [resolve(ROOT, 'src/gemini/index.ts')],
        outfile: resolve(ROOT, 'dist/gemini.js'),
        format: 'iife',
    },
    {
        ...sharedOptions,
        entryPoints: [resolve(ROOT, 'src/gemini/main.ts')],
        outfile: resolve(ROOT, 'dist/gemini-main.js'),
        format: 'iife',
    },
];

mkdirSync(resolve(ROOT, 'dist'), { recursive: true });
cpSync(resolve(ROOT, 'manifest.json'), resolve(ROOT, 'dist/manifest.json'));

async function main() {
    if (watch) {
        const ctxs = await Promise.all(entries.map((e) => context(e)));
        await Promise.all(ctxs.map((c) => c.watch()));
        console.log('[build] watching...');
    } else {
        await Promise.all(entries.map((e) => build(e)));
        console.log('[build] done');
    }
}

main().catch((e) => { console.error(e); process.exit(1); });
