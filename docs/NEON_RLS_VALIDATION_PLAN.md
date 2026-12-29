# Plano de validação do SQL de RLS do PR #213 numa branch descartável do Neon

Data do plano: 29/12/2026. Repositório: `igor1fontes-Panda/ia-admin-adjunta`, branch `main`.

Objectivo: validar `db/security/neon_data_api_deny_by_default.sql` numa branch descartável do Neon, sem tocar em produção nem em dados.

## 0. Regras de segurança (não negociáveis)

- Não executar em produção. Só em branch descartável.
- Não alterar dados. Os scripts de validação são read-only; a única escrita permitida é a aplicação do SQL candidato na branch descartável.
- Não activar FORCE ROW LEVEL SECURITY. O owner (`neondb_owner`) mantém BYPASSRLS.
- Não criar políticas. O objectivo é deny-by-default para a Data API.
- Não alterar o schema `neon_auth`, identidades, sessões, credenciais, settings da Data API nem dados de produção.
- Guardar sempre a connection string da produção fora deste fluxo; não a usar nos comandos abaixo.
- Se algum passo falhar, parar e documentar. Não improvisar correcções em produção.

## 1. Pré-requisitos

- Acesso ao Neon Console ao projecto `shiny-lab-72957910`.
- Branch de origem: `production` (`br-lively-morning-za6osj2m`).
- Connection string pooled do role owner (`neondb_owner`) da branch descartável (obtida depois de a criar).
- Node 24 + `npm ci` na cópia local do repositório (para os scripts read-only).
- Ficheiros revistos:
  - `db/security/neon_data_api_deny_by_default.sql`
  - `db/security/tests/neon_data_api_deny_by_default.assertions.sql`
  - `db/security/rollback/neon_data_api_deny_by_default.sql`
- Confirmar que os ficheiros não foram alterados desde a revisão:

```bash
cd repo
sha256sum db/security/neon_data_api_deny_by_default.sql \
  db/security/tests/neon_data_api_deny_by_default.assertions.sql \
  db/security/rollback/neon_data_api_deny_by_default.sql
```

Guardar os hashes no registo da validação.

## 2. Criar a branch descartável

No Neon Console:

1. Project `shiny-lab-72957910` → Branches → Create branch.
2. Parent branch: `production` (`br-lively-morning-za6osj2m`).
3. Nome sugerido: `rls-validate-YYYYMMDD-<iniciais>` (ex.: `rls-validate-20261229-ig`).
4. Compute size: o mais pequeno disponível.
5. Criar.

Notas:

- A branch é copy-on-write a partir de `production`: os dados existentes são partilhados por referência; escritas na branch ficam só na branch.
- A produção não é alterada por esta operação.
- Não usar a branch para tráfego real; é só para validação.

Alternativa via API Neon (opcional, requer `NEON_API_KEY` guardado fora do repositório):

```bash
curl -s -X POST \
  "https://console.neon.tech/api/v2/projects/shiny-lab-72957910/branches" \
  -H "Authorization: Bearer $NEON_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"branch":{"name":"rls-validate-YYYYMMDD-ig","parent_id":"br-lively-morning-za6osj2m"}}'
```

## 3. Obter connection strings da branch descartável

No Neon Console, na branch criada:

1. Connection Details → copiar a connection string **pooled** (host com `-pooler`).
2. Confirmar que o role é `neondb_owner`.
3. Guardar em variável de ambiente local (nunca em ficheiro commitado):

```bash
export VALIDATE_DATABASE_URL='postgresql://neondb_owner:<password>@<branch>-pooler.<region>.aws.neon.tech/neondb?sslmode=require'
```

Verificação rápida do role:

```bash
node --input-type=module -e '
import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.VALIDATE_DATABASE_URL);
const [r] = await sql`select current_user as u, current_database() as d, current_schema() as s`;
console.log(JSON.stringify(r));
if (r.u !== "neondb_owner") { console.error("Role inesperado"); process.exit(1); }
'
```

Esperado: `{"u":"neondb_owner",...}`.

## 4. Captura de linha de base (read-only)

Executar no SQL Editor do Neon (branch descartável) ou via `sql.query`. Guardar o resultado em `baseline-<branch>.txt` (local, não commitar).

RLS e FORCE RLS:

```sql
select c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as force_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;
```

Grants por role:

```sql
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
order by grantee, table_name, privilege_type;
```

Contagem de grants por role:

```sql
select grantee, count(*) as n
from information_schema.role_table_grants
where table_schema = 'public'
group by grantee
order by grantee;
```

Policies:

```sql
select schemaname, tablename, policyname, permissive, roles, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```

Default ACLs:

```sql
select d.defaclrole::regrole as role,
       d.defaclnamespace::regnamespace as schema,
       d.defaclobjtype as object_type,
       (aclexplode(d.defaclacl)).grantee::regrole as grantee,
       (aclexplode(d.defaclacl)).privilege_type as privilege
from pg_default_acl d
where d.defaclnamespace = 'public'::regnamespace;
```

Roles e BYPASSRLS:

```sql
select rolname, rolbypassrls, rolsuper, rolcanlogin
from pg_roles
where rolname in ('neondb_owner', 'anonymous', 'authenticated')
order by rolname;
```

Ownership das tabelas:

```sql
select c.relname as table_name, pg_get_userbyid(c.relowner) as owner
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;
```

Sequências:

```sql
select grantee, object_name, privilege_type
from information_schema.role_usage_grants
where object_schema = 'public' and object_type = 'SEQUENCE'
order by grantee, object_name;
```

Guardar todos os resultados com a data e o nome da branch.

## 5. Verificação pré-aplicação (preflight manual)

Confirmar antes de aplicar o SQL candidato:

```sql
select current_user; -- deve ser neondb_owner

select count(*) as n_tables
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';
-- esperado: 11 (ou o número actual de tabelas públicas; o SQL espera 11 específicas)

select count(*) as n_policies
from pg_policies
where schemaname = 'public';
-- esperado: 0 para as 11 tabelas alvo (sem políticas pré-existentes)
```

Se o número de tabelas públicas for diferente de 11, ou se existirem políticas nas tabelas alvo, parar e rever o SQL antes de aplicar.

## 6. Aplicar o SQL candidato (só na branch descartável)

Usar o **SQL Editor do Neon Console** (suporta transações multi-statement). Não usar o driver HTTP para aplicar o ficheiro, porque cada chamada é auto-commit e o `BEGIN`/`COMMIT` do ficheiro não funcionariam como transação.

Passos:

1. Abrir o SQL Editor na branch descartável.
2. Colar o conteúdo integral de `db/security/neon_data_api_deny_by_default.sql`.
3. Executar.
4. Observar o output:
   - Se o preflight falhar, o script lança `RAISE EXCEPTION` e o `BEGIN`/`COMMIT` faz rollback automático. Registar a mensagem exacta.
   - Se passar, deve terminar com "Query returned successfully" e sem erro.

Regras:

- Não editar o SQL durante a aplicação. Se for necessário alterar, voltar ao repositório, alterar, rever e repetir a validação.
- Não aplicar via `drizzle-kit push` nem via migrações.
- Não aplicar em `production`.

## 7. Executar as asserções

No mesmo SQL Editor da branch descartável:

1. Colar o conteúdo integral de `db/security/tests/neon_data_api_deny_by_default.assertions.sql`.
2. Executar.
3. Esperado: sucesso sem `RAISE EXCEPTION`.

Se alguma asserção falhar, registar a mensagem exacta (ex.: "Neon grants contract failed: ...") e parar. Não avançar para os passos seguintes.

## 8. Verificação funcional da aplicação (role owner)

Configurar `.env.local` temporário (não commitar) com a connection string da branch descartável:

```bash
cat > .env.local <<'EOF'
DATABASE_URL=<VALIDATE_DATABASE_URL>
NEON_DATABASE_URL=<VALIDATE_DATABASE_URL>
EOF
```

Executar os scripts read-only/existentes:

```bash
npm run db:neon:health
npm run db:smoke
npm run db:read-back
npm run auth:smoke
```

Esperado:

- `db:neon:health`: "Neon connection OK".
- `db:smoke`: as 11 tabelas listadas com contagens, 0 missing.
- `db:read-back`: leitura de `leads` com total.
- `auth:smoke`: sem erro de permissão.

Arrancar a app local e exercitar as rotas:

```bash
npm run dev
# ou
npm run preview:fullstack
```

Checklist manual (sem alterar dados de produção; a branch descartável tem cópia dos dados):

- Login / sessão.
- Dashboard.
- Leads (listar, criar um lead de teste na branch — é descartável).
- Clients.
- Orders.
- Agent memory (`/api/agents/memory`).
- Webhook Stripe em modo teste (Stripe CLI ou evento de teste; não cobrança real).
- Qualquer outra rota em `api/`.

Critério: nenhuma rota que funcionava antes deixa de funcionar; nenhum erro "permission denied" nos logs; nenhum 500 por permissões.

## 9. Verificação de negação na Data API (anonymous/authenticated)

Se a Neon Data API estiver activa para o projecto/branch, testar acesso directo.

Via SQL (no SQL Editor, como owner):

```sql
-- Teste como anonymous
SET ROLE anonymous;
SELECT count(*) FROM public.leads;        -- deve falhar: permission denied
INSERT INTO public.leads (id) VALUES (gen_random_uuid()); -- deve falhar
UPDATE public.leads SET status = status;   -- deve falhar
DELETE FROM public.leads;                  -- deve falhar
RESET ROLE;

-- Repetir para authenticated e para cada uma das 11 tabelas:
-- account, activity_log, agent_memory, clients, delivery_status,
-- leads, orders, playing_with_neon, session, user, verification
```

Via REST Data API (se activa), com chave anónima:

- `GET /leads` → não deve devolver linhas (vazio ou 401/403).
- `POST /leads` → não deve criar registo.
- Repetir para as 11 tabelas.

Se a Data API não estiver activa:

- Documentar "não aplicável neste momento; reactivar o teste se a Data API for activada no futuro".
- Confiar nos grants revogados (verificado na asserção "Neon grants contract").

Critério: nenhum SELECT/INSERT/UPDATE/DELETE como `anonymous` ou `authenticated` devolve linhas ou sucesso; `neondb_owner` mantém acesso total.

## 10. Teste de rollback (na mesma branch descartável)

Objectivo: confirmar reversibilidade antes de considerar produção.

1. No SQL Editor da branch descartável, aplicar `db/security/rollback/neon_data_api_deny_by_default.sql`.
2. Verificar que o rollback completou sem erro.
3. Confirmar estado restaurado:

```sql
-- RLS desactivado nas 11 tabelas
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname in ('account','activity_log','agent_memory','clients','delivery_status','leads','orders','playing_with_neon','session','user','verification')
order by c.relname;
-- esperado: relrowsecurity = false

-- Grants restaurados para authenticated (~44)
select count(*) as n
from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'authenticated';
```

4. Re-aplicar o SQL candidato (para deixar a branch no estado final hardened) ou descartar a branch. Recomendação: descartar a branch após a validação; manter uma branch final hardened só se for necessário re-testar.

Registar o tempo de rollback.

Nota: este rollback é para validação e reversibilidade. Não é rollback automático de produção.

## 11. Teste de regressão de default privileges

Confirmar que novas tabelas criadas pelo owner não recebem grants a `anonymous`/`authenticated`/`PUBLIC`:

```sql
CREATE TABLE public._rls_validate_tmp (id int);
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name = '_rls_validate_tmp';
-- esperado: sem linhas para anonymous/authenticated/PUBLIC
DROP TABLE public._rls_validate_tmp;
```

## 12. Captura de pós-estado e diff

Re-executar todas as queries da secção 4 na branch pós-aplicação. Comparar com a linha de base. Guardar:

- `baseline-<branch>.txt`
- `post-<branch>.txt`
- `diff-<branch>.txt` (diff entre os dois)
- Logs das asserções, smoke, auth smoke e testes manuais
- Tempo de rollback

Nenhum destes ficheiros deve ser commitado (podem conter metadados do ambiente).

## 13. Critério para avançar para produção (gates)

Todos os seguintes devem ser verdadeiros:

1. Branch descartável criada a partir de `production`; nenhum dado de produção alterado.
2. Preflight do SQL candidato passou (role `neondb_owner`, 11 tabelas, roles existem, sem BYPASSRLS nos roles da Data API, ownership `neondb_owner`).
3. Asserções SQL passaram sem exceção.
4. `db:neon:health`, `db:smoke`, `db:read-back`, `auth:smoke` passaram contra a branch hardened.
5. Nenhuma rota `/api/*` regrediu; nenhum "permission denied" nos logs.
6. Negação confirmada para `anonymous` e `authenticated` em todas as 11 tabelas (ou grants revogados verificados se a Data API não estiver activa).
7. Rollback aplicado e revertido com sucesso na branch descartável; tempo de rollback registado.
8. Teste de default privileges (tabela temporária) passou.
9. Revisão humana do diff before/after por Igor.
10. Autorização explícita e separada para produção (não implícita por esta validação).
11. Janela de manutenção definida e plano de rollback pronto (ficheiro de rollback + connection string de produção confirmada como `neondb_owner` pooled).
12. Backup/snapshot da branch `production` antes da aplicação (Neon point-in-time restore ou branch de backup).

Se algum gate falhar: parar, documentar, corrigir o SQL ou o processo. Não avançar.

## 14. Execução em produção (apenas após gates e autorização)

1. Criar branch de backup a partir de `production` (ex.: `prod-backup-YYYYMMDD`) — não altera produção.
2. Executar `db/security/neon_data_api_deny_by_default.sql` no SQL Editor da branch `production` (como `neondb_owner`).
3. Executar as asserções na `production`.
4. Correr `db:neon:health`, `db:smoke`, `db:read-back` contra produção (read-only) e validar `/api/health` e as rotas.
5. Monitorizar 24-48 horas.
6. Se falhar: aplicar o rollback SQL em produção (já testado) e investigar.

## 15. O que Igor tem de fazer (painéis)

Neon:

- Criar a branch descartável (secção 2) e, depois, a branch de backup.
- Executar o SQL candidato e as asserções no SQL Editor (role owner).
- Confirmar que a connection string pooled usada pela app é `neondb_owner`.
- Não alterar settings da Data API; apenas testar.

GitHub:

- Nenhum código novo é necessário para esta validação.
- Opcional (não recomendado sem segredos dedicados): adicionar workflow `workflow_dispatch` para correr smoke contra uma branch. Manter fora do CI por agora.

Vercel:

- Nada nesta fase. A validação RLS não depende da API pública.
- Confirmar que `DATABASE_URL` em Production é a connection string pooled do owner (para não perder acesso após RLS).

## 16. Artefactos a guardar (não commitar)

- `baseline-<branch>.txt`, `post-<branch>.txt`, `diff-<branch>.txt`
- Logs das asserções, smoke, auth smoke e testes manuais
- Tempo de rollback
- Capturas de ecrã do Neon Console (opcional)

## 17. Riscos e notas

- FORCE RLS não é activado (intencional): o owner mantém BYPASSRLS. Não activar sem rever todas as rotas e testes.
- Sem políticas: a Data API fica deny-by-default. Se no futuro for necessária leitura directa no browser, criar políticas explícitas com testes.
- O índice único em `delivery_status.order_id` continua em aberto (migração separada, não incluída aqui).
- O fallback Supabase nos bots continua em aberto (não afecta esta validação).
- A aplicação continua a usar `/api/*` server-side com Drizzle; esta alteração não muda o caminho de dados da app, apenas fecha a Data API pública.
