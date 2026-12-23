# Changelog

Todos os cambios relevantes deste repositório são registados aqui. O formato segue o Keep a Changelog.

Este ficheiro foi reconstruído a partir dos commits de `main` em 22/12/2026. O conteúdo anterior era apenas a linha `... shell ...`.

## [Não publicado] — 22/12/2026 (`f1e55d9`)

### Corrigido

- Contrato monetário DATA-01: normalização dos valores monetários na base de dados, API, tipos e motor (domínio positivo), com testes de contrato.
- Formatação Prettier na `main`; o CI volta a passar.

### Alterado

- CodeQL: adicionado `codeql.yml` e passagem para o default setup do GitHub.

### Dependências

- Actualizações Dependabot de Dezembro de 2026: `next` 16.5.3, `@clerk/react` 6.22.4, `@google/genai` 3.12.0, `react-router-dom` 7.18.8, `stripe` 23.4.0, `@supabase/supabase-js` 2.120.1, `zod` 4.6.7, `vite` 8.4.2, `postcss` 8.5.35, entre outras.

### Documentação

- README alinhado com a auditoria verificada do repositório.
- ADR de autenticação e documentos de segurança Neon/Supabase.

## 27 a 30/11/2026

### Adicionado

- ECC bundle do IA-Admin-Adjunta e corpus de referência de engenharia em sete domínios.
- Controlador de preview interno no CI, com actions fixas por SHA.
- Cobertura de regressão para autenticação e para o controlador de preview.

### Corrigido

- Import ESM partilhado de administração.
- Formatação e dependências transitivas das actions do CI.

## 29/08/2026

### Adicionado

- Versão inicial: dashboard de administração em Vite, React e TypeScript.
