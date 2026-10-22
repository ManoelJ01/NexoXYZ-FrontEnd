// Alternativa sem subprocessos nativos para ambientes com restrição de execução.
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import ts from 'typescript';
export default defineConfig({
  resolve: { preserveSymlinks: true },
  esbuild: false,
  plugins: [
    {
      name: 'typescript-portable',
      enforce: 'pre',
      transform(code, id) {
        if (/\.[cm]?[jt]sx?(\?|$)/.test(id)) {
          code = code
            .replaceAll('process.env.NODE_ENV', '"production"')
            .replaceAll('process.env', '({})')
            .replaceAll('import.meta.hot', 'undefined');
          if (!id.includes('node_modules'))
            code = ts.transpileModule(code, {
              compilerOptions: {
                target: ts.ScriptTarget.ES2022,
                module: ts.ModuleKind.ESNext,
                jsx: ts.JsxEmit.ReactJSX,
              },
            }).outputText;
          return { code, map: null };
        }
      },
    },
    tailwindcss(),
  ],
  optimizeDeps: { noDiscovery: true, include: [] },
  build: { target: 'esnext', minify: false, cssMinify: false },
});
