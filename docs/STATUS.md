# Status — H SCALE

_Última atualização: 2026-12-07_

## Onde paramos

**Fase 4a (Painel essencial) concluída** (2026-12-07). Progresso estimado: **~82% do MVP enxuto**
(Fases 0–3 + 4a).

- Painel H SCALE com o visual do Plenum, em inglês ou português (botão na barra lateral).
- Login por e-mail e senha; equipe entra só por convite do dono (cadastro público desligado).
- **Meu Dia:** fila de ligações (Ligar → resultado; registra a 1ª tentativa humana), alertas,
  conversas esperando a equipe e pedidos de visita.
- **Leads:** funil por estágio, busca e ficha com dados editáveis, notas, qualificação, histórico e
  consentimento. **Conversa SMS em tempo real**: responder (pela porta única), assumir, devolver
  para a IA.
- **Agenda:** humano confirma data/hora/técnico → SMS de confirmação sai na hora (texto sem
  `{business_phone}`: "just reply to this message").
- Testes: 92 unitários + 55 de banco passando. Verificado no navegador: login, ligação, envio
  manual, confirmação de visita (SMS + quem confirmou), convite → senha → painel, troca de idioma.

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
| 2026-12-07 | Qualquer membro logado confirma visita; equipe só por convite do dono                  | MVP simples; cadastro aberto deixaria qualquer um criar conta                                                   |
| 2026-12-07 | Responder manualmente tira a conversa da IA (vira "Equipe respondendo")                | evita a IA e a atendente responderem o mesmo lead ao mesmo tempo                                                |
| 2026-12-07 | SMS de confirmação sem telefone comercial ("just reply to this message")               | telefone da High Flow ainda não informado                                                                       |

## Pendências do Vitor

- [ ] **Dias de atendimento** da High Flow (seg–sex? sábado?) — o seed usa seg–sex 8h–15h provisório.
- [ ] **Qual agenda conectar**: Housecall Pro (que a High Flow já usa) ou Google Calendar? E se entra no
      MVP ou logo depois.
- [ ] ZIP codes atendidos pela High Flow (sem eles a IA não confirma área e passa para a Júlia).
- [ ] Telefone comercial da High Flow (`{business_phone}` no texto de HELP).
- [ ] E-mails reais da equipe da High Flow (para convidar pela tela Equipe quando o painel estiver na nuvem).
- [ ] Criar org **H SCALE** no Supabase + projetos `h-scale-dev` e `h-scale-prod` (SETUP §2).
- [ ] **Começar já:** registro A2P 10DLC na Twilio (SETUP §5).
- [ ] Advogado: texto de consentimento cobrindo **SMS e ligações** (rascunho `draft-2026-12-04` no seed).
- [ ] Textos de STOP/HELP no Messaging Service da Twilio (SETUP §5).
- [ ] Salvar o documento original em `docs/requisitos.md`.

## Próximos passos

1. Escolher a próxima: Fase 5 (cadência automática do playbook + lembrete da visita) ou 4b (tela de
   falhas/não entregues, dashboard).
2. Projetos Supabase na nuvem + Vercel para a equipe da High Flow testar o painel.
