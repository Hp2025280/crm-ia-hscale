# Setup — contas, chaves e ambiente

> Nunca cole chaves reais em arquivos versionados. Local: `.env.local`. Produção: variáveis da Vercel.

## ⚠️ Comece já (processos que demoram)

1. **Twilio A2P 10DLC** — sem registro aprovado, SMS para números dos EUA são bloqueados ou filtrados.
   Brand + campanha levam de dias a semanas. Ver seção Twilio.
2. ~~Verificação do app OAuth do Google~~ — **adiada**: o Google Calendar saiu do MVP enxuto. Quando
   voltar, comece a verificação cedo (escopo "sensível", leva semanas).
3. **Advogado** — revisar o texto de consentimento de SMS, a política de privacidade e os termos
   (as regras da FCC sobre revogação de consentimento mudaram em 2026).

## 1. Máquina local

- Node 24 (`.nvmrc`), npm.
- **Docker Desktop** aberto (o Supabase local roda nele).
- `npm install`
- `cp .env.example .env.local`

## 2. Supabase

**Local (desenvolvimento e testes):**

```
npm run db:start     # primeira vez baixa as imagens (alguns minutos)
npm run db:status    # mostra API URL, Publishable key, Secret key e Studio
```

Copie para o `.env.local`: `NEXT_PUBLIC_SUPABASE_URL` (API URL), `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SECRET_KEY`. Studio local: http://127.0.0.1:54323.

**Nuvem (ação do Vitor):**

1. supabase.com → crie a organização **H SCALE** (separada de outras orgs).
2. Crie dois projetos: `h-scale-dev` e `h-scale-prod`, região **us-east-1** (perto dos clientes e da Vercel).
   Guarde a senha do banco num gerenciador de senhas.
3. Para produção, o plano **Pro** é recomendado (backups diários, sem pausa por inatividade).
4. Project Settings → API Keys: copie a URL, a publishable key e a secret key de cada projeto.
5. Ligar o repo ao projeto (feito por mim quando você tiver os projetos): `npx supabase link --project-ref <ref>`.
6. **Auth (painel)**, em cada projeto:
   - Authentication → Sign In / Providers → **desligue "Allow new users to sign up"** (a equipe só
     entra por convite da tela Equipe).
   - Authentication → URL Configuration → **Site URL** = a URL do app (ex.: `https://app.seudominio.com`).
   - Authentication → Emails → **Invite user**: cole o conteúdo de `supabase/templates/invite.html`
     (o link vai para `/auth/confirm`, que valida o convite no nosso servidor).
   - Senha mínima: 10 caracteres.

**Usuários de teste (só no banco local):** `owner@highflow.test` (dono) e `agent@highflow.test`
(atendente). As senhas estão comentadas no fim de `supabase/seed.sql`. E-mails de convite locais
aparecem no Mailpit: http://127.0.0.1:54324.

## 3. Inngest

- **Local:** nada a criar. `INNGEST_DEV=1` no `.env.local` e `npm run dev:all`. Painel: http://localhost:8288.
- **Produção (ação do Vitor):** crie conta em inngest.com, depois instale a integração **Inngest ↔ Vercel**
  (ela cria `INNGEST_EVENT_KEY` e `INNGEST_SIGNING_KEY` na Vercel). Não defina `INNGEST_DEV` em produção.

## 4. Anthropic (Fase 3)

1. platform.claude.com → crie a organização/workspace **H SCALE**.
2. Configure billing e **limites de gasto mensais** (Settings → Limits).
3. Crie uma API key para dev e outra para prod → `ANTHROPIC_API_KEY`.
4. Modelos: `claude-sonnet-5-5` (conversa) e `claude-haiku-5-5` (classificação) — confirmados na
   documentação oficial em 2026-11-05.
5. Coloque a chave de dev em `.env.local` (`ANTHROPIC_API_KEY=...`). **Nunca mande a chave pelo chat.**
   Sem chave o sistema funciona, mas a IA não responde (fica registrado em `integration_errors`);
   emergência por palavra-chave e alertas continuam.
6. Teste: `npm run test:ai` (7 conversas reais, custa centavos) e o simulador `/dev/sms` fora do
   horário comercial.

## 5. Twilio (Fase 2)

1. console.twilio.com → conta principal da H SCALE (upgrade para conta paga; trial só envia para números verificados).
2. `TWILIO_ACCOUNT_SID` e `TWILIO_AUTH_TOKEN` em Account Info.
3. **A2P 10DLC (comece já):** Messaging → Regulatory Compliance → registre o **Brand** (precisa de EIN
   da empresa) e depois a **Campaign** do primeiro cliente (caso de uso, exemplos de mensagens, fluxo de
   opt-in com o link da landing page e do texto de consentimento, mensagens de HELP/STOP).
   Em modelo multi-tenant, cada empresa cliente normalmente precisa do próprio Brand — confirmar com a
   Twilio se vamos usar subcontas ou o programa ISV.
4. Por cliente: um Messaging Service e números exclusivos. Cadastre o número em `phone_numbers`
   (com `twilio_messaging_service_sid`) — por enquanto via seed/SQL.
5. No Messaging Service → Integration → **Incoming messages: "Send a webhook"** →
   `https://<domínio>/api/webhooks/twilio/sms` (POST). O status de entrega o app pede em cada envio.
6. Messaging Service → Opt-Out Management (**Advanced Opt-Out**): revise os textos de STOP, START e
   HELP (HELP com nome da empresa e telefone comercial). O app grava o opt-out, mas quem responde é a Twilio.
7. `.env.local`: `SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`. Para testar com
   SMS real no computador, exponha o `localhost:3000` com um túnel (ex.: ngrok) e coloque a URL pública
   em `TWILIO_WEBHOOK_BASE_URL` — a assinatura é validada contra essa URL.
8. Sem Twilio: deixe `SMS_PROVIDER=simulator` e use http://localhost:3000/dev/sms.

## 6. Google Cloud (depois do MVP — Calendar adiado)

1. console.cloud.google.com → projeto **h-scale**.
2. Ative a **Google Calendar API**.
3. OAuth consent screen: tipo External, nome H SCALE, domínio, política de privacidade e termos
   (precisam estar publicados), escopos `calendar.events` e `calendar.freebusy` (mínimo necessário).
4. Credentials → OAuth client ID (Web application). Redirect URIs:
   `http://localhost:3000/api/oauth/google/callback` e `https://<domínio>/api/oauth/google/callback`.
5. `GOOGLE_OAUTH_CLIENT_ID` e `GOOGLE_OAUTH_CLIENT_SECRET`.
6. Envie para **verificação** assim que tiver domínio e política de privacidade.
7. `TOKEN_ENCRYPTION_KEY`: gere com `openssl rand -base64 32` (criptografa os refresh tokens no banco).

## 6b. Google Ads e conversões offline (Fase 4c)

Duas partes: a conta Google Ads **de cada cliente** (ids públicos, vão no banco) e a conta de serviço
**do Plenum** no Google Cloud (segredo, vai na Vercel). A API usada é a **Data Manager API**
(developers.google.com/data-manager): não precisa de developer token.

**Google Cloud (uma vez, do Plenum):**

1. console.cloud.google.com → projeto do Plenum → APIs & Services → **Enable APIs** → "Data Manager API".
2. IAM & Admin → **Service Accounts** → Create (ex.: `plenum-ads-conversions`). Dê ao e-mail dela o
   papel **Service Usage Consumer** no projeto.
3. Na conta de serviço → Keys → Add key → **JSON**. Cole o JSON inteiro, numa linha, em
   `GOOGLE_DATA_MANAGER_SERVICE_ACCOUNT_JSON` (Vercel; local só se for testar o envio). Nunca no git.

**Google Ads (por cliente — High Flow):**

1. Customer ID (10 dígitos, canto superior direito). Se o acesso é por uma MCC, anote também o ID dela.
2. Admin → Access and security → **+** → e-mail da conta de serviço com acesso **Standard**.
3. Goals → Conversions → New → **Import** → "CRM, files or other data sources" → **clicks**. Crie 3:
   `Plenum – Qualified`, `Plenum – Visit confirmed`, `Plenum – Won` (valor: "use the value from
   import"; contagem "One"). O ID de cada uma aparece na URL (`ctId=`) ao abrir a conversão.
4. Conversões da tag do site (já existe a tag AW-16813540170): **Submit lead form** e **Phone call
   clicks on website**, configuradas "manually with code"; anote o _label_ de cada uma (a parte depois
   da barra em `send_to: 'AW-16813540170/XXXX'`).
5. Grave no banco (SQL Editor do Supabase de produção; troque os valores):

   ```sql
   update public.tenant_settings
   set google_ads = google_ads || '{
     "customer_id": "1234567890", "login_customer_id": "",
     "lead_conversion_label": "XXXX", "call_conversion_label": "YYYY",
     "conversion_actions": {"qualified": "111", "appointment_confirmed": "222", "won": "333"}
   }'::jsonb
   where tenant_id = '<id da High Flow>';
   ```

6. Primeiro envio com `GOOGLE_DATA_MANAGER_VALIDATE_ONLY=1` (o Google valida e não grava); veja
   erros em `integration_errors`. Depois remova a variável.
7. Campanhas: auto-tagging **ligado** (gera o gclid). Final URL: `https://go.highflowhvac.com/heat-pumps`
   (ou `/hvac`, `/repair`, `/mini-splits`). Final URL suffix: `utm_source=google&utm_medium=cpc&utm_campaign=<nome-da-campanha>`.

**DNS da landing page:** no provedor do domínio, `CNAME go → cname.vercel-dns.com`; na Vercel,
Project → Domains → adicionar `go.highflowhvac.com`. A linha em `landing_domains` já está no seed;
para outro cliente, insira `(host, tenant_id)` e as páginas em `landing_pages`.

## 7. Sentry

1. sentry.io → organização H SCALE → projeto Next.js.
2. `NEXT_PUBLIC_SENTRY_DSN` (Project Settings → Client Keys). Vazio = Sentry desligado.
3. Na Vercel: `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` para upload de source maps.

## 8. Vercel (Fase 7, pode criar antes)

1. vercel.com → time H SCALE → importe o repositório do GitHub (privado).
2. Cadastre as variáveis de ambiente separadas por Production / Preview / Development.
3. Instale a integração Inngest.
4. Domínio próprio (necessário para o Google OAuth e para a campanha A2P).

## 9. GitHub

Crie um repositório **privado** (ex.: `h-scale`) e me passe a URL para eu configurar o `remote`.
