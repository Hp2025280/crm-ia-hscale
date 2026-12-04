@AGENTS.md

# H SCALE — contexto para sessões do Claude Code

## Produto

IA de atendimento comercial por **SMS** para empresas de **HVAC nos EUA**, multi-tenant (vendida
para várias empresas). Atende leads em tempo real, qualifica, registra pedidos de visita/estimate
(confirmados por um humano no painel), faz follow-up, transfere para humanos e registra tudo no CRM próprio.

**Escopo atual: MVP enxuto** (decidido em 2026-12-02, detalhes em `docs/ROADMAP.md`): uma empresa
piloto (**High Flow**, MA — playbook v1.0), IA coleta preferência de horário → humano confirma, config
do tenant por seed, painel mínimo, cadência fixa do playbook (SMS automáticos + tarefas de ligação
para a atendente). No horário comercial a atendente qualifica; fora dele a IA qualifica por SMS e
passa para ela. A IA nunca menciona valores. Conectar agenda: pedido, falta decidir qual.
Não construa o que foi cortado sem o Vitor pedir.

**Princípio central:** a IA executa tarefas comerciais delimitadas; o banco (CRM) é a verdade
operacional; o humano controla exceções, negociação e decisões técnicas.

Requisitos completos: `docs/requisitos.md`. Fases: `docs/ROADMAP.md`. Onde paramos: `docs/STATUS.md`.

## Como trabalhar neste repo

- Fale com o Vitor (dono do produto) em **português do Brasil**. Código, tabelas, variáveis e
  commits em **inglês**.
- Antes de codar cada fase: plano curto → aprovação do Vitor. Ao fim de cada fase: o que foi feito,
  como testar, ações manuais dele, riscos, próxima fase. Atualize `docs/STATUS.md` e `docs/ROADMAP.md`.
- "continuar" em sessão nova → ler este arquivo e `docs/STATUS.md`, dizer onde estamos e o próximo passo.
- Nunca inventar chaves, IDs ou credenciais. Placeholders em `.env.example`. Nunca commitar segredos.
- Simples e explícito > abstração. **Sem frameworks de agente** (LangChain etc.): SDK oficial
  `@anthropic-ai/sdk` com tool use.
- Confirmar versões de libs e IDs de modelos na documentação oficial antes de usar.
- Next.js 16: ler `node_modules/next/dist/docs/` antes de usar APIs do framework
  (ex.: `middleware` agora é `proxy.ts`).
- Gerenciador de pacotes: **npm** (pnpm exigiria sudo na máquina do Vitor). Versões fixadas (exatas).

## Arquitetura (não mudar sem consultar o Vitor)

- Um único app **Next.js 16** (App Router, TS estrito) na **Vercel**: painel, webhooks, agente, jobs.
- **Supabase**: Postgres, Auth do painel, Realtime (inbox), RLS. Migrations em `supabase/migrations`.
  Tipos gerados em `lib/db/types.ts` (`npm run db:types`, nunca editar à mão).
- **Twilio** SMS: Messaging Service/subconta por tenant, números exclusivos, assinatura validada
  em todo webhook, status callbacks.
- **Anthropic**: `claude-sonnet-5-5` conduz a conversa; `claude-haiku-5-5` classifica/extrai
  (IDs confirmados em platform.claude.com em 2026-11-05; configuráveis por env). Prompt caching
  na parte fixa do prompt de cada tenant.
- **Inngest** (`/api/inngest`): fila, retries, debounce, concorrência por conversa, follow-ups e
  lembretes. **Não** usar cron da Vercel nem `setTimeout`.
- **Agendamento no MVP:** a IA cria `appointment_requests` (dia/período preferido); humano confirma
  data/hora no painel; só então sai SMS de confirmação e lembrete. **Google Calendar** (OAuth por
  tenant, freebusy, revalidação na reserva) fica para depois do MVP — não bloquear na modelagem.
- **zod** valida toda entrada: env, webhooks, formulários, args e saídas de tools.
- **shadcn/ui** (base-nova) + Tailwind 4 no painel. **Sentry** para erros, com coleta de dados
  pessoais desligada (`lib/observability/sentry-options.ts`).

## Regras invioláveis

1. **Tenant é resolvido pelo servidor, nunca pela IA.** Por número `To` (`phone_numbers`), endpoint/
   chave do formulário (nunca campo oculto). Número não cadastrado → `unrouted_messages` + alerta, sem resposta.
2. **Isolamento total entre tenants.** Toda tabela de dados de cliente tem `tenant_id` + RLS. Lead único
   por `(tenant_id, phone)`. Com o client admin (`lib/db/admin.ts`, ignora RLS), **toda query filtra
   `tenant_id` explicitamente**.
3. **A IA só age via tools**; `tenant_id` é injetado pelo servidor, nunca argumento do modelo. Tools
   validam tudo e retornam erro estruturado em vez de inventar.
4. **Nunca inventar** horários, preços ou serviços; não prometer resultados; **a IA nunca confirma
   agendamento** (no MVP só um humano confirma; a IA diz que a equipe vai confirmar); não alterar orçamentos nem oferecer descontos; não orientar reparos perigosos.
5. **Emergências** (gás, monóxido de carbono, fumaça, faísca, risco): detecção determinística por
   palavras-chave **antes** da IA + classificação. Resposta com **texto fixo revisado** (sair do local,
   ligar 911/distribuidora de gás) + alerta imediato a humano. O modelo não redige essa mensagem.
6. **Compliance SMS EUA** (TCPA, CTIA, A2P 10DLC): STOP/HELP, descadastro em linguagem natural
   (EN/PT), consentimento gravado (telefone, data, IP, user agent, URL, versão do texto), janela
   8h–21h no fuso do lead (configurável por estado).
7. **Porta única de envio** `lib/sms/send.ts`: checa opt-out, controle humano, IA desligada, horário,
   limite de frequência e duplicidade imediatamente antes de enviar.
8. **Idempotência:** inbound com `MessageSid` único; envios com chave de dedup; no máximo uma
   solicitação de agendamento aberta por lead (constraint no banco). Sem mensagens nem agendamentos duplicados.
9. **Webhook rápido:** valida assinatura, grava, dispara evento Inngest, responde 200. O resto no job.
10. **Auditoria:** `ai_runs` (entrada, saída, tools, args, resultados, modelo, tokens, latência) e
    `integration_errors` (visível no painel). Estados de conversa: `ai_active`, `human_control`,
    `opted_out`, `closed`, com toda transição registrada.
11. Dados de lead (telefone, endereço, texto de SMS) **não vão para logs de terceiros** (Sentry, console em produção).

## Convenções

- Timestamps em UTC (`timestamptz`); fuso por tenant e por lead.
- Env: declarar toda variável em `lib/env.ts` (`serverEnv()` / `publicEnv()`); nunca ler
  `process.env` direto no código de domínio.
- Supabase: `lib/db/browser.ts` (client components), `lib/db/server.ts` (usuário logado, RLS),
  `lib/db/admin.ts` (server-only, ignora RLS).
- Inngest: client em `inngest/client.ts`; eventos tipados com `eventType()` + zod; toda função
  registrada em `inngest/functions/index.ts`.
- Testes: Vitest em `tests/unit`, `tests/db` (banco local) e `tests/e2e`. Toda tabela nova com dado de
  cliente entra em `TENANT_TABLES` de `tests/db/helpers.ts` e ganha RLS na mesma migration.
- Banco: chaves compostas `(tenant_id, id)` nas relações; `tenant_id` imutável (trigger); enums como
  `text` + `check`; telefones no domínio `e164`; helpers de RLS no schema `private`.

## Comandos

```
npm run dev:all     # Next (3000) + Inngest dev server (8288)
npm run db:start    # Supabase local (Docker precisa estar aberto); db:status mostra URLs/chaves
npm run db:reset    # recria o banco local aplicando migrations + seed
npm run db:types    # regenera lib/db/types.ts
npm run check       # typecheck + lint + testes unitários (sem Docker)
npm run test:db     # testes de RLS e constraints no Supabase local (tests/db)
npm run test:ai     # conversas com a IA real (custa centavos; precisa de ANTHROPIC_API_KEY)
```
