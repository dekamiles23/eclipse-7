# Sistema de Traduções - Eclipse-7

## 📋 Visão Geral

Sistema completo de internacionalização (i18n) para os modais do Eclipse-7, com suporte para múltiplos idiomas.

## 🌍 Idiomas Suportados

- 🇧🇷 **Português (PT)** - Padrão
- 🇺🇸 **Inglês (EN)**
- 🇪🇸 **Espanhol (ES)**
- 🇫🇷 **Francês (FR)**

## 🎯 Modais Traduzidos

### ✅ Implementados
1. **Pasta de Jogos** - Gerenciamento de diretórios de jogos
2. **Biblioteca** - Visualização da coleção de jogos
3. **Loja** - Interface da loja de jogos
4. **Screenshots** - Galeria de capturas de tela
5. **Ativar Código** - Ativação de códigos de jogos
6. **Adicionar Jogo Manualmente** - Formulário completo de adição
7. **Gerenciar Metadados** - Busca automática de informações

## 🚀 Como Usar

### Para Usuários

1. **Trocar Idioma:**
   - Clique no seletor de idioma no canto superior direito da navbar
   - Selecione o idioma desejado (🇧🇷 PT, 🇺🇸 EN, 🇪🇸 ES, 🇫🇷 FR)
   - A interface será atualizada automaticamente
   - Sua preferência será salva no navegador

### Para Desenvolvedores

#### Adicionar Novas Traduções

1. **Abra o arquivo:** `i18n/translations.js`

2. **Adicione as chaves de tradução:**

```javascript
const translations = {
    pt: {
        'modals.seuModal.titulo': 'Título em Português',
        'modals.seuModal.descricao': 'Descrição em Português'
    },
    en: {
        'modals.seuModal.titulo': 'Title in English',
        'modals.seuModal.descricao': 'Description in English'
    },
    // ... outros idiomas
};
```

3. **No HTML, adicione o atributo `data-i18n-modal`:**

```html
<h2 data-i18n-modal="modals.seuModal.titulo">Título em Português</h2>
<p data-i18n-modal="modals.seuModal.descricao">Descrição em Português</p>
```

4. **Para inputs e textareas (placeholders):**

```html
<input type="text" data-i18n-modal="modals.seuModal.placeholder" placeholder="Texto padrão">
```

#### Adicionar Novo Idioma

1. **No arquivo `translations.js`, adicione o novo idioma:**

```javascript
const translations = {
    pt: { /* ... */ },
    en: { /* ... */ },
    es: { /* ... */ },
    fr: { /* ... */ },
    de: { // Alemão
        'modals.pastaJogos.title': 'Spielordner',
        // ... todas as outras chaves
    }
};
```

2. **No HTML, adicione a opção no seletor:**

```html
<select id="languageSelector" onchange="applyTranslations(this.value)">
    <option value="pt">🇧🇷 PT</option>
    <option value="en">🇺🇸 EN</option>
    <option value="es">🇪🇸 ES</option>
    <option value="fr">🇫🇷 FR</option>
    <option value="de">🇩🇪 DE</option>
</select>
```

## 📁 Estrutura de Arquivos

```
Eclipse-7 para programar/
├── i18n/
│   ├── i18n.js              # Sistema i18n existente
│   └── translations.js      # Novas traduções dos modais
├── index.html               # HTML com atributos data-i18n-modal
├── script.js                # Inicialização das traduções
└── language-selector.css    # Estilos do seletor de idioma
```

## 🔧 Funções Principais

### `applyTranslations(lang)`
Aplica as traduções para o idioma especificado.

```javascript
applyTranslations('en'); // Muda para inglês
```

### `loadSavedLanguage()`
Carrega o idioma salvo do localStorage ao iniciar a página.

```javascript
document.addEventListener('DOMContentLoaded', loadSavedLanguage);
```

## 💾 Armazenamento

O idioma selecionado é salvo automaticamente no `localStorage` com a chave `sagile_language`.

## 🎨 Personalização

### Estilos do Seletor

Edite `language-selector.css` para personalizar a aparência:

```css
#languageSelector {
    background: rgba(26, 31, 58, 0.8);
    border: 1px solid rgba(0, 212, 255, 0.3);
    /* ... seus estilos */
}
```

## 📝 Convenções de Nomenclatura

- Chaves de tradução seguem o padrão: `modals.nomeDoModal.elemento`
- Exemplos:
  - `modals.pastaJogos.title`
  - `modals.biblioteca.closeButton`
  - `modals.adicionarJogo.titleLabel`

## ⚠️ Notas Importantes

1. **Sempre adicione traduções para TODOS os idiomas** ao criar novas chaves
2. **Mantenha o texto padrão em português** no HTML como fallback
3. **Use `data-i18n-modal`** para elementos que devem ser traduzidos
4. **Teste em todos os idiomas** antes de fazer commit

## 🐛 Troubleshooting

### Tradução não aparece
- Verifique se a chave está correta em `translations.js`
- Confirme que o atributo `data-i18n-modal` está no elemento
- Verifique o console do navegador para erros

### Idioma não salva
- Verifique se o localStorage está habilitado no navegador
- Limpe o cache e tente novamente

## 📞 Suporte

Para adicionar mais idiomas ou reportar problemas, entre em contato com a equipe de desenvolvimento.

---

**Versão:** 1.0.0  
**Última atualização:** 2024
