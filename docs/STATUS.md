# Status — H SCALE

_Última atualização: 2026-12-03_

## Onde paramos

**Fase 1 (Banco multi-tenant) concluída e verificada** (2026-12-03). Progresso estimado:
**~25% do MVP enxuto** (Fases 0 e 1).

- 3 migrations em `supabase/migrations` (schema, auditoria, RLS), 20 tabelas, todas com RLS.
- Seed da empresa piloto **High Flow** (`supabase/seed.sql`) com textos e cadência do playbook.
- `npm run db:reset` aplica tudo do zero; `npm run test:db` roda os 22 testes de banco (precisa do
  Supabase local rodando); `npm run check` continua sem precisar do Docker.

Próxima: **Fase 2 — Entrada e saída de SMS** (começa com plano curto para aprovação).

Obs.: o Docker Desktop às vezes pede a senha do Mac ao abrir ("privileged port mapping"); sem isso o
Supabase local não sobe.

## Decisões tomadas

| Data       | Decisão                                                                           | Motivo                                                                                                          |
| ---------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 2026-11-05 | npm em vez de pnpm                                                                | habilitar pnpm via corepack exige sudo na máquina do Vitor                                                      |
| 2026-11-05 | Next.js 16.4.5 + TypeScript 5.9 + ESLint 9                                        | versões que o template oficial do create-next-app 16.4.5 fixa (TS 7 e ESLint 10 ainda não são o padrão do Next) |
| 2026-11-05 | Versões exatas no `package.json`                                                  | builds reproduzíveis                                                                                            |
| 2026-11-05 | Modelos `claude-sonnet-5-5` / `claude-haiku-5-5`                                  | confirmados em platform.claude.com/docs (models overview)                                                       |
| 2026-11-05 | Supabase local (Docker) para dev/testes + projetos dev e prod na nuvem            | branching exige plano pago; testes de RLS rodam rápido e de graça localmente                                    |
| 2026-11-05 | Chaves novas do Supabase (publishable/secret) em vez de anon/service_role         | padrão atual do Supabase                                                                                        |
| 2026-11-05 | Sentry com toda coleta de dados pessoais desligada                                | SMS, telefones e endereços não podem ir para terceiros                                                          |
| 2026-11-05 | Inngest v4 com eventos tipados via `eventType()` + zod                            | API atual do SDK                                                                                                |
| 2026-12-02 | MVP enxuto: config por seed, painel mínimo, follow-up fixo, 1 piloto              | reduzir esforço para ~55–60% do original                                                                        |
| 2026-12-03 | Piloto: **High Flow** (MA, America/New_York); expediente da Júlia 8h–15h          | playbook High Flow v1.0                                                                                         |
| 2026-12-03 | Ligação humana no centro: tarefas de ligação no painel, botão "Ligar" + resultado | a atendente liga do celular; o painel mede tempo até a ligação e duração aproximada                             |
| 2026-12-03 | Alerta da atendente por SMS no celular + painel                                   | ela precisa saber do lead em menos de 1 minuto                                                                  |
| 2026-12-03 | Cadência do playbook (p. 11); dias contados da chegada do lead                    | é o processo em que a Júlia foi treinada                                                                        |
| 2026-12-03 | IA qualifica só fora do expediente; nunca menciona valores; passa para a Júlia    | no expediente a atendente qualifica; preços dependem do Richard                                                 |
| 2026-12-03 | IA se apresenta como "the High Flow team", nunca como pessoa                      | não se passar pela Júlia                                                                                        |
| 2026-12-03 | Sem link de "request a callback" nos SMS; "Reply STOP to opt out" no 1º SMS       | link não existe; exigência CTIA                                                                                 |
| 2026-12-03 | SMS do dia 3 sem prometer vaga até haver agenda conectada                         | regra: nunca inventar horários                                                                                  |
| 2026-12-03 | Platform admin (equipe H SCALE vê todos os tenants); papéis owner/manager/agent   | suporte                                                                                                         |
| 2026-12-03 | Nova org "H SCALE" no Supabase (nuvem)                                            | separar da org "CRM Leads"                                                                                      |
| 2026-12-03 | Só humano logado confirma agendamento — garantido por trigger no banco            | regra inviolável 4, também contra bugs no código                                                                |

## Pendências do Vitor

- [ ] **Dias de atendimento** da High Flow (seg–sex? sábado?) — o seed usa seg–sex 8h–15h provisório.
- [ ] **Qual agenda conectar**: Housecall Pro (que a High Flow já usa) ou Google Calendar? E se entra no
      MVP ou logo depois.
- [ ] ZIP codes atendidos pela High Flow (sem eles a IA não confirma área e passa para a Júlia).
- [ ] Texto de emergência revisado (está marcado "PENDING REVIEW" no seed).
- [ ] Telefone comercial da High Flow (`{business_phone}` nos textos de HELP e confirmação).
- [ ] Criar org **H SCALE** no Supabase + projetos `h-scale-dev` e `h-scale-prod` (SETUP §2).
- [ ] Criar repositório GitHub privado e me passar a URL.
- [ ] **Começar já:** registro A2P 10DLC na Twilio (SETUP §5).
- [ ] Advogado: texto de consentimento cobrindo **SMS e ligações**.
- [ ] Salvar o documento original em `docs/requisitos.md`.

## Próximos passos

1. Plano curto da Fase 2 (webhook Twilio, porta única de envio, STOP/HELP, formulário com
   consentimento, simulador local de SMS) para aprovação.
