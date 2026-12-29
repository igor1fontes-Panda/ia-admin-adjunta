# IA Admin Adjunta

> Estado (29/12/2026): CI verde (186 testes e build Vite passam). Auditoria técnica em `docs/AUDITORIA-2026-12-29.md`. O Supabase legado foi arquivado e o check que falhava deixou de existir. A app é agora instalável (PWA) no Chrome Android e no desktop.

**FONTES AI — Enterprise AI & Automation**

Plataforma web de administração e operações assistidas por IA. O repositório contém uma aplicação Vite/React/TypeScript, módulos de gestão e scripts/workflows associados a agentes operacionais.

## Estado técnico documentado

- Aplicação frontend baseada em Vite, React e TypeScript.
- Áreas de negócio incluem leads, clientes, encomendas, actividade e operações.
- Existem scripts e workflows GitHub Actions para tarefas automatizadas.
- A árvore actual contém componentes de autenticação Better Auth e integração Clerk, bem como código de dados associado a Neon/Drizzle e componentes Supabase legados.
- A CI da branch `main` está verde (verificação de 22/12/2026): lint, testes e build passam. Em verificação local, os 186 testes passam e o build Vite conclui.
- O Supabase legado foi retirado do caminho principal: as migrations 0001 a 0006, os rascunhos de RLS e os scripts de reparação estão em `archive/supabase/` (ver o README dessa pasta). Nada em `src/` ou `api/` usa Supabase; a app corre em Neon + Drizzle.
- A app é uma PWA instalável, sem dependências novas: `public/manifest.webmanifest`, `public/sw.js` e os ícones gerados por `scripts/generate-pwa-icons.py` são servidos tal como estão. O service worker guarda a shell e os assets, e nunca responde por `/api/`. O botão "Instalar app" aparece no canto inferior quando o browser o permite.
- O deployment Vercel está em estado `READY`; isso não constitui, por si só, validação funcional de todos os fluxos.

## Identidade e persistência — decisão pendente

A autoridade definitiva de identidade e a separação entre dados de identidade e dados de negócio ainda exigem reconciliação técnica. A PR #165 (unificação de autenticação com Neon Managed Auth/JWT/JWKS) foi fechada sem merge em 01/12/2026.

- PR de referência: [#165 — auth unification](https://github.com/igor1fontes-Panda/ia-admin-adjunta/pull/165)
- Não assumir que Better Auth, Clerk, Neon ou Supabase são intercambiáveis.
- Não aplicar migrations, alterar RLS, permissões, secrets ou autenticação de produção sem autorização explícita.

## Desenvolvimento

Consultar os scripts em `package.json` e os workflows em `.github/workflows/` para os comandos e gates actuais. Usar a versão Node indicada pelos manifests e pelo CI.

## Critérios de evidência

Este README descreve a estrutura observada, não certifica prontidão comercial. Distinguir sempre código presente, funcionalidade implementada, teste executado, integração real verificada e funcionamento validado em produção.

## Segurança operacional

- Nunca commitar credenciais, tokens ou chaves privadas.
- Manter branches de trabalho isoladas e submeter alterações por Pull Request.
- Proteger `main` e produção.
- Tratar dados de clientes e leads como informação sensível.

---

FONTES AI — Technology & Innovation Portfolio 2026

**Tecnologia. Inteligência. Engenharia. Execução.**
