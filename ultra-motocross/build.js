// Baut dist/index.html (eine einzige, eigenständige HTML-Datei) aus src/*.js, src/style.css und src/template.html
const fs = require('fs'), path = require('path');
// Aufruf: node build.js [Zielordner]  (Standard: ./dist)
const src = path.join(__dirname, 'src'), out = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'dist');
const files = fs.readdirSync(src).filter(f => /^\d\d_.*\.js$/.test(f)).sort();
let js = '';
for (const f of files) {
  const code = fs.readFileSync(path.join(src, f), 'utf8');
  try { new Function(code); } catch (e) { console.error('Syntaxfehler in ' + f + ': ' + e.message); process.exit(1); }
  js += '\n// ---- ' + f + ' ----\n' + code + '\n';
}
try { new Function(js); } catch (e) { console.error('Syntaxfehler im Gesamtbündel: ' + e.message); process.exit(1); }
const css = fs.readFileSync(path.join(src, 'style.css'), 'utf8');
const tpl = fs.readFileSync(path.join(src, 'template.html'), 'utf8');
const html = tpl.replace('/*CSS*/', () => css).replace('/*JS*/', () => '(function(){\n' + js.replace(/<\/script/gi, '<\\/script') + '\n})();');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('OK ' + path.relative(process.cwd(), path.join(out, 'index.html')) + ' ' + Math.round(html.length / 1024) + ' KB, ' + files.length + ' Module');
