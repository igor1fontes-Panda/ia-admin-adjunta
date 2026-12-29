# Auditoria técnica — 29/12/2026

Repositório `igor1fontes-Panda/ia-admin-adjunta`, branch `main`, commit base
`8e2a86d`. Estado verificado sem migrações e sem alterações de dados.

## O que foi verificado

- `npm ci` numa cópia limpa: OK.
- `npm run lint`: OK.
- `npm run format:check`: OK.
- `npm run typecheck`: OK.
- `npm test`: 27 ficheiros, 186 testes, todos passam.
- `npm run build` (Vite): OK.
- `npm audit --audit-level=low`: 0 vulnerabilidades.
- `node scripts/check-vercel-function-count.mjs`: 12/12 funções.
- URL público Freebuff `https://admin-adjunta-uq13jn.freebuff.site/`: HTTP 200.
  `.../api/health`: HTTP 404 (`API is not available on this static site.`).
- URL Vercel `https://project-orgt3.vercel.app/`: HTTP 302 para login Vercel
  (Deployment Protection). O mesmo para `/api/health`.
- Código em `api/`, `db/`, `server/`, `src/`, `scripts/` e workflows em
  `.github/workflows/`.

## Problemas corrigidos (commits na `main`)

1. **`/api/agents/memory` não existia como endpoint.** O frontend chama
   `/api/agents/memory`, mas só existe `api/agents.ts` (respondia em
   `/api/agents`) e a rewrite geral enviava o pedido para `index.html`.
   Corrigido com rewrite em `vercel.json` (sem criar nova função serverless,
   porque o limite Hobby de 12 já está atingido).
2. **Webhook Stripe usava `db.transaction()` com driver `neon-http`.** Esse
   driver lança `No transactions support in neon-http driver`, por isso os
   pagamentos Stripe falhavam sempre ao gravar a encomenda. Substituído por uma
   única instrução SQL atómica e idempotente (CTEs com `on conflict` na
   referência da sessão).
3. **`deploy-status.yml` com agendamento errado e URL fixa.** O cron
   `30 */6 * * 6` corria apenas aos sábados; passou a `30 */6 * * *`. Passou a
   usar `vars.SITE_URL` (fallback `https://project-orgt3.vercel.app`) e a
   verificar `/api/health`, com aviso quando o host é estático (404) ou está
   protegido (302).
4. **`.env.example` incompleto.** Faltavam 17 variáveis usadas no código
   (Neon Auth, Clerk, Stripe price IDs, Better Auth URL/secret, etc.). O
   template foi completado e a lista `PENDING` do teste ficou vazia.
5. **Documentação desatualizada.** `docs/WORKFLOWS_AND_AI_BOT_SETUP.md` dizia
   4 workflows, Supabase como armazenamento principal e `SITE_URL` já usado no
   health check. Foi alinhado com o código real (Neon, workflows, API apenas na
   Vercel).

## Em aberto (não corrigido nesta auditoria)

- **RLS/FORCE RLS no Neon:** 11 tabelas públicas continuam sem RLS. O SQL do
  PR #213 (`db/security/neon_data_api_deny_by_default.sql` e testes/rollback)
  está no repositório mas não foi executado. Não foram feitas migrações nem
  alterados dados. Requer revisão e execução manual de Igor numa branch/Neon
  própria de produção.
- **API não responde em produção pública:**
  - O site Freebuff é estático e não executa `api/*`.
  - O deployment Vercel está protegido por Vercel Authentication (302).
  - É necessário confirmar variáveis de ambiente na Vercel Production
    (`DATABASE_URL`, `BETTER_AUTH_SECRET`/`AUTH_SECRET`, `BETTER_AUTH_URL`,
    `PUBLIC_SITE_URL` e, se aplicável, `VITE_NEON_AUTH_URL`, Clerk e Stripe).
  - Confirmar que o deployment Vercel foi construído a partir da `main`
    atualizada.
- **Stripe concorrente:** sem índice único em `delivery_status.order_id`, dois
  webhooks simultâneos da mesma sessão podem em teoria criar duas linhas de
  entrega. O pedido em si é idempotente pela referência única. Corrigir com
  migração própria (não aplicada aqui).
- **Fallback Supabase nos bots:** `scripts/bot-db.mjs` e `scripts/bot-lib.mjs`
  ainda dependem de `@supabase/supabase-js` como fallback. Não afeta o Neon,
  mas mantém a dependência e os secrets legados.
- **`README.env-vars.md`** ainda menciona `BRIEFING_BUCKET` em Supabase Storage;
  os briefings de voz continuam ligados a esse legado.
- **`src/lib/errors.ts`** mantém o código `SUPABASE_ERROR` (nome legado, sem
  dependência direta do Supabase).

## Ações para Igor

### Neon

1. Rever o SQL de `db/security/neon_data_api_deny_by_default.sql` (PR #213) e
   executá-lo manualmente na branch de produção `production`
   (`br-lively-morning-za6osj2m`), depois correr
   `db/security/tests/neon_data_api_deny_by_default.assertions.sql`.
2. Confirmar que a aplicação usa a connection string pooled e o role dono
   (`neondb_owner`), para não perder acesso após ativar RLS.

### GitHub

1. Confirmar os secrets `DATABASE_URL`, `NEON_DATABASE_URL`, `GEMINI_API_KEY`
   (e opcionalmente `BLACKBOX_API_KEY`, `HUME_API_KEY`) em
   Settings → Secrets and variables → Actions.
2. Definir a variable `SITE_URL` com o domínio público de produção que o
   `deploy-status.yml` deve verificar.
3. Opcional: adicionar `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`
   para o `deploy.yml` fazer deploy por CI (ou manter a integração nativa).
4. Confirmar que o ambiente `production` não tem secrets Supabase legados que
   já não são necessários (podem ficar como fallback).

### Vercel

1. Garantir que o projeto `ia-admin-adjunta` tem as variáveis de produção
   listadas acima.
2. Desativar Deployment Protection para o domínio público de produção (ou
   configurar um domínio público sem SSO), para que `/api/health` e a app
   respondam a pedidos externos.
3. Fazer novo deploy da `main` depois dos commits desta auditoria e confirmar
   que `GET /api/health` devolve `{"ok":true,...}` e que
   `GET /api/agents/memory` devolve 401 sem sessão (em vez de HTML ou 404).
4. Não usar o site Freebuff estático para a API: ele só aloja o frontend.
