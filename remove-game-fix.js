const fs = require('fs');
const path = require('path');
const app = require('electron').app;

// 🔴 SCRIPT FORÇA REMOÇÃO DEFINITIVA DE JOGO DO ARQUIVO JSON
function removeGameDefinitively(gamePathToRemove, profileDataPath) {
    try {
        // Caminho exato do arquivo passado DIRETO do main.js (já correto para perfil ativo)
        const jsonPath = path.join(profileDataPath, 'sagile-app-data.json');
        
        console.log('🔍 Editando arquivo:', jsonPath);
        
        // Lê o arquivo DIRETO DO DISCO
        const raw = fs.readFileSync(jsonPath, 'utf8');
        const data = JSON.parse(raw);
        
        // 🔴 REMOVE O JOGO DEFINITIVAMENTE (NÃO MARCA COMO HIDDEN)
        const before = data.library.items.length;
        data.library.items = data.library.items.filter(it => 
            it.path.toLowerCase() !== gamePathToRemove.toLowerCase()
        );
        const after = data.library.items.length;
        
        // ✅ SALVA O ARQUIVO NOVO DIRETO NO DISCO
        fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');
        
        console.log(`✅ REMOVIDO! Antes: ${before} jogos, Depois: ${after} jogos`);
        return true;
    } catch (err) {
        console.error('❌ Erro:', err.message);
        return false;
    }
}

// Exportar para usar no preload
if (typeof module !== 'undefined') {
    module.exports = { removeGameDefinitively };
}