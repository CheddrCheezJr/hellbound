// Build: bundle JS with esbuild and inline CSS + fonts into a single self-contained HTML file.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';

const dev = process.argv.includes('--dev');
const res = await build({ entryPoints: ['src/main.js'], bundle: true, minify: !dev, format: 'iife', target: 'es2020', write: false, legalComments: 'none', sourcemap: dev ? 'inline' : false });
const js = res.outputFiles[0].text;
const font = (pkg, file) => readFileSync(`node_modules/@fontsource/${pkg}/files/${file}`).toString('base64');
const faces = [
  ['Cinzel', 400, 'normal', 'cinzel', 'cinzel-latin-400-normal.woff2'],
  ['Cinzel', 700, 'normal', 'cinzel', 'cinzel-latin-700-normal.woff2'],
  ['Cinzel', 900, 'normal', 'cinzel', 'cinzel-latin-900-normal.woff2'],
  ['Cormorant Garamond', 400, 'normal', 'cormorant-garamond', 'cormorant-garamond-latin-400-normal.woff2'],
  ['Cormorant Garamond', 600, 'normal', 'cormorant-garamond', 'cormorant-garamond-latin-600-normal.woff2'],
  ['Cormorant Garamond', 400, 'italic', 'cormorant-garamond', 'cormorant-garamond-latin-400-italic.woff2'],
].map(([fam, w, st, pkg, f]) => `@font-face{font-family:'${fam}';font-style:${st};font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${font(pkg, f)}) format('woff2');}`).join('\n');
const css = readFileSync('src/style.css', 'utf8');
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HELLBOUND</title>
<style>${faces}\n${css}</style>
</head>
<body>
<div id="app"><canvas id="view"></canvas></div>
<div id="loading"><h1>HELLBOUND</h1><div class="bar"><i></i></div><div class="ltxt">Opening the Gate…</div></div>
<script>${js.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`;
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KB`);
