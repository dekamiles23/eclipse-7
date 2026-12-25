const fs = require('fs');
let c = fs.readFileSync('metadataService.js', 'utf8');

const oldSuffixes = `SUFFIXES = /\\b(final|demo|beta|alpha|repack|goty|deluxe|complete|edition|remastered|hd|4k|dx|usa|eur|jpn|pal|ntsc|multi\\d?|disc\\s?\\d|cd\\s?\\d|dvd\\s?\\d)\\b/gi;`;

const newSuffixes = `SUFFIXES = /\\b(final|demo|beta|alpha|repack|goty|deluxe|complete|edition|remastered|hd|4k|dx|usa|eur|jpn|pal|ntsc|multi\\d?|disc\\s?\\d|cd\\s?\\d|dvd\\s?\\d|dublado|legendado|pt|br|en|ja|fr|de|es|it|traduzido|traducao|tradu\\u00e7\\u00e3o|ptbr|enus|enpt)\\b/gi;`;

if (c.includes(oldSuffixes)) {
    c = c.replace(oldSuffixes, newSuffixes);
    fs.writeFileSync('metadataService.js', c, 'utf8');
    console.log('OK');
} else {
    console.log('NOT FOUND');
    const i = c.indexOf('SUFFIXES');
    console.log(JSON.stringify(c.substring(i, i+150)));
}
