// Script para mesclar traduções dos modais nos arquivos i18n existentes
// Execute este arquivo com Node.js: node merge-modals-i18n.js

const fs = require('fs');
const path = require('path');

// Lê os arquivos de modais
const modalsPtBR = JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', 'modals-pt-BR.json'), 'utf8'));
const modalsEnUS = JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', 'modals-en-US.json'), 'utf8'));
const modalsEsES = JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', 'modals-es-ES.json'), 'utf8'));

// Lê os arquivos principais
const ptBR = JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', 'pt-BR.json'), 'utf8'));
const enUS = JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', 'en-US.json'), 'utf8'));
const esES = JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', 'es-ES.json'), 'utf8'));

// Mescla as traduções para TODOS os idiomas
ptBR.modals = modalsPtBR.modals;
enUS.modals = modalsEnUS.modals;
esES.modals = modalsEsES.modals;

// Salva os arquivos atualizados
fs.writeFileSync(
  path.join(__dirname, 'i18n', 'pt-BR.json'),
  JSON.stringify(ptBR, null, 2),
  'utf8'
);

fs.writeFileSync(
  path.join(__dirname, 'i18n', 'en-US.json'),
  JSON.stringify(enUS, null, 2),
  'utf8'
);

fs.writeFileSync(
  path.join(__dirname, 'i18n', 'es-ES.json'),
  JSON.stringify(esES, null, 2),
  'utf8'
);

console.log('✅ Traduções dos modais mescladas com sucesso!');
console.log('✅ Arquivos atualizados:');
console.log('   - i18n/pt-BR.json');
console.log('   - i18n/en-US.json');
console.log('   - i18n/es-ES.json');
