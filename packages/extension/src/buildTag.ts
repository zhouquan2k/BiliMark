/**
 * 构建标识 = 实际 build 时间戳,由 esbuild 在打包时通过 `define` 注入(见 scripts/build.ts)。
 * 用于在 Console 一眼确认浏览器里跑的是哪一次 build:
 * 重新 build + 在 chrome://extensions 重载扩展 + 刷新页面后,Console 应打印最新的时间;
 * 若打印的时间没变,说明扩展没真正重载,或加载的是别的 dist 目录。
 *
 * `__BUILD_TIME__` 是构建期常量,类型在此声明、值由 define 替换;tsc 只看声明,esbuild 负责替换。
 */
declare const __BUILD_TIME__: string;

// typeof 守卫:万一在未经 esbuild define 的环境（如直接用 tsx 跑测试）下引用，也不会抛 ReferenceError。
export const BUILD_TAG: string =
    typeof __BUILD_TIME__ === 'string' ? `${__BUILD_TIME__} (wbi-conclusion+quill-user)` : 'dev';
