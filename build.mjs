import { build } from 'esbuild'
import { rmSync, cpSync, copyFileSync } from 'node:fs'
rmSync('dist', { recursive: true, force: true })
cpSync('public', 'dist', { recursive: true })
copyFileSync(
  'node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
  'dist/jakarta.woff2',
)
copyFileSync(
  'node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2',
  'dist/grotesk.woff2',
)
await build({
  entryPoints: ['src/app.jsx'],
  minify: true,
  jsx: 'automatic',
  bundle: true,
  target: ['chrome103', 'safari16', 'firefox109'],
  outdir: 'dist',
  format: 'esm',
  external: ['/*.woff2', '/*.webp'],
  define: { 'process.env.NODE_ENV': '"production"' },
})
