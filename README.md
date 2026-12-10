# PsicoBook

Agenda e financeiro do consultório de psicologia: pacientes com horários fixos (semanais ou quinzenais), sessões no consultório ou online, faltas (cobrar, bonificar ou repor), sessões extras, pacotes mensais e uma lista de pendências de pagamento de todos os meses.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Supabase (Postgres + Auth, região São Paulo) · Vercel.

## Rodar no seu computador

```bash
npm install
npm run dev:demo        # modo demonstração: sem login, dados só no navegador
```

Com o Supabase de verdade:

```bash
cp .env.example .env.local   # preencha URL e anon key
npm run dev
```

## Testes

```bash
npm run lint       # checagem de tipos
npm test           # regras de negócio (vitest)
npm run test:e2e   # fluxos no navegador, desktop e celular (Playwright, modo demonstração)
```

## Colocar no ar (uma vez)

### 1. Supabase

1. Crie um projeto em [supabase.com](https://supabase.com) na região **South America (São Paulo)**. Dados de pacientes de psicologia são dados sensíveis pela LGPD; manter o banco no Brasil simplifica.
2. **SQL Editor** → cole e rode `supabase/migrations/20261210000000_init.sql`. (Ou, com a CLI: `supabase link` e `supabase db push`.)
3. **Authentication → Sign In / Providers**: desligue **Allow new users to sign up**. Só entra quem você cadastrar.
4. **Authentication → Users → Add user**: crie o usuário da Lu (e-mail e senha). Marque *Auto confirm user*.
5. **Authentication → URL Configuration**: em *Site URL*, coloque o endereço de produção (ex.: `https://psicobook.vercel.app`) e, em *Redirect URLs*, `https://psicobook.vercel.app/auth/callback`.
6. **Project Settings → API**: copie a *Project URL* e a *anon public key*.

### 2. Vercel

1. *Add New → Project* → importe este repositório.
2. Em *Environment Variables*, preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. *Deploy*. Para um domínio próprio, *Settings → Domains* (e atualize as URLs do passo 1.5).

### 3. Trazer os dados do protótipo

No protótipo antigo: **Backup → Copiar backup**. No PsicoBook: **Conta e dados → Importar do protótipo**, cole e importe.

## Como o código está organizado

| Pasta | O quê |
|---|---|
| `lib/domain/` | Regras de negócio puras (sem React, sem banco), cobertas por testes |
| `lib/data/` | Onde os dados moram: `supabaseRepo` (produção) e `localRepo` (demonstração) |
| `lib/store.tsx` | Estado da tela; atualiza na hora e grava em seguida |
| `components/` | Telas e formulários |
| `app/` | Rotas do Next.js (`/agenda`, `/pacientes`, `/financeiro`, `/dados`, `/login`) |
| `supabase/migrations/` | Esquema do banco e políticas de acesso (RLS) |

## Segurança

- Toda tabela tem **RLS**: cada linha pertence a uma usuária (`owner_id = auth.uid()`), e ninguém lê nem altera dados de outra conta, mesmo com a chave pública.
- Visitantes sem login não acessam nada (o middleware redireciona para `/login` e o banco recusa).
- Cabeçalhos de segurança e `noindex` em `next.config.ts`.
