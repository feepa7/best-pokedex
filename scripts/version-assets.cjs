// Atualiza URLs dos arquivos estáticos conforme seu conteúdo, evitando misturar
// HTML novo com CSS ou módulos antigos guardados no cache do navegador/CDN.
// Executar após qualquer alteração no frontend e antes de criar o commit.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..', 'docs');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const write = (file, content) => fs.writeFileSync(path.join(root, file), content);
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 12);

function updateImports(file, dependencies) {
  let source = read(file);
  for (const dependency of dependencies) {
    const escaped = dependency.replaceAll('.', '\\.');
    const pattern = new RegExp(`(['\"])\\./${escaped}(?:\\?v=[a-zA-Z0-9_-]+)?\\1`, 'g');
    if (!pattern.test(source)) throw new Error(`Import ausente: ${file} → ${dependency}`);
    pattern.lastIndex = 0;
    source = source.replace(pattern, `'./${dependency}?v=${hash(dependency)}'`);
  }
  write(file, source);
}

updateImports('request-history.js', ['history-utils.js']);
updateImports('request-builder.js', ['form-contract.js', 'history-utils.js', 'request-history.js']);
updateImports('app.js', ['config.js', 'request-builder.js', 'collection-utils.js']);
let html = read('index.html');
for (const file of ['styles.css', 'request-builder.css', 'favicon.svg', 'app.js']) {
  const escaped = file.replaceAll('.', '\\.');
  const pattern = new RegExp(`((?:href|src)=\")\\./${escaped}(?:\\?v=[a-zA-Z0-9_-]+)?\"`, 'g');
  if (!pattern.test(html)) throw new Error(`Arquivo não encontrado no HTML: ${file}`);
  pattern.lastIndex = 0;
  html = html.replace(pattern, `$1./${file}?v=${hash(file)}\"`);
}
write('index.html', html);
console.log('URLs de CSS e JavaScript atualizadas com hashes de conteúdo.');
