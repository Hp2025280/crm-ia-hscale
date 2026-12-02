# Status — H SCALE

_Última atualização: 2026-11-05_

## Onde paramos

**Fase 0 (Fundação) concluída e verificada** (2026-12-01): Next, Inngest (função `hello`
executada), Supabase local (chaves publishable e secret testadas, `.env.local` validado pelo
`lib/env.ts`), build de produção, typecheck, lint e testes.

Obs.: o primeiro `db:start` demora porque baixa ~17 imagens Docker; a conexão com o registro da AWS
(public.ecr.aws) teve timeouts, mas o CLI tenta de novo sozinho. Se o Docker travar, reinicie o
Docker Desktop.

Próxima: **Fase 1 — Banco multi-tenant** (começa com a proposta do modelo de dados para sua aprovação).

## Decisões tomadas

| Data       | Decisão                                                                   | Motivo                                                                                                          |
| ---------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 2026-11-05 | npm em vez de pnpm                                                        | habilitar pnpm via corepack exige sudo na máquina do Vitor                                                      |
| 2026-11-05 | Next.js 16.4.5 + TypeScript 5.9 + ESLint 9                                | versões que o template oficial do create-next-app 16.4.5 fixa (TS 7 e ESLint 10 ainda não são o padrão do Next) |
| 2026-11-05 | Versões exatas no `package.json`                                          | builds reproduzíveis                                                                                            |
| 2026-11-05 | Modelos `claude-sonnet-5-5` / `claude-haiku-5-5`                          | confirmados em platform.claude.com/docs (models overview)                                                       |
| 2026-11-05 | Supabase local (Docker) para dev/testes + projetos dev e prod na nuvem    | branching exige plano pago; testes de RLS rodam rápido e de graça localmente                                    |
| 2026-11-05 | Chaves novas do Supabase (publishable/secret) em vez de anon/service_role | padrão atual do Supabase                                                                                        |
| 2026-11-05 | Sentry com toda coleta de dados pessoais desligada                        | SMS, telefones e endereços não podem ir para terceiros                                                          |
| 2026-11-05 | Inngest v4 com eventos tipados via `eventType()` + zod                    | API atual do SDK                                                                                                |

## Pendências do Vitor

- [ ] Salvar o documento original em `docs/requisitos.md` (ainda não existe no repo).
- [ ] Responder as perguntas abertas abaixo (bloqueiam a Fase 1).
- [ ] Criar org **H SCALE** no Supabase + projetos `h-scale-dev` e `h-scale-prod` (ver SETUP §2).
      Hoje a conta conectada só tem a org "CRM Leads".
- [ ] Criar repositório GitHub privado e me passar a URL.
- [ ] **Começar já:** registro A2P 10DLC na Twilio (SETUP §5) e app OAuth do Google + verificação (SETUP §6).
- [ ] Advogado para o texto de consentimento de SMS.

## Perguntas abertas (bloqueiam a Fase 1)

1. Usar uma nova org "H SCALE" no Supabase ou a "CRM Leads"? O projeto existente nela é descartável?
2. Equipe H SCALE precisa de um **platform_admin** que veja todos os tenants? Papéis por tenant
   propostos: `owner`, `manager`, `agent`.
3. Agenda: **uma por empresa** ou **várias** (por técnico/equipe/filial)? Define a constraint
   anti-duplicidade e se o tenant tem um ou vários fusos.

## Próximos passos

1. Vitor responde as perguntas abertas.
2. Apresento a proposta do modelo de dados da Fase 1 para aprovação.
3. Migrations + RLS + seed + testes de isolamento entre tenants.
