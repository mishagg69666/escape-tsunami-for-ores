/* ==========================================================================
   Tsunami Block Tycoon — single-file build
   --------------------------------------------------------------------------
   Bundles index.html from:
     - src/page.html                 (HTML skeleton with INLINE_* placeholders)
     - style.css                     (game styles)
     - game.js                       (game code; the `three` import is replaced
                                      by a dynamic import of the embedded copy)
     - vendor/three.module.min.js    (Three.js r169, embedded verbatim)
     - vendor/fonts/*.woff2          (Luckiest Guy + Nunito, embedded as data URIs)

   The result is ONE self-contained index.html that runs by double-clicking it
   (file://) or from the local server — no internet connection needed.

   Usage: node build.mjs   (or: npm run build)
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const readB64 = (rel) => fs.readFileSync(path.join(root, rel)).toString('base64');
const fmt = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

function fail(msg) {
  console.error(`\n[build] ERROR: ${msg}`);
  process.exit(1);
}

// --- Inputs -----------------------------------------------------------------
const template = read('src/page.html');
let game = read('game.js');
const css = read('style.css');
const three = read('vendor/three.module.min.js');

for (const [name, src] of [['src/page.html', template], ['game.js', game], ['style.css', css]]) {
  if (/<\/script/i.test(src)) fail(`${name} contains a literal "</script" sequence, which would break the inline bundle.`);
}

// The game source imports Three.js from the "three" specifier. In the single
// file that import is replaced by the `THREE` binding created at the top of the
// inline module from the embedded Three.js source.
const importRe = /^import\s+\*\s+as\s+THREE\s+from\s+['"]three['"];?[ \t]*\r?\n/;
if (!importRe.test(game)) fail('game.js no longer starts with `import * as THREE from \'three\';` — update build.mjs.');
game = game.replace(importRe, '');

// Three.js minified source is embedded in a <script type="text/plain"> tag, so
// the HTML parser only needs it to be free of script-closing sequences.
if (/<\/script/i.test(three) || /<!--/.test(three)) {
  fail('vendor/three.module.min.js contains HTML-sensitive sequences (</script or <!--); cannot embed verbatim.');
}

// --- Fonts (latin subset, base64) --------------------------------------------
const LATIN_RANGE = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const fontFace = (family, weight, relFile) => {
  const file = path.join(root, relFile);
  if (!fs.existsSync(file)) fail(`Missing font file ${relFile} (needed for the offline single-file build).`);
  return `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;` +
    `src:url(data:font/woff2;base64,${readB64(relFile)}) format('woff2');unicode-range:${LATIN_RANGE};}`;
};
const fontsCss = [
  '/* Embedded fonts (latin) — the game works fully offline. */',
  fontFace('Luckiest Guy', '400', 'vendor/fonts/luckiest-guy-latin.woff2'),
  fontFace('Nunito', '200 1000', 'vendor/fonts/nunito-latin.woff2'),
].join('\n');

const styles = `${fontsCss}\n\n${css}`;

// --- Inline module: embedded Three.js loader + game code ---------------------
const gameModule = `/* ---- Embedded Three.js r169 loader (works from file:// and offline) ---- */
const __threeSourceEl = document.getElementById('three-source');
let THREE;
try {
  const __threeUrl = URL.createObjectURL(new Blob([__threeSourceEl.textContent], { type: 'text/javascript' }));
  THREE = await import(__threeUrl);
} catch (blobErr) {
  // Fallback for browsers/settings where blob: module URLs are blocked.
  THREE = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(__threeSourceEl.textContent));
}

/* ---- Tsunami Block Tycoon game code ---- */
try {
${game}
} catch (err) {
  console.error('Failed to start Tsunami Block Tycoon:', err);
  const __loadingText = document.getElementById('loading-text');
  if (__loadingText) {
    __loadingText.textContent = 'Could not start the game: ' + (err && err.message ? err.message : err) +
      ' — try a recent browser with WebGL enabled.';
  }
  window.__gameError = String((err && err.stack) || err);
}
`;

const gameBlock = [
  '<!-- Three.js r169 (MIT) embedded verbatim so the game runs offline from a single file -->',
  '<script type="text/plain" id="three-source">',
  three.trimEnd(),
  '</script>',
  '<script type="module">',
  gameModule.trimEnd(),
  '</script>',
].join('\n');

// --- Assemble ---------------------------------------------------------------
let html = template;
const insert = (marker, value, label) => {
  if (!html.includes(marker)) fail(`src/page.html is missing the ${marker} placeholder (${label}).`);
  html = html.replace(marker, () => value);
};
insert('<!-- INLINE_STYLES -->', `<style>\n${styles.trim()}\n  </style>`, 'styles');
insert('<!-- INLINE_GAME -->', gameBlock, 'game bundle');
html = html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Tsunami Block Tycoon — generated single-file build. Source: src/page.html + style.css + game.js (run: npm run build) -->');

fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');

const total = Buffer.byteLength(html, 'utf8');
console.log('[build] index.html written');
console.log(`        total ${fmt(total)}  (html ${fmt(total - Buffer.byteLength(three) - Buffer.byteLength(styles))}, three.js ${fmt(Buffer.byteLength(three))}, styles+fonts ${fmt(Buffer.byteLength(styles))}, game ${fmt(Buffer.byteLength(game))})`);
console.log('        self-contained: no external scripts, styles, fonts or images required.');
