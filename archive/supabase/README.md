# Supabase legado — arquivo (25/12/2026)

Este diretório guarda o que restava do Supabase neste repositório. Nada aqui é
usado em tempo de execução pela aplicação nem por CI.

## Porque foi arquivado

- Nenhum ficheiro em `src/` ou `api/` usava Supabase: a aplicação corre em
  Neon + Drizzle (e Better Auth/Clerk para identidade).
- O check `Supabase Preview` falhava sempre porque as migrations remotas do
  projecto Supabase não existiam no repositório. Reconciliar migrations de uma
  base que a app não lê não desbloqueava nada.
- O workflow `.github/workflows/supabase-migrations.yml` aplicava SQL a uma base
  remota em cada push. Foi removido: já não há migrations para aplicar.

## Conteúdo

- `migrations/0001_init.sql` … `0006_lock_legacy_supabase_data_api.sql` —
  histórico do schema antigo. Serve de referência e de registo para uma
  migração futura, não é executado por nada.
- `tests/` — teste SQL do 0006.
- `drafts/` — rascunho de endurecimento de RLS (nunca aplicado).
- `config.toml` — configuração da CLI do Supabase.
- `fix-supabase-migrations.sh` — script antigo que tentava reparar o histórico
  de migrations remotas. Ficou aqui para não ser corrido por engano.
- `supabase-legacy-bot-smoke.mjs` — smoke test dos bots pelo caminho Supabase
  legado.

## O que continua a usar Supabase

Os scripts dos bots (`scripts/bot-db.mjs`, `scripts/bot-lib.mjs`, entre outros)
mantêm o cliente Supabase como caminho antigo, mas preferem Neon quando existe
`DATABASE_URL` ou `NEON_DATABASE_URL`. A base remota não foi alterada nem
apagada. Para passar os bots a Neon apenas, define um desses segredos no
GitHub e remove as variáveis `SUPABASE_*` do workflow `ai-bots.yml`.

## Se precisares de voltar atrás

O histórico do git tem tudo: `git log --all -- supabase/`.
