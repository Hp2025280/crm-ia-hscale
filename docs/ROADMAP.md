# Roadmap — H SCALE

Legenda: `[x]` feito · `[ ]` pendente · `[~]` parcial

## Fase 0 — Fundação

- [x] Projeto Next.js 16 (App Router, TS estrito, Tailwind 4, ESLint, Prettier)
- [x] shadcn/ui inicializado
- [x] Estrutura de pastas (`app/`, `lib/*`, `inngest/`, `supabase/`, `tests/`)
- [x] Validação de env com zod (`lib/env.ts`) + `.env.example`
- [x] Clients Supabase (browser, server, admin) + script de tipos
- [x] Supabase CLI (`supabase init`) + scripts `db:*`
- [x] Supabase local rodando (`npm run db:start`) e conectado ao app via `.env.local`
- [x] Inngest: client, rota `/api/inngest`, função `hello`, dev server
- [x] Sentry configurado (desligado sem DSN, sem coleta de dados pessoais)
- [x] Vitest + testes do `env.ts`
- [x] `CLAUDE.md`, `docs/ROADMAP.md`, `docs/STATUS.md`, `docs/SETUP.md`
- [ ] Projetos Supabase na nuvem (dev e prod) — depende do Vitor
- [ ] Repositório Git remoto (GitHub privado) — depende do Vitor

## Fase 1 — Banco multi-tenant

- [ ] Proposta final do modelo de dados (aprovação do Vitor)
- [ ] Migrations: tenants, tenant_settings, memberships, phone_numbers, lead_sources, leads, consents,
      opt_outs, conversations, messages, appointments, calendar_connections, pipeline_events, handoffs,
      follow_up_rules, scheduled_jobs, ai_runs, integration_errors, unrouted_messages
- [ ] RLS em todas as tabelas de dados de cliente
- [ ] Constraints: lead único `(tenant_id, phone)`, `MessageSid` único, anti-sobreposição de agendamento
- [ ] Seed com tenant de teste
- [ ] Testes provando que um tenant não lê nem escreve dados de outro
- [ ] Tipos gerados

## Fase 2 — Entrada e saída de SMS

- [ ] Webhook Twilio inbound com validação de assinatura
- [ ] Roteamento de tenant por número `To`; fila de não roteados
- [ ] Idempotência por `MessageSid`
- [ ] Porta única de envio `lib/sms/send.ts` (opt-out, humano, IA off, horário, frequência, dedup)
- [ ] STOP/HELP + descadastro em linguagem natural (EN/PT)
- [ ] Status callbacks de entrega; falhas em `integration_errors`
- [ ] Formulário de landing page com consentimento completo (`/api/leads/[source]`)
- [ ] Simulador local de SMS

## Fase 3 — Agente

- [ ] Prompt por tenant (config no prompt, com prompt caching)
- [ ] Loop de tool use com `@anthropic-ai/sdk`
- [ ] Tools: get_lead_context, update_lead_fields, check_service_area, get_availability, book_appointment,
      reschedule_appointment, cancel_appointment, handoff_to_human, schedule_callback, mark_opt_out
- [ ] Qualificação sem repetir perguntas; checagem de serviço e ZIP antes de agendar
- [ ] Detecção de emergência determinística + Haiku; texto fixo; alerta humano
- [ ] Handoff com resumo; IA para até reativação
- [ ] Auditoria em `ai_runs`
- [ ] Debounce e concorrência por conversa (Inngest)
- [ ] Suíte de conversas de teste (manipulação, fora de escopo, português)

## Fase 4 — Agenda

- [ ] OAuth Google por tenant (tokens criptografados)
- [ ] Disponibilidade via freebusy
- [ ] Reserva sem duplicidade (constraint + revalidação)
- [ ] Remarcação e cancelamento
- [ ] Confirmação e lembretes (Inngest)
- [ ] Fallback para confirmação humana quando a agenda falhar

## Fase 5 — Painel

- [ ] Login (Supabase Auth) + `proxy.ts`
- [ ] Inbox em tempo real; assumir/devolver conversa
- [ ] Leads e pipeline com histórico de mudanças
- [ ] Configurações do tenant (IA on/off, horários, serviços, ZIPs, FAQ, tom, cadências)
- [ ] Falhas de integração, mensagens não entregues e não roteadas

## Fase 6 — Follow-ups

- [ ] Regras configuráveis e cadências com limites
- [ ] Todas as condições de parada revalidadas antes do envio
- [ ] Espelho em `scheduled_jobs` visível no painel

## Fase 7 — Piloto

- [ ] 8 critérios de aceite de ponta a ponta
- [ ] Checklist de produção (env, backups, Sentry, alertas, limites de custo da API)
- [ ] Deploy na Vercel
- [ ] Roteiro de onboarding de uma empresa real

## P1 (não construir agora, não bloquear na arquitetura)

Recuperação de orçamentos, recuperação de chamadas perdidas, priorização de oportunidades, relatórios.
