# Front "Plenum" × backend H SCALE — análise

_2026-12-07. Fonte: `plenum-main.zip` (Downloads do Vitor). Nada foi copiado para o repositório ainda._

## O que é o Plenum

- Um único HTML gerado a partir de `app/src/*.js` (JavaScript puro, sem framework) com funções serverless
  próprias em `api/*.js` (Vercel + Postgres Neon).
- **O CRM inteiro vive num único JSON** (`workspaces.data`): leads, visitas, relatórios, tarefas, equipe.
  O navegador carrega tudo, altera em memória e regrava o documento inteiro (controle por `rev`,
  sincronização a cada 10s).
- A lógica de negócio (estágios, cadência, automações, permissões, envio de SMS) roda **no navegador**.
- Single-tenant: High Flow fixa no código.

## Telas do Plenum e o que o nosso backend já tem

| Tela                                  | O que faz no Plenum                                                                                                                         | Já temos no backend                                                                                     | Falta de estrutura                                                                                                                                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Login / Equipe**                    | E-mail+senha; papéis owner/manager/sales/tech/office; horário por pessoa; quem recebe alertas                                               | Supabase Auth, `memberships` (owner/manager/agent), `alert_phone`, `receives_alerts`, `platform_admins` | Papéis sales/tech/office; horário de trabalho por pessoa; habilidades do técnico                                                                                                                                                                    |
| **Meu Dia**                           | Tarefas do dia, ligações a fazer, visitas de hoje, notificações                                                                             | `call_tasks` (botão "Ligar" + resultado), `staff_alerts`, `appointment_requests`                        | Tarefas genéricas (não-ligação); endpoints "iniciar/encerrar ligação" (Fase 4)                                                                                                                                                                      |
| **Leads (CRM)**                       | Lista/funil, ficha com histórico, tentativas, conversa SMS, duplicados, CSV                                                                 | `leads`, `conversations`, `messages`, `pipeline_events`, `handoffs`, `consents`, `opt_outs`             | Valor do negócio ($); temperatura (hot/warm/cold); notas; dono do lead (temos `assigned_user_id`); catálogo de serviços igual ao deles; origens (Google Ads, GBP, Meta…) como `lead_sources`; mesclar duplicados; import/export CSV (Housecall Pro) |
| **Conversa SMS**                      | Thread por lead; envio direto do navegador                                                                                                  | Inbox completa: entrada/saída, status de entrega, IA, handoff, opt-out                                  | Só falta a tela; o envio **tem** de passar pela nossa porta única (`lib/sms/send.ts`)                                                                                                                                                               |
| **Agenda**                            | Visitas com técnico, duração, tipo, status (agendada/confirmada/concluída/no-show/cancelada), equipe, deslocamento, SMS "técnico a caminho" | `appointment_requests` (pedido da IA → humano confirma com data/hora; `technician_name` texto)          | Técnico como usuário; tipos de serviço com duração; status concluída/no-show já existem; equipe/deslocamento; lembrete e SMS "a caminho" (Fase 5)                                                                                                   |
| **Relatórios de Visita**              | Achados, equipamentos, fotos, áudio → relatório estruturado                                                                                 | —                                                                                                       | Tabelas de relatório e equipamento; Storage de fotos; transcrição de áudio (IA)                                                                                                                                                                     |
| **Recuperação de Vendas / Orçamento** | Orçamento com 4 opções e preços, simulação de financiamento, follow-up de orçamento parado                                                  | —                                                                                                       | Tabelas de orçamento/opções; planos de financiamento; cadência pós-orçamento. **Fora do MVP**                                                                                                                                                       |
| **Dashboard**                         | Tempo de resposta, taxa de contato, agendamento, fechamento, receita                                                                        | Dados de tempo/estágio (`pipeline_events`, `first_human_attempt_at`, `call_tasks`)                      | Valor/receita dos negócios ganhos; consultas de métricas                                                                                                                                                                                            |
| **Automações**                        | Liga/desliga alertas e edita cadência                                                                                                       | Cadência fixa do playbook em `tenant_settings` (execução na Fase 5)                                     | Edição pela tela foi **cortada do MVP** (config por seed)                                                                                                                                                                                           |
| **Playbook de Vendas**                | Scripts de ligação e de SMS (texto estático)                                                                                                | —                                                                                                       | Nada de banco: é conteúdo estático                                                                                                                                                                                                                  |
| **Configurações**                     | Empresa, horários, modelos de SMS, origens, tipos de serviço                                                                                | `tenant_settings` (horário, serviços, ZIPs, FAQ, tom, modelos, consentimento)                           | Edição pela tela (MVP: seed)                                                                                                                                                                                                                        |
| **Links públicos**                    | Página de autoagendamento com horários livres e página "me ligue"                                                                           | Formulário com consentimento `/api/leads/[key]`                                                         | Autoagendamento contradiz "só humano confirma"; link de callback foi descartado                                                                                                                                                                     |
| **Ligação perdida**                   | Ligação perdida → SMS automático + tarefa de retorno                                                                                        | —                                                                                                       | Webhook de voz da Twilio (não está no escopo)                                                                                                                                                                                                       |

## Conflitos com as regras do projeto

1. **Envio de SMS sem as travas.** O Plenum envia SMS pelo navegador (`/api/sms`) sem checar opt-out,
   horário 8h–21h, controle humano, limite ou duplicidade. Os modelos de SMS dele não têm "Reply STOP"
   e citam "free in-home estimate" e "financing options".
2. **Sem isolamento entre empresas.** Um JSON por empresa, sem RLS. Permissões aplicadas só no
   navegador: quem está logado recebe o documento inteiro.
3. **Senhas padrão no código.** `HighFlow2026`, `Julia2026` e e-mails reais em `lib/ws.js` e
   `app/src/core.js`. Se esse app estiver publicado, **troque essas senhas já**.
4. **Autoagendamento.** Lead escolhe horário e recebe "your visit is booked", o que contraria a regra
   "só humano confirma" do MVP.
5. **Estágios diferentes.** Plenum: new, contacting, qualified, booked, visited, estimate, recovery,
   won, lost. Nosso: new, contacting, qualified, appointment_requested, appointment_confirmed, won,
   lost, dormant.
6. **Cadência diferente.** Plenum: ligação d0, d1, SMS d3, e-mail d7, ligações d14 e d30. Nosso
   (playbook High Flow p. 11): SMS imediato, ligações em 1 e 20 min, SMS 2–3h, ligação d1, SMS d3,
   ligação d5, SMS d7 → dormente.
7. **Arquitetura.** Stack diferente da combinada (Next.js + Supabase + Inngest). Juntar os dois sem
   reescrever exigiria manter dois bancos e duas lógicas de negócio.

## Recomendação

Usar o Plenum como **especificação visual e de funcionalidades** e reconstruir as telas dentro do
nosso app Next.js (shadcn + Tailwind), lendo e gravando nas nossas tabelas, com a mesma aparência
dele (cores, layout, textos EN/PT). Não aproveitar o banco JSON nem a lógica do navegador.

Ordem sugerida (substitui a Fase 4 "painel mínimo"):

1. **4a — essencial do MVP:** login e equipe; Meu Dia (fila de ligações da Júlia, alertas); Leads
   (lista, funil e ficha com histórico); conversa SMS com assumir/devolver para a IA; confirmação de
   visitas pedidas pela IA (Agenda simples).
2. **4b — depois do piloto rodar:** Dashboard; valor do negócio e ganho/perdido; import CSV do
   Housecall Pro; Playbook (estático).
3. **Fora do MVP até você pedir:** relatórios de visita (fotos/áudio), orçamento com opções e
   financiamento, recuperação de vendas, despacho de técnicos, autoagendamento público, ligação
   perdida (Twilio Voice), edição de automações e configurações pela tela.
