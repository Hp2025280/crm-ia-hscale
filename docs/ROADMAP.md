# Roadmap — H SCALE

Legenda: `[x]` feito · `[ ]` pendente · `[~]` parcial

## Escopo do MVP enxuto (decidido em 2026-12-02)

Lançar com **uma empresa piloto**. Cortes em relação ao requisito original (voltam depois, sem
refazer arquitetura):

- **Sem Google Calendar no MVP.** A IA coleta dia e período preferidos e cria uma _solicitação de
  agendamento_; um humano confirma data e hora no painel; a confirmação por SMS e o lembrete saem
  depois disso. Remarcar e cancelar também viram solicitações para o humano.
- **Configuração do tenant por seed/arquivo**, não pelo painel (serviços, ZIPs, horários, FAQ, tom, cadência).
- **Painel mínimo:** inbox, assumir/devolver conversa, leads com estágio e próxima ação, confirmar
  agendamentos, falhas.
- **Follow-up com cadência fixa** (com todas as condições de parada).
- **Onboarding manual** do tenant (número e Messaging Service da Twilio configurados à mão).
  `tenant_id` + RLS continuam em todas as tabelas.

Não foi cortado: STOP/HELP, opt-out em linguagem natural, consentimento, janela de horário TCPA,
emergência com texto fixo, handoff, idempotência, auditoria, isolamento entre tenants.

## Critérios de aceite do MVP

1. Lead entra pela landing page, recebe SMS permitido e aparece no CRM.
2. A IA verifica serviço, ZIP e urgência antes de propor agendamento.
3. **(ajustado)** A IA registra a preferência de horário; o humano confirma no painel; o lead recebe
   confirmação e lembrete. Nenhuma confirmação sai antes do humano confirmar.
4. Lead que para de responder entra no follow-up sem receber mensagens excessivas.
5. Cliente pede humano: a IA transfere com resumo e para de responder.
6. Cliente envia STOP e não recebe mais mensagens automáticas.
7. Falha de SMS aparece no painel e não gera confirmação falsa.
8. O gestor vê origem, estágio e próxima ação de cada lead.

## Fase 0 — Fundação ✅ (peso ~10%)

- [x] Projeto Next.js 16 (App Router, TS estrito, Tailwind 4, ESLint, Prettier)
- [x] shadcn/ui inicializado
- [x] Estrutura de pastas (`app/`, `lib/*`, `inngest/`, `supabase/`, `tests/`)
- [x] Validação de env com zod (`lib/env.ts`) + `.env.example`
- [x] Clients Supabase (browser, server, admin) + script de tipos
- [x] Supabase local rodando (`npm run db:start`) e conectado ao app via `.env.local`
- [x] Inngest: client, rota `/api/inngest`, função `hello`, dev server
- [x] Sentry configurado (desligado sem DSN, sem coleta de dados pessoais)
- [x] Vitest + testes do `env.ts`
- [x] `CLAUDE.md`, `docs/ROADMAP.md`, `docs/STATUS.md`, `docs/SETUP.md`
- [ ] Projetos Supabase na nuvem (dev e prod) — depende do Vitor
- [ ] Repositório Git remoto (GitHub privado) — depende do Vitor

## Fase 1 — Banco multi-tenant (peso ~15%)

- [ ] Proposta final do modelo de dados (aprovação do Vitor)
- [ ] Migrations: tenants, tenant_settings, memberships, phone_numbers, lead_sources, leads, consents,
      opt_outs, conversations, messages, appointment_requests, pipeline_events, handoffs,
      scheduled_jobs, ai_runs, integration_errors, unrouted_messages
- [ ] RLS em todas as tabelas de dados de cliente
- [ ] Constraints: lead único `(tenant_id, phone)`, `MessageSid` único, dedup de envios
- [ ] Seed com o tenant piloto (config: serviços, ZIPs, horários, FAQ, tom, cadência)
- [ ] Testes provando que um tenant não lê nem escreve dados de outro
- [ ] Tipos gerados

## Fase 2 — Entrada e saída de SMS (peso ~22%)

- [ ] Webhook Twilio inbound com validação de assinatura
- [ ] Roteamento de tenant por número `To`; fila de não roteados
- [ ] Idempotência por `MessageSid`
- [ ] Porta única de envio `lib/sms/send.ts` (opt-out, humano, IA off, horário, frequência, dedup)
- [ ] STOP/HELP + descadastro em linguagem natural (EN/PT)
- [ ] Status callbacks de entrega; falhas em `integration_errors`
- [ ] Formulário de landing page com consentimento completo (`/api/leads/[source]`)
- [ ] Simulador local de SMS

## Fase 3 — Agente (peso ~25%)

- [ ] Prompt por tenant (config no prompt, com prompt caching)
- [ ] Loop de tool use com `@anthropic-ai/sdk`
- [ ] Tools: get_lead_context, update_lead_fields, check_service_area, request_appointment,
      request_appointment_change, handoff_to_human, schedule_callback, mark_opt_out
- [ ] Qualificação sem repetir perguntas; checagem de serviço e ZIP antes de propor agendamento
- [ ] Detecção de emergência determinística + Haiku; texto fixo; alerta humano
- [ ] Handoff com resumo; IA para até reativação
- [ ] Auditoria em `ai_runs`
- [ ] Debounce e concorrência por conversa (Inngest)
- [ ] Suíte de conversas de teste (manipulação, fora de escopo, português)

## Fase 4 — Painel mínimo (peso ~13%)

- [ ] Login (Supabase Auth) + `proxy.ts`
- [ ] Inbox em tempo real; assumir/devolver conversa; responder manualmente
- [ ] Lista de leads com origem, estágio, próxima ação e histórico
- [ ] Fila de solicitações de agendamento: confirmar data/hora (dispara SMS de confirmação + lembrete)
- [ ] Falhas de integração, mensagens não entregues e não roteadas
- [ ] Ligar/desligar a IA do tenant

## Fase 5 — Follow-ups e lembretes (peso ~7%)

- [ ] Cadência fixa (ex.: 1 dia, 3 dias, encerra) definida na config do tenant
- [ ] Condições de parada revalidadas antes de cada envio (respondeu, recusou, STOP, humano, agendado)
- [ ] Lembrete de visita confirmada
- [ ] Espelho em `scheduled_jobs` visível no painel

## Fase 6 — Piloto (peso ~8%)

- [ ] 8 critérios de aceite de ponta a ponta
- [ ] Checklist de produção (env, backups, Sentry, alertas, limites de custo da API)
- [ ] Deploy na Vercel
- [ ] Onboarding da empresa piloto

## Depois do MVP (não construir agora, não bloquear na arquitetura)

- Agendamento automático no Google Calendar (OAuth por tenant, freebusy, reserva sem duplicidade)
- Configurações do tenant editáveis no painel; cadências configuráveis
- Onboarding automatizado (subcontas/números Twilio, convites)
- P1 do requisito: recuperação de orçamentos, chamadas perdidas, priorização, relatórios
