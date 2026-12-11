# Status — H SCALE

_Última atualização: 2026-12-10_

## Onde paramos

**SMS ligado em produção** (2026-12-10).

- Twilio: número +1 774-352-5520 (Dennis, MA), Messaging Service `MG0b7ec35a01f9a996ab0c637cabbd8fc6`,
  campanha A2P 10DLC Low Volume Mixed **Verified**. Webhook de entrada do Messaging Service →
  `https://crm-hp.vercel.app/api/webhooks/twilio/sms`; status de entrega vai por mensagem.
  Permissões geográficas: EUA/Canadá (+1) ligados (vinham desligados, erro 21408).
- Produção: número em `phone_numbers`; Vercel com `SMS_PROVIDER=twilio` + chaves Twilio (redeploy
  feito; a Vercel pede código por e-mail para criar deploy). Teste ponta a ponta OK: SMS de um
  celular → lead + alerta → IA respondeu fora do horário → `delivered`.
- Equipe: Richard (owner, `alert_phone` +1 774-470-8229) e Júlia (office, celular brasileiro +55,
  convite pendente de aceite), ambos com alertas ligados. Decisão do Vitor (2026-12-11): SMS de
  alerta só no horário comercial (lead novo, lead respondeu); emergência continua 24h; o resto só no painel.
- ZIPs: 48 em `service_zips`; ilhas fora (e removidas do site).
- Pendentes: horário real da High Flow (seg–sex 07–17, sáb 07–16, domingo a confirmar com o
  Richard; hoje está o provisório seg–sex 08–15), chave do Google Ads na Vercel
  (`upload-ad-conversions` sai sem enviar quando ela falta; 1 conversão parada na fila).

- **Proteção contra spam nos formulários** (2026-12-11, código pronto, falta deploy): `lib/leads/spam.ts`
  marca o lead novo com `qualification.spam_signals` quando o formulário veio de navegador
  automatizado (Lightpanda, headless, curl, bots…) ou com ZIP fora de `service_zips`. Lead marcado:
  alerta só no painel ("Check this lead"), sem SMS de alerta, sem SMS de boas-vindas
  (`scheduled_jobs` skipped `suspected_spam`); sem tarefa de ligação se for robô (ZIP fora da área
  mantém a tarefa). A ficha mostra os selos e, agora, a mensagem do formulário. Caso real que motivou:
  "Stephanie Gutierrez" (Lightpanda, ZIP 10001, propaganda de imposto).

**Antes:** produção no ar + site da High Flow ligado ao CRM (2026-12-08).

- Produção: Vercel `crm-hp.vercel.app`, Supabase `h-scale-prod`, Inngest sincronizado.
  `SMS_PROVIDER=off` até o A2P: os SMS ficam registrados como bloqueados (`no_sender_number`).
- Site highflowhvac.com → CRM **sem mudar nada visual** (pedido do Vitor; a primeira tentativa,
  com checkbox e script nos formulários, foi desfeita). Plugin WordPress
  `integrations/wordpress/plenum-crm` (Fluent Forms #3 Contact e #4 popup): depois que o
  formulário salva a entrada, o servidor do site manda o lead para `/api/integrations/site-lead`
  com `Authorization: Bearer <chave>`. A chave é criada pelo próprio plugin e nunca sai do site;
  o CRM guarda só o hash (`lead_sources.server_key_hash`, Settings → Plenum CRM mostra o hash).
  Um script inline invisível guarda gclid/UTMs num cookie por 90 dias. Falhas: novas tentativas
  por WP-Cron (5 min, 20 min, 1 h, 4 h).
- **Checkbox de consentimento obrigatório** (pedido do Vitor, 2026-12-08): campo "Terms &
  Conditions" `sms_consent` nos formulários #3 e #4, com o texto `draft-2026-12-04`; sem marcar,
  o formulário não envia. Plugin 1.1.0 manda `consent` + versão; o CRM grava a prova com IP e
  navegador do visitante. Testado: sem marcar → "This field is required"; marcado → consentimento
  gravado e SMS de boas-vindas liberado (só falta o número da Twilio).
- **Lead sem consentimento** (ex.: entrada antiga ou outro formulário): o lead entra "só ligação". `sendSms` bloqueia SMS
  automáticos (`no_consent`) para lead sem consentimento que nunca mandou mensagem; o alerta e a
  tarefa de primeira ligação saem normalmente. Se o lead mandar SMS, a conversa segue com a IA.
  Isso vale também para a cadência pós-orçamento desses leads.
- Instalado e testado em produção (2026-12-08): plugin ativo no site, hash registrado no CRM.
  Teste pelo formulário Contact com gclid de teste entrando pela home: lead, atribuição (via
  cookie), tarefa de ligação e SMS bloqueado `no_consent` OK; o CRM recebe ~2 s depois da
  resposta ao visitante (não atrasa o formulário). Log de envios: WP → Settings → Plenum CRM.
- Leads de teste em produção (555-0142/0143/0144) apagados em 2026-12-08 (inclusive os 2
  consentimentos de teste, com o trigger append-only desligado só dentro da transação). As
  entradas de teste no Fluent Forms (WordPress) continuam lá.
- A chave pública antiga do "Website form" (`public_key_hash`) fica ligada por decisão do Vitor
  (não atrapalha: o site usa só a chave de servidor). Dá para desligar depois com
  `update lead_sources set public_key_hash = null where slug = 'website-form'`.
- Alertas de lead novo hoje só aparecem no painel: nenhum membro tem `alert_phone` +
  `receives_alerts`, não há número Twilio ativo e `SMS_PROVIDER=off`. SMS/ligação para o
  Richard depende do A2P.
- Atenção: o Elementor Pro do site está com a licença inválida. Depois de mexer no site, limpe o
  cache (LiteSpeed → Toolbox → Purge All).
- Texto de consentimento `draft-2026-12-04` revisado pelo jurídico e aprovado pelo Vitor (2026-12-08); mantido como está (o id da versão continua com "draft" no nome).

## Painel alinhado ao playbook (2026-12-07)

**Painel alinhado ao playbook da High Flow v1.0** (2026-12-07, não commitado; V1–V4 já no commit
`d5d6085`).

- **Financiamento sem planos padrão:** a lista começa vazia; sem plano aprovado pelo Richard o
  simulador some do lead, do orçamento e da Recuperação. Planos podem ser todos removidos.
- **Orçamento:** opções Essential · Comfort · Advanced · Elite (mesmos nomes em EN e PT).
- **Cadência pós-orçamento** do playbook: hoje SMS, dias 1, 3, 5, 7 e 14 ligação (editável).
- **Reativação** a partir de 60 dias: leads dormentes ou perdidos por "momento/timing", sem opt-out.
- **Motivos de perda** do playbook: preço, concorrente, momento, escopo, desistiu, não é o perfil,
  outro. "Sem resposta" agora é o estágio Dormente (dica no modal de perda). Migration
  `20261208000005_playbook_loss_reasons.sql` converte os antigos (sem financiamento → preço;
  sem decisão/sem resposta → outro).
- **Playbook** (`/playbook`): conteúdo do Sales & Operations Playbook v1.0 (regras da High Flow,
  scripts, recuperação, checklists, fechamento, objeções, treinamento) com a página de origem.
- Testes: 130 unitários + 70 de banco passando; playbook, cadência e financiamento vistos no navegador.
- Limitações: conteúdo do playbook fixo no código (piloto, não por empresa); "esfriar após 3–4
  tentativas" não é automático.

Próximo: commit do alinhamento, depois Fase 5 (cadência automática + lembrete da visita) ou 4b.

## V4 do Plenum (2026-12-07)

**V4 da reconstrução visual Plenum concluída — reconstrução V1–V4 completa** (commit `d5d6085`).

- **Páginas públicas** no domínio das landing pages (o servidor descobre a empresa pelo domínio,
  nunca por campo da página):
  - **Agendar** (`/book`, ex.: `go.highflowhvac.com/book`): o cliente escolhe o dia (só dias com
    horário comercial, a partir de amanhã, até 10 dias) e manhã/tarde, preenche nome, telefone,
    endereço, ZIP, serviço e observações e marca o consentimento. Vira **pedido de visita**
    (`created_by = 'lead'`); a tela diz que a equipe vai confirmar o horário. Se o lead já tem
    pedido aberto, a nova preferência atualiza o pedido (visita confirmada vira "pediu mudança").
    ZIP fora da área: o lead é salvo, sem pedido de visita.
  - **Me ligue** (`/callback`): nome, telefone, serviço, melhor horário e observações. Lead novo
    segue o fluxo de novo lead (alerta + 1ª ligação); lead existente ganha tarefa de retorno e alerta.
  - Os dois usam o mesmo núcleo dos formulários (`submitLeadForm`): consentimento gravado com o
    texto da versão do servidor, IP, user agent e página; antispam por campo invisível; EN/PT.
- **Configurações → Links públicos**: links de cada domínio com copiar/abrir.
- Origens novas "Booking link" e "Call-back link" (`lead_sources` por slug `booking-page` /
  `callback-page`; no seed para a High Flow).
- Migration `20261208000004_public_pages.sql`: `appointment_requests.created_by` aceita `lead`.
- Testes: 126 unitários + 70 de banco passando; as duas páginas testadas no navegador
  (`http://go.highflowhvac.localhost:3000/book` e `/callback`) com dados desfeitos depois.
- Limitações: sem limite de envios por IP (igual às landing pages); observações do formulário não
  passam pela detecção de emergência (igual ao formulário do site).


## V3 do Plenum (2026-12-07)

**V3 da reconstrução visual Plenum concluída** (2026-12-07, não commitada).

- **Relatórios de Visita** (`/reports`, todos os papéis; técnico vê só os próprios): lista com
  filtro por resultado, card "Visitas aguardando relatório" e ficha do relatório (`?report=`) com
  fotos. O formulário tem diagnóstico, serviço feito, recomendação, valor (só o dono), observações,
  objeções, resultado, motivo (obrigatório se não fechou), próximo passo e data. **Ditado:** o
  técnico fala (microfone do navegador) ou cola as anotações e a IA (Haiku, `structureReport` em
  `lib/ai/client.ts`) preenche os campos sem inventar; sempre revisar antes de salvar (fica em
  `ai_runs`). **Fotos** por tipo (antes, durante, depois, problema, etiqueta): reduzidas no navegador
  e guardadas no bucket privado `visit-photos`, abertas por link assinado de 10 min. Salvar conclui
  a visita e move o lead (ganho, perdido, orçamento, recuperação) com próxima ação.
- **Recuperação de Vendas** (`/recovery`, equipe de campo; vendedor vê só os próprios): KPIs
  (potencial em aberto, atrasados, para hoje, recuperado 90 dias), lista priorizada (valor, atraso,
  temperatura) com "Registrar contato", simulador de financiamento e ganho/perdido; aba da cadência
  de follow-up (editável por dono/gestor) e aba de reativação (perdidos há 45+ dias ou parados).
  Registrar contato agenda a próxima ação pela cadência — **não envia nada sozinho** (Fase 5).
- **Orçamento de 4 opções** na ficha do lead (Essencial, Intermediária A/B, Premium): o dono edita
  descrição, preço e garantia, marca "Cliente escolheu" (vira o valor do negócio); os demais só veem.
- **Simulador de financiamento** na ficha, no orçamento e na Recuperação; planos editáveis em
  Configurações. Só estimativa: o texto pode ser copiado, não é enviado pelo navegador.
- Motivos de perda viraram lista fixa (preço, concorrente, momento, sem financiamento, etc.).
- Migration `20261208000003_visit_reports_recovery.sql`: `visit_reports`, `report_photos`,
  `lead_quotes`, bucket `visit-photos`, `tenant_settings.financing` e `recovery_cadence`.
  Relatório só é gravado pelo próprio autor (RLS); fotos, orçamento e planos só por server actions
  que checam papel (`_actions/reports.ts`, `_actions/recovery.ts`). Limite de corpo de server action
  subiu para 4 MB (`next.config.ts`).
- Testes: 121 unitários + 69 de banco passando; telas conferidas no navegador (IA preencheu um
  relatório real, foto subiu, contato registrado, orçamento e planos salvos — dados de teste desfeitos).
- Limitações: áudio gravado ainda não é guardado (só ditado → texto); foto HEIC só sobe se for
  pequena (o navegador nem sempre converte); a restrição do técnico é na tela (a leitura no banco é
  por empresa).

## V2 do Plenum (2026-12-07)

**V2 da reconstrução visual Plenum concluída** (2026-12-07, não commitada). Novas telas no menu,
com as mesmas permissões do Plenum:

- **Dashboard** (`/dashboard`, dono/gestor/vendedor; vendedor vê só os próprios leads): período
  7D/30D/90D/Todos, "Dinheiro na mesa", 12 KPIs com variação vs período anterior, receita no tempo,
  funil, novos leads no tempo, motivos de perda, tabelas por funcionário e por origem. Cálculos em
  `lib/panel/metrics.ts` (receita conta pela data do ganho; "recuperada" = passou por Recuperação).
- **Configurações** (`/settings`, dono/gestor): nome e fuso da empresa, horário comercial (dias +
  um horário, tira o "provisório"), perguntas de cada serviço, ZIPs atendidos e modelos de SMS.
  Modelos validam variáveis permitidas e exigem "STOP" nas boas-vindas; HELP, STOP/START e
  emergência ficam travados (só a equipe H SCALE altera).
- **Automações** (`/automations`, dono/gestor): 5 automações com liga/desliga e prazo, cadência de
  novo lead passo a passo (liga/desliga + dias), origens de lead e atividade recente. **Já valem
  hoje:** SMS de alerta de novo lead, tarefa da 1ª ligação e SMS de boas-vindas (`new-lead.ts`). As
  demais ficam salvas e marcadas "Fase 5".
- **Playbook** (`/playbook`, todos): 7 abas com o conteúdo do Plenum em EN/PT (`lib/playbook/content.ts`),
  copiar script, checklist e treinamento com progresso salvo no aparelho.
- **Campanhas** no visual Plenum; componentes antigos do painel removidos.
- Migration `20261208000002_panel_settings.sql`: coluna `tenant_settings.automations`. Escrita das
  configurações só por server actions que checam o papel (`app/(painel)/_actions/settings.ts`).
- Testes: 111 unitários + 64 de banco passando; telas conferidas no navegador.
- Limitações: horário comercial editável como um único horário para os dias abertos; "Playbook da
  empresa" e scripts personalizados ainda sem cadastro (vem depois).

## V1 do Plenum (2026-12-07)

**V1 da reconstrução visual Plenum concluída** (2026-12-07, não commitada). O painel agora tem o
visual exato do Plenum (CSS portado em `app/plenum.css`, escopo `.pl`; ícones em
`components/plenum/`), com os mesmos dados e regras de antes:

- **Login**, menu lateral com contadores, barra superior (EN/PT, sino de alertas, menu do usuário
  com IA liga/desliga e senha) e tela de carregamento.
- **Meu Dia:** saudação com números do dia, "Dinheiro na mesa" (valor por etapa), novos leads,
  visitas de hoje, ligações, pedidos de visita, conversas aguardando, alertas e **tarefas** (tabela
  nova `tasks`: criar, concluir, excluir).
- **Leads:** kanban com as 11 etapas (Plenum + Visita Pedida + Dormente), filtros (responsável,
  origem, período), seta "próxima etapa", lista; **ficha lateral** (`/leads?lead=<id>`) com dados,
  responsável, valor, ganho (pede valor) / perdido (pede motivo), mensagens, visitas, ligações,
  origem do anúncio, consentimento e histórico com notas. `/leads/<id>` redireciona para a ficha.
- **Mensagens:** lista + conversa, assumir/devolver para a IA, resolver handoff, mensagens rápidas
  dos modelos do tenant. Envio só pela porta única (os links "SMS"/"abrir no celular" do Plenum
  foram retirados).
- **Agenda:** semana, filtro por técnico, pedidos da IA → confirmar (data, horário, técnico da
  equipe) → SMS; ficha da visita (concluir → lead vai para "Visita Realizada", não compareceu,
  cancelar). Técnico agora é usuário (`appointment_requests.technician_user_id`).
- **Equipe:** cartões com números de 30 dias, editar/convidar em janela, 5 papéis (dono, gestor,
  vendedor, técnico, atendimento). Técnico vê só Meu Dia e a própria agenda (Leads, Mensagens,
  Equipe e Campanhas redirecionam).
- Migration `20261208000001_plenum_ui.sql`: etapas, papéis (`agent` → `office`), `tasks`, técnico na visita.
- Testes: 103 unitários + 62 de banco passando; telas conferidas no navegador.
- Pendências conhecidas: a restrição do técnico é feita nas páginas, não no RLS; tela Campanhas
  ainda no visual antigo (vira parte do Dashboard no V2).


## Antes (Fase 4c)

**Fase 4c (Google Ads e atribuição) concluída no código** (2026-12-07). Progresso estimado:
**~88% do MVP enxuto** (Fases 0–3 + 4a + 4c). Falta configurar a conta Google e o DNS (SETUP §6b).

- **Landing pages** em `go.<domínio do cliente>` (tenant pelo host, tabela `landing_domains`): 4 páginas
  da High Flow no seed (`/hvac`, `/heat-pumps`, `/repair`, `/mini-splits`). Formulário com
  consentimento do servidor, anti-spam (honeypot), botão "Ligar" medido. Local:
  http://go.highflowhvac.localhost:3000/heat-pumps
- **Atribuição:** gclid/gbraid/wbraid + UTMs + página de entrada guardados num cookie de 90 dias e
  gravados em `lead_attributions` (também aceitos em `/api/leads/<key>`, para o site WordPress).
- **Conversões offline:** quando um lead de anúncio vira Qualificado, Visita confirmada ou Ganho
  (com valor), um trigger enfileira em `ad_conversion_uploads`; job Inngest a cada 15 min envia pela
  Data Manager API (sem duplicar; sem gclid = "não enviado"; 5 tentativas, erro em
  `integration_errors`). Sem a chave do Google, tudo fica na fila e sai depois.
- **Painel:** valor do negócio (obrigatório para "Ganho"), bloco "Origem" na ficha, filtro por
  campanha em Leads e tela **Campanhas** (leads, qualificados, visitas, ganhos e receita por campanha).
- **Leads em pipeline** (padrão; "Lista" continua disponível): arrastar o card muda a etapa; soltar em
  **Ganho** abre janela pedindo o valor (obrigatório, checado também no servidor).
- **IA:** 4 serviços novos (heat pump, mini-split, híbrido, qualidade do ar) e texto aprovado de
  estimate grátis/financiamento — só esse texto exato passa pela trava de preços.
- Testes: 103 unitários + 62 de banco passando. Verificado no navegador: landing → lead com gclid →
  qualificado/ganho → fila de conversões; cookie mantém o clique numa 2ª visita; relatório.

Fase 4a (Painel essencial) concluída antes, no mesmo dia:

- Painel **Plenum** (marca visível; projeto interno segue H SCALE), em inglês ou português (botão na barra lateral).
- Login por e-mail e senha; equipe entra só por convite do dono (cadastro público desligado).
- **Meu Dia:** fila de ligações (Ligar → resultado; registra a 1ª tentativa humana), alertas,
  conversas esperando a equipe e pedidos de visita.
- **Leads:** funil por estágio, busca e ficha com dados editáveis, notas, qualificação, histórico e
  consentimento. **Conversa SMS em tempo real**: responder (pela porta única), assumir, devolver
  para a IA.
- **Agenda:** humano confirma data/hora/técnico → SMS de confirmação sai na hora (texto sem
  `{business_phone}`: "just reply to this message").

Próxima: **Fase 5 — Follow-ups e lembretes** (cadência do playbook) ou **4b** (tela de falhas,
dashboard). Plano curto antes de começar.

Obs.: o Docker Desktop às vezes pede a senha do Mac ao abrir ("privileged port mapping"); sem isso o
Supabase local não sobe.

## Decisões tomadas

| Data       | Decisão                                                                                | Motivo                                                                                                          |
| ---------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 2026-11-05 | npm em vez de pnpm                                                                     | habilitar pnpm via corepack exige sudo na máquina do Vitor                                                      |
| 2026-11-05 | Next.js 16.4.5 + TypeScript 5.9 + ESLint 9                                             | versões que o template oficial do create-next-app 16.4.5 fixa (TS 7 e ESLint 10 ainda não são o padrão do Next) |
| 2026-11-05 | Versões exatas no `package.json`                                                       | builds reproduzíveis                                                                                            |
| 2026-11-05 | Modelos `claude-sonnet-5-5` / `claude-haiku-5-5`                                       | confirmados em platform.claude.com/docs (models overview)                                                       |
| 2026-11-05 | Supabase local (Docker) para dev/testes + projetos dev e prod na nuvem                 | branching exige plano pago; testes de RLS rodam rápido e de graça localmente                                    |
| 2026-11-05 | Chaves novas do Supabase (publishable/secret) em vez de anon/service_role              | padrão atual do Supabase                                                                                        |
| 2026-11-05 | Sentry com toda coleta de dados pessoais desligada                                     | SMS, telefones e endereços não podem ir para terceiros                                                          |
| 2026-11-05 | Inngest v4 com eventos tipados via `eventType()` + zod                                 | API atual do SDK                                                                                                |
| 2026-12-02 | MVP enxuto: config por seed, painel mínimo, follow-up fixo, 1 piloto                   | reduzir esforço para ~55–60% do original                                                                        |
| 2026-12-03 | Piloto: **High Flow** (MA, America/New_York); expediente da Júlia 8h–15h               | playbook High Flow v1.0                                                                                         |
| 2026-12-03 | Ligação humana no centro: tarefas de ligação no painel, botão "Ligar" + resultado      | a atendente liga do celular; o painel mede tempo até a ligação e duração aproximada                             |
| 2026-12-03 | Alerta da atendente por SMS no celular + painel                                        | ela precisa saber do lead em menos de 1 minuto                                                                  |
| 2026-12-03 | Cadência do playbook (p. 11); dias contados da chegada do lead                         | é o processo em que a Júlia foi treinada                                                                        |
| 2026-12-03 | IA qualifica só fora do expediente; nunca menciona valores; passa para a Júlia         | no expediente a atendente qualifica; preços dependem do Richard                                                 |
| 2026-12-03 | IA se apresenta como "the High Flow team", nunca como pessoa                           | não se passar pela Júlia                                                                                        |
| 2026-12-03 | Sem link de "request a callback" nos SMS; "Reply STOP to opt out" no 1º SMS            | link não existe; exigência CTIA                                                                                 |
| 2026-12-03 | SMS do dia 3 sem prometer vaga até haver agenda conectada                              | regra: nunca inventar horários                                                                                  |
| 2026-12-03 | Platform admin (equipe H SCALE vê todos os tenants); papéis owner/manager/agent        | suporte                                                                                                         |
| 2026-12-03 | Nova org "H SCALE" no Supabase (nuvem)                                                 | separar da org "CRM Leads"                                                                                      |
| 2026-12-03 | Só humano logado confirma agendamento — garantido por trigger no banco                 | regra inviolável 4, também contra bugs no código                                                                |
| 2026-12-04 | Janela 8h–21h (fuso do lead) bloqueia SMS automáticos; resposta manual da equipe passa | TCPA; a equipe responde quem acabou de escrever                                                                 |
| 2026-12-04 | Máx. 3 SMS automáticos por lead em 24h                                                 | evitar excesso e reclamação de spam                                                                             |
| 2026-12-04 | STOP/HELP respondidos pela Twilio (Advanced Opt-Out); o app grava e respeita           | uma só fonte da resposta, sem SMS duplicado                                                                     |
| 2026-12-04 | No expediente a IA não responde SMS; só alerta a Júlia                                 | playbook: no horário a atendente qualifica                                                                      |
| 2026-12-04 | Sonnet 5.5 com esforço "low" e fallback automático; Haiku 5.5 classifica               | SMS curto precisa de resposta rápida; recusa de segurança não deixa o lead sem resposta                         |
| 2026-12-04 | Sem ZIPs cadastrados a IA não registra pedido de visita; coleta endereço e passa       | regra: nunca inventar área atendida                                                                             |
| 2026-12-04 | Texto de emergência "PENDING REVIEW" → nada é enviado ao lead, só alerta               | o modelo nunca redige orientação de segurança                                                                   |
| 2026-12-04 | Texto de emergência aprovado pelo Vitor (sair de casa, ligar 911 e companhia de gás)   | lead que escreve para a empresa muitas vezes não percebe que é emergência                                       |
| 2026-12-04 | Texto de consentimento fica no servidor, versionado (`consent_texts`)                  | o formulário não pode alterar o texto legal gravado                                                             |
| 2026-12-07 | Front Plenum usado como especificação; telas reconstruídas no nosso app                | o Plenum guarda o CRM num JSON único, sem RLS e com SMS sem as travas                                           |
| 2026-12-07 | Painel chama-se H SCALE; idioma EN/PT por botão (cookie)                               | produto multi-tenant; equipe nos EUA, Vitor em português                                                        |
| 2026-12-07 | Marca visível do painel passa a ser **Plenum** (nome interno do projeto segue H SCALE) | pedido do Vitor                                                                                                 |
| 2026-12-07 | Qualquer membro logado confirma visita; equipe só por convite do dono                  | MVP simples; cadastro aberto deixaria qualquer um criar conta                                                   |
| 2026-12-07 | Responder manualmente tira a conversa da IA (vira "Equipe respondendo")                | evita a IA e a atendente responderem o mesmo lead ao mesmo tempo                                                |
| 2026-12-07 | SMS de confirmação sem telefone comercial ("just reply to this message")               | telefone da High Flow ainda não informado                                                                       |
| 2026-12-07 | Google Ads: landing pages próprias em `go.<domínio>`; tenant pelo host                 | controle total da origem do lead no CRM                                                                         |
| 2026-12-07 | Conversões offline pela **Data Manager API** (conta de serviço única do Plenum)        | a API de upload do Google Ads não aceita integrações novas; cada cliente só dá acesso à conta de serviço        |
| 2026-12-07 | Envia Qualificado, Visita confirmada e Ganho (com valor); "Lead" fica na tag do site   | Google otimiza para lead que vira venda, não para formulário preenchido                                         |
| 2026-12-07 | Ligações: por ora só o clique em "Ligar" vira conversão (rastreio Twilio Voice depois) | MVP                                                                                                             |
| 2026-12-07 | IA pode dizer só o texto aprovado sobre estimate grátis e financiamento                | "Yes, the estimate visit is free. Financing options are available, and the team will go over details."          |
| 2026-12-07 | Tag do Google só carrega em produção                                                   | testes locais não podem poluir a conta de anúncios do cliente                                                   |

## Pendências do Vitor

- [ ] **Dias de atendimento** da High Flow (seg–sex? sábado?) — o seed usa seg–sex 8h–15h provisório.
- [ ] **Qual agenda conectar**: Housecall Pro (que a High Flow já usa) ou Google Calendar? E se entra no
      MVP ou logo depois.
- [x] ZIP codes (2026-12-09): 48 ZIPs gravados em produção (Cape Cod + Plymouth County próximo: Plymouth, Wareham, Carver, Kingston, Plympton, Middleborough). Ilhas (Martha's Vineyard,
  Nantucket) ficam fora por decisão do Vitor (deslocamento); removidas também do site em 2026-12-09.
- [ ] Telefone comercial da High Flow (`{business_phone}` no texto de HELP).
- [ ] E-mails reais da equipe da High Flow (para convidar pela tela Equipe quando o painel estiver na nuvem).
- [x] Org **H SCALE** + projeto `h-scale-prod` (us-east-1, Free) criados em 2026-12-07; 11 migrations
      aplicadas e só a configuração da High Flow (sem leads, usuários, número ou chave de formulário de teste).
      Falta: `h-scale-dev` (opcional), Auth (SETUP §2.6), plano Pro antes de uso real.
- [x] Registro A2P 10DLC na Twilio — campanha Verified (2026-12-10).
- [x] Advogado: texto de consentimento `draft-2026-12-04` revisado e aprovado (2026-12-08).
- [ ] Textos de STOP/HELP no Messaging Service da Twilio (SETUP §5).
- [ ] Salvar o documento original em `docs/requisitos.md`.
- [x] **Google Ads (2026-12-08):** conta 174-733-2084 (auto-tagging ligado); conversões de importação
      `Plenum - Qualified` (7936125994), `Plenum - Visit confirmed` (7936125997), `Plenum - Won`
      (7936126000), todas **secundárias**, gravadas em `tenant_settings.google_ads` em produção. O site já
      dispara as conversões de formulário e de clique em "ligar". Google Cloud: projeto `plenum-517123`,
      Data Manager API ligada, conta de serviço `plenum-ads-conversions@plenum-517123.iam.gserviceaccount.com`
      com acesso Standard na conta Ads.
- [ ] Google Ads: chave JSON da conta de serviço na Vercel (`GOOGLE_DATA_MANAGER_SERVICE_ACCOUNT_JSON`),
      primeiro com `GOOGLE_DATA_MANAGER_VALIDATE_ONLY=1`. Depois: passar as 3 para primárias com valores
      e "Maximize conversion value" (decisão adiada). Atenção: a conta tem 2 conversões de formulário
      primárias ("Formulario - Envio (site todo)" e "Formulário"), risco de contar lead em dobro.
- [ ] **DNS:** acesso ao domínio highflowhvac.com para criar `go.highflowhvac.com` (CNAME para a Vercel).
- [ ] Permissão para usar logo/fotos da High Flow nas landing pages (hoje só texto).
- [ ] Política de privacidade da High Flow citando SMS, Google Ads e envio de dados com hash ao Google.
- [ ] Confirmar o telefone (774) 470-8229 para o botão "Ligar" e a lista de ZIPs.

## Próximos passos

1. Escolher a próxima: Fase 5 (cadência automática do playbook + lembrete da visita) ou 4b (tela de
   falhas/não entregues, dashboard).
2. Com a conta Google configurada: rodar o envio com `GOOGLE_DATA_MANAGER_VALIDATE_ONLY=1` e depois real.
3. Projetos Supabase na nuvem + Vercel para a equipe da High Flow testar o painel.
