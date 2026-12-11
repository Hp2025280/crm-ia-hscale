# Roadmap — H SCALE

Legenda: `[x]` feito · `[ ]` pendente · `[~]` parcial

## Escopo do MVP enxuto (decidido em 2026-12-02)

Lançar com **uma empresa piloto**. Cortes em relação ao requisito original (voltam depois, sem
refazer arquitetura):

- **Agendamento:** a IA coleta dia e período preferidos e cria uma _solicitação de agendamento_; um
  humano confirma data e hora no painel; a confirmação por SMS e o lembrete saem depois disso.
  Remarcar e cancelar também viram solicitações para o humano. **Conectar uma agenda** (para
  oferecer horários reais) foi pedido pelo Vitor em 2026-12-03 — falta decidir qual (Housecall Pro,
  que a High Flow já usa, ou Google Calendar) e em que fase.
- **Configuração do tenant por seed/arquivo**, não pelo painel (serviços, ZIPs, horários, FAQ, tom, cadência).
- **Painel mínimo:** inbox, assumir/devolver conversa, leads com estágio e próxima ação, confirmar
  agendamentos, falhas.
- **Follow-up com cadência fixa do playbook** (SMS automáticos + tarefas de ligação para a atendente),
  com todas as condições de parada.
- **Horário comercial:** no expediente a atendente qualifica (a IA não conversa); fora do expediente a
  IA qualifica por SMS e passa para a atendente. A IA nunca menciona valores.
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

## Fase 1 — Banco multi-tenant ✅ (peso ~15%)

- [x] Proposta do modelo de dados aprovada (2026-12-03)
- [x] Migrations: tenants, tenant_settings, platform_admins, memberships, phone_numbers, lead_sources,
      leads, consents, opt_outs, conversations, messages, handoffs, call_tasks, staff_alerts,
      appointment_requests, scheduled_jobs, pipeline_events, ai_runs, integration_errors,
      unrouted_messages
- [x] RLS em todas as tabelas; anônimo sem acesso; platform_admin vê todos os tenants
- [x] Constraints: lead único `(tenant_id, phone)`, `MessageSid` único, dedup de envios, uma
      solicitação de agendamento aberta por lead, uma tarefa de ligação aberta por tipo, chaves
      compostas impedem referência entre tenants, `tenant_id` imutável, auditoria append-only
- [x] Só humano logado confirma agendamento (trigger no banco)
- [x] Transições de estado da conversa registradas automaticamente em `pipeline_events`
- [x] Seed da High Flow (textos e cadência do playbook; dias, ZIPs e texto de emergência pendentes)
- [x] 22 testes de banco (`npm run test:db`): isolamento entre tenants e regras de negócio
- [x] Tipos gerados (`lib/db/types.ts`)

## Fase 2 — Entrada e saída de SMS ✅ (peso ~22%)

- [x] Webhook Twilio inbound com validação de assinatura (`/api/webhooks/twilio/sms`)
- [x] Roteamento de tenant por número `To`; fila de não roteados (`unrouted_messages` + `integration_errors`)
- [x] Idempotência por `MessageSid`
- [x] Porta única de envio `lib/sms/send.ts` (opt-out, humano, IA off, horário 8h–21h do lead, máx. 3
      automáticos/24h, dedup). Mensagem bloqueada fica gravada com o motivo.
- [x] STOP/START/HELP (Advanced Opt-Out da Twilio responde) + descadastro em linguagem natural (EN/PT)
- [x] Status callbacks de entrega (`/api/webhooks/twilio/status`); falhas em `integration_errors` + alerta
- [x] Formulário de landing page com consentimento completo (`/api/leads/[key]`, texto legal do servidor)
- [x] Lead novo → alerta da equipe, tarefa "primeira ligação", SMS de boas-vindas (Inngest)
- [x] Simulador local de SMS (`/dev/sms`, só com `SMS_PROVIDER=simulator`)

## Fase 3 — Agente ✅ (peso ~25%)

- [x] Prompt por tenant (parte fixa em cache; contexto do lead fora do cache) — `lib/ai/prompt.ts`
- [x] Loop de tool use com `@anthropic-ai/sdk` 1.17.0 (sem framework) — `lib/ai/agent.ts`
- [x] Tools: get_lead_context, update_lead_fields, check_service_area, request_appointment,
      request_appointment_change, handoff_to_human, schedule_callback, mark_opt_out — `lib/ai/tools.ts`
- [x] Qualificação sem repetir perguntas; ZIP verificado antes de registrar pedido de visita
- [x] Emergência: palavras-chave determinísticas + Haiku; texto fixo; alerta SMS imediato; humano assume
- [x] Trava final: resposta com preço, confirmação de horário ou nome de pessoa não sai; vai para a Júlia
- [x] Handoff com resumo + tarefa de retorno no próximo expediente; IA para até reativação
- [x] Auditoria em `ai_runs` (conversa e classificação)
- [x] Debounce de 20s e uma execução por conversa (Inngest `ai-reply`)
- [x] Suíte de conversas reais (`npm run test:ai`) — roda quando houver `ANTHROPIC_API_KEY`

## Fase 4a — Painel essencial ✅ (peso ~10%)

Telas reconstruídas a partir do front "Plenum" (visual e funcionalidades), lendo e gravando nas
nossas tabelas — análise em `docs/plenum-analise.md`.

- [x] Login (Supabase Auth, e-mail e senha) + `proxy.ts` (renova sessão); cadastro público desligado
- [x] Equipe: dono convida por e-mail (link → definir senha), papel, telefone de alerta, recebe alertas
- [x] Visual do Plenum (cores, fontes Bricolage + Inter, barra lateral), marca H SCALE, EN/PT
- [x] Meu Dia: fila de ligações ("Ligar" abre o telefone e registra o início → resultado), alertas,
      conversas esperando a equipe, pedidos de visita
- [x] Leads: funil por estágio, busca, ficha editável com notas, respostas da qualificação, histórico,
      consentimento e aviso de descadastro
- [x] Conversa SMS em tempo real; responder manualmente (pela porta única de envio); assumir/devolver
      para a IA; resumo do handoff e "marcar como resolvida"
- [x] Agenda: confirmar data/hora/técnico (só usuário logado; SMS de confirmação na hora), concluída,
      não compareceu, cancelar
- [x] Ligar/desligar a IA do tenant (dono e gerente)

## Fase 4c — Google Ads e atribuição (peso ~6%)

Aprovada em 2026-12-07. Anúncios levam a landing pages próprias; o CRM guarda a origem do clique e
devolve ao Google as conversões reais (Data Manager API — a API de upload do Google Ads não aceita
integrações novas desde jun/2026). **Código concluído em 2026-12-07**; falta a configuração na conta
Google da High Flow e o DNS (SETUP §6b).

- [x] Origem do lead: `gclid`/`gbraid`/`wbraid`, UTMs, página de entrada (`lead_attributions`)
- [x] Landing pages por serviço em `go.<domínio>` (tenant pelo host), formulário com consentimento,
      página de obrigado com a conversão "Lead" e clique em "ligar" medido
- [x] Novos serviços: heat pump/Mass Save, mini-split, aquecimento híbrido, qualidade do ar
- [x] IA confirma "free estimate" e financiamento só com texto fixo aprovado
- [x] Valor do negócio e data do ganho na ficha
- [x] Conversões Qualificado / Visita confirmada / Ganho (com valor) enviadas ao Google sem duplicar
- [x] Origem na ficha, filtro por campanha e relatório por campanha

## Reconstrução visual Plenum (V1–V4)

Aprovada em 2026-12-07: todas as telas com o visual exato do Plenum, mantendo IA, SMS, travas e banco.
Decisões: etapas do Plenum + "Visita Pedida" e "Dormente" ("Visita Agendada" = `appointment_confirmed`);
5 papéis (dono, gestor, vendedor, técnico, atendimento); autoagendamento vira pedido; relatório de
visita com texto + fotos (áudio depois). Envio de SMS pelo navegador do Plenum **não** foi copiado.

- [x] **V1 (2026-12-07):** base visual, login, Meu Dia (com tarefas), Leads (kanban + ficha lateral),
      Mensagens, Agenda (semana, técnico como usuário), Equipe (5 papéis)
- [x] **V2 (2026-12-07):** Dashboard (KPIs, gráficos, funil, por funcionário/origem), Configurações
      (empresa, fuso, horário, serviços, ZIPs, modelos de SMS), Automações (liga/desliga + prazos;
      novo lead e 1ª cadência já respeitam), Playbook (conteúdo estático EN/PT), Campanhas no visual novo
- [x] **V3 (2026-12-07):** Relatórios de Visita (texto + fotos + ditado, IA estrutura), Recuperação de
      Vendas (prioridade, cadência, reativação), orçamento de 4 opções e simulador de financiamento
- [x] **V4 (2026-12-07):** páginas públicas "Agendar" (`/book`) e "Me ligue" (`/callback`) nos
      domínios das landing pages (criam pedido; humano confirma) + links em Configurações
- [x] **Alinhamento ao playbook v1.0 (2026-12-07):** financiamento só com planos aprovados,
      orçamento Essential/Comfort/Advanced/Elite, cadência 0/1/3/5/7/14, reativação em 60 dias,
      motivos de perda do playbook, conteúdo do playbook da High Flow

## Fase 4b — Painel complementar (peso ~3%)

- [ ] Falhas de integração, mensagens não entregues e não roteadas (tela)
- [x] Dashboard (tempo de resposta, contato, agendamento) — feito no V2 do Plenum
- [x] Valor do negócio e ganho/perdido com receita (feito na 4c)
- [ ] Import CSV do Housecall Pro
- [x] Playbook (conteúdo estático) — High Flow v1.0
- [ ] "Esqueci minha senha"

## Fase 5 — Follow-ups e lembretes (peso ~7%)

- [x] Proteção contra spam nos formulários (robô / ZIP fora da área → sem SMS automático) — 2026-12-11

- [ ] Cadência do playbook: SMS imediato, ligação ≤1 min, 2ª ligação 15–30 min, SMS 2–3h, ligação
      dia 1, SMS dia 3, ligação dia 5, SMS dia 7 (lead vira `dormant`); dias contados da chegada;
      ligações movidas para o próximo horário comercial
- [ ] Condições de parada revalidadas antes de cada envio (respondeu, recusou, STOP, humano, agendado)
- [ ] Lembrete de visita confirmada
- [ ] Espelho em `scheduled_jobs` visível no painel

## Fase 6 — Piloto (peso ~8%)

- [ ] 8 critérios de aceite de ponta a ponta
- [ ] Checklist de produção (env, backups, Sentry, alertas, limites de custo da API)
- [ ] Deploy na Vercel
- [ ] Onboarding da empresa piloto

## Depois do MVP (não construir agora, não bloquear na arquitetura)

- Reserva automática na agenda conectada (sem duplicidade) — depende da decisão sobre qual agenda
- Discador dentro do painel (Twilio Voice) com duração exata das ligações
- Configurações do tenant editáveis no painel; cadências configuráveis
- Onboarding automatizado (subcontas/números Twilio, convites)
- P1 do requisito: recuperação de orçamentos, chamadas perdidas, priorização, relatórios
