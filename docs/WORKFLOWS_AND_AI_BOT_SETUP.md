# Workflows & AI Bot Setup — Fontes AI Admin Adjunta

Estado verificado em 29/12/2026. O armazenamento principal é **Neon Postgres**
(`DATABASE_URL` / `NEON_DATABASE_URL`). O Supabase legado ficou apenas como
fallback opcional dos bots (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`); não
é necessário para a aplicação nem para os bots quando o Neon está configurado.

## Workflows em `.github/workflows/`

| Workflow            | Ficheiro                  | O que faz                                                                                                                                                           |
| ------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI                  | `ci.yml`                  | `npm ci`, limite de funções Vercel, testes Python, `pip-audit`, `npm audit`, lint, Prettier, typecheck, 186 testes, build Vite e verificação de segredos no bundle. |
| Deploy to Vercel    | `deploy.yml`              | Deploy opcional por CI; salta sem erro se `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` não existirem.                                                       |
| Deploy Status       | `deploy-status.yml`       | Verifica a cada 6 horas o site (`vars.SITE_URL`, fallback `https://project-orgt3.vercel.app`) e `/api/health`.                                                      |
| Autonomous AI Bots  | `ai-bots.yml`             | Bots diários/horários com Neon: lead-hunter, growth, teacher, manager, skills-scout, error-handler e insight (Python).                                              |
| Preview environment | `preview-environment.yml` | Calcula ações de preview em pull requests (sem escrever na API GitHub).                                                                                             |
| Stale               | `stale.yml`               | Fecha issues/PRs inativos.                                                                                                                                          |
| Copilot setup       | `copilot-setup-steps.yml` | Passos de ambiente para o Copilot.                                                                                                                                  |

## Secrets e variables necessários

### Bots (Neon)

| Nome                | Onde obter                                                       |
| ------------------- | ---------------------------------------------------------------- |
| `DATABASE_URL`      | Neon Console → Connection Details → connection string **pooled** |
| `NEON_DATABASE_URL` | Alternativa à anterior (os scripts aceitam qualquer um dos dois) |
| `GEMINI_API_KEY`    | https://aistudio.google.com → Get API key                        |
| `BLACKBOX_API_KEY`  | Opcional, segundo fornecedor de IA                               |
| `HUME_API_KEY`      | Opcional, briefings de voz                                       |

Sem chaves de IA, os bots continuam a correr com regras determinísticas sobre
dados reais. Sem Neon nem Supabase, os bots saem com código 0 e dizem que não
há armazenamento configurado; nunca inventam dados.

### Aplicação na Vercel (Production)

- `DATABASE_URL` (Neon pooled)
- `BETTER_AUTH_SECRET` (ou `AUTH_SECRET`)
- `BETTER_AUTH_URL` e `PUBLIC_SITE_URL` com o domínio de produção
- Opcional: `VITE_NEON_AUTH_URL` (Neon Auth gerido), `CLERK_SECRET_KEY`,
  `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`

### Monitorização

| Nome                                                 | Tipo     | Uso                                             |
| ---------------------------------------------------- | -------- | ----------------------------------------------- |
| `SITE_URL`                                           | variable | URL público verificado pelo `deploy-status.yml` |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | secrets  | Ativam o `deploy.yml`                           |

## Deployment e API

- As funções serverless estão em `api/` e só correm em deployments Vercel (ou
  equivalente que execute funções). O site estático Freebuff
  (https://admin-adjunta-uq13jn.freebuff.site) serve apenas o frontend: o
  `/api/health` responde 404 com `{"error":"API is not available on this static site."}`.
- O deployment Vercel conhecido (`https://project-orgt3.vercel.app`) está
  protegido por Vercel Authentication (302 para login SSO), por isso a API não
  responde publicamente sem sessão Vercel.
- Para a API responder em produção é preciso: deployment Vercel com as funções
  `api/*`, variáveis de ambiente de produção definidas, e Deployment Protection
  desativada para o domínio público (ou domínio público sem proteção).
- `/api/agents/memory` é reescrito para `/api/agents` em `vercel.json`.

## Base de dados

- 11 tabelas públicas do Neon continuam sem RLS/FORCE RLS. O SQL do PR #213
  (`db/security/neon_data_api_deny_by_default.sql`) foi revisto mas **não foi
  executado**. Não há migrações automáticas no CI nem no deploy.
- Ver `docs/AUDITORIA-2026-12-29.md` para o estado completo e ações pendentes.

## Verificação local

```bash
npm ci
npm run lint && npm run format:check && npm run typecheck && npm test && npm run build
npm run bot:leads          # precisa de DATABASE_URL em .env.local
npm run db:neon:health     # testa ligação ao Neon
```

Nunca commitar `.env.local` nem credenciais.
