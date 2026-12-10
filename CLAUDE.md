# PsicoBook — instruções para o Claude Code

App de agenda e financeiro para uma psicóloga (a Lu). Interface e textos em **português do Brasil**; a usuária não é técnica, então mensagens de erro e rótulos devem ser simples e diretos.

## Comandos

- `npm run dev:demo` — roda sem Supabase (dados no localStorage)
- `npm run lint` — `tsc --noEmit`
- `npm test` — vitest das regras de negócio (`tests/`)
- `npm run test:e2e` — Playwright no modo demonstração, desktop (1280px) e celular (375px)
- `npm run build`

Antes de dar uma tarefa por concluída: `npm run lint && npm test && npm run test:e2e`.

## Arquitetura

- `lib/domain/` é **puro** (sem React, sem I/O) e é onde ficam as regras. Toda regra nova ou alterada ganha teste em `tests/domain.test.ts`.
- `lib/data/repo.ts` define a interface `Repo`; há duas implementações (`supabaseRepo`, `localRepo`). Mudou o modelo? Atualize as duas e o mapeamento camelCase ↔ snake_case.
- `lib/store.tsx` aplica mudanças de forma otimista e grava em seguida; em erro, mostra um aviso e recarrega do banco.
- Datas são strings `AAAA-MM-DD` em horário local; horários `HH:MM`; dia da semana `0 = segunda … 6 = domingo`.

## Regras de negócio que não são óbvias

- **Horários fixos** viram sessões "virtuais" (`virtual: true`, id `v:<slotId>:<data>`) até a Lu abrir e salvar; aí viram linha em `sessions` com `slot_id` + `slot_date`. Nunca grave sessões virtuais em massa.
- **Quinzenal** é ancorado na semana da data inicial do horário (`start_date`).
- **Falta**: `cobrada` entra na cobrança; `bonificada` não; `repor` fica pendente até agendar a reposição, que vira `reposta`. Reposição (`replaces_id`) nunca é cobrada.
- **Extra** = sessão fora de horário fixo e que não é reposição. Em pacote, uma extra com preço é cobrada à parte e não consome o pacote.
- **Pendências** (Financeiro) juntam todos os meses até hoje; **Mês a mês** é o faturamento por mês.
- Excluir sessão de horário fixo a marca como `cancelada` (para não reaparecer como virtual).

## Banco (Supabase)

- Migrações em `supabase/migrations/` — nunca edite uma migração já aplicada; crie outra.
- Toda tabela nova precisa de `owner_id uuid default auth.uid()` e política RLS `owner_id = auth.uid()` (veja a migração inicial).
- Dados de pacientes são sensíveis (LGPD): nada de logs com dados pessoais, nada de serviços de terceiros sem combinar antes.

## Interface

- CSS em `app/globals.css` (sem framework). Breakpoint do celular: `max-width: 760px`.
- No celular os campos usam fonte de 16px (evita zoom no iPhone) e nada pode passar da largura da tela; o teste e2e verifica isso.
