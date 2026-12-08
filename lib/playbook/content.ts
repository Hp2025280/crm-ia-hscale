// High Flow Sales & Operations Playbook v1.0 (Dec 2, 2026 — docs/pilot/high-flow-playbook.pdf).
// Index 0 = English, 1 = Portuguese. Customer scripts stay in American English in both
// languages, as in the playbook; the guidance around them is translated.
// Pilot content (one tenant in the MVP). Update it with each new playbook version.

export type Bi = readonly [string, string];
export type PlaybookCard = { id: string; t: Bi; b: Bi };
export type ChecklistGroup = { g: Bi; i: readonly (readonly [string, string, string])[] };
/** `p` = pages of the playbook PDF to study. */
export type TrainingModule = { id: string; t: Bi; d: Bi; p: string };

export const PLAYBOOK_VERSION = "v1.0 · 2026-12-02";

export const PLAYBOOK = {
  scripts: [
    {
      id: "s1",
      t: [
        "First text — business hours / after hours (p. 06)",
        "SMS inicial — expediente / fora do expediente (p. 06)",
      ],
      b: [
        'Business hours:\n"Hi [Name], this is the High Flow team. Thanks for reaching out about your HVAC system. We\'ll try to call you shortly. If another time works better, reply here or request a callback at [approved link]."\n\nAfter hours:\n"Hi [Name], thanks for contacting High Flow. Our office is currently closed. We\'ll follow up during our next business hours. You can reply with details or request a callback at [approved link]."\n\nNever promise a call within minutes after hours. Respect consent, local time, STOP and channel preference.',
        'Expediente:\n"Hi [Name], this is the High Flow team. Thanks for reaching out about your HVAC system. We\'ll try to call you shortly. If another time works better, reply here or request a callback at [approved link]."\n\nFora do expediente:\n"Hi [Name], thanks for contacting High Flow. Our office is currently closed. We\'ll follow up during our next business hours. You can reply with details or request a callback at [approved link]."\n\nNão prometer ligação em minutos fora do expediente. Respeitar consentimento, horário local, STOP e preferência de canal.',
      ],
    },
    {
      id: "s2",
      t: ["First call — master script (p. 07)", "Ligação inicial — script mestre (p. 07)"],
      b: [
        'Structure: introduce → listen → acknowledge → qualify → schedule → confirm.\n\nInbound: "Thank you for calling High Flow. This is Julia speaking. How can I help you today?"\nReturning a form: "Hi [Name], this is Julia from High Flow. I\'m calling about the request you submitted for [service]. Is now a good time for a quick call?"\n\nLet them explain; note the problem in their words. "I\'m sorry you\'re dealing with that. Let me ask a few quick questions so we can send the right person to help you."\n\nConfirm name, phone, e-mail, address/ZIP and who authorizes/pays (renter → owner).\n"We have [day] between [time] and [time], or [alternative window]. Which works better for you?"\nState the visit fee only if approved. Never make up a price.\n"Perfect, you\'re scheduled for [date/window] at [address]. You\'ll receive a confirmation and we\'ll let you know when the technician is on the way. Is this the best number to reach you? Thank you for choosing High Flow."\n\nRequired outcome: Scheduled · Callback (agreed time) · Not reached (attempt + next task) · Not eligible (objective reason).',
        'Estrutura: apresentação → escuta → acolhimento → qualificação → agendamento → confirmação.\n\nRecebendo: "Thank you for calling High Flow. This is Julia speaking. How can I help you today?"\nRetornando formulário: "Hi [Name], this is Julia from High Flow. I\'m calling about the request you submitted for [service]. Is now a good time for a quick call?"\n\nDeixe a pessoa explicar; anote o problema com as palavras dela. "I\'m sorry you\'re dealing with that. Let me ask a few quick questions so we can send the right person to help you."\n\nConfirme nome, telefone, e-mail, endereço/ZIP e quem autoriza/paga (locatário → proprietário).\n"We have [day] between [time] and [time], or [alternative window]. Which works better for you?"\nInforme taxa de visita só se aprovada. Não invente preço.\n"Perfect, you\'re scheduled for [date/window] at [address]. You\'ll receive a confirmation and we\'ll let you know when the technician is on the way. Is this the best number to reach you? Thank you for choosing High Flow."\n\nResultado obrigatório: Agendado · Callback (horário combinado) · Não contatado (tentativa + próxima tarefa) · Não elegível (motivo objetivo).',
      ],
    },
    {
      id: "s3",
      t: ["Qualifying: repair (p. 08)", "Qualificação: repair (p. 08)"],
      b: [
        "• Is your system completely down, or is it still running?\n• When did the issue start?\n• Is your home without heat or cooling right now?\n• Do you know the type and approximate age of your system?\n• Has another technician looked at it recently?\n\n\"Thanks for explaining that. I'd like to get a technician out to assess the system and confirm what is needed. Let me check our earliest available time.\"\n\nDon't diagnose over the phone.",
        '• Is your system completely down, or is it still running? (parado, parcial, intermitente)\n• When did the issue start? (início e recorrência)\n• Is your home without heat or cooling right now? (impacto e urgência)\n• Do you know the type and approximate age of your system?\n• Has another technician looked at it recently? (histórico, garantia)\n\n"Thanks for explaining that. I\'d like to get a technician out to assess the system and confirm what is needed. Let me check our earliest available time."\n\nNão diagnosticar pelo telefone.',
      ],
    },
    {
      id: "s4",
      t: ["Qualifying: replacement (p. 08)", "Qualificação: replacement (p. 08)"],
      b: [
        '• Is the existing system still working?\n• How old is the system, approximately?\n• Have you had any recent repairs?\n• Are you replacing one system or more than one?\n• When are you hoping to complete the project?\n\n"Richard can take a look at your home and review the right replacement options with you. Let\'s find a time that works."\n\nBook the assessment preferably within 24–48h.',
        '• Is the existing system still working? (estado e urgência)\n• How old is the system, approximately? (idade relatada, sem conclusão técnica)\n• Have you had any recent repairs?\n• Are you replacing one system or more than one? (escopo inicial)\n• When are you hoping to complete the project? (horizonte de compra)\n\n"Richard can take a look at your home and review the right replacement options with you. Let\'s find a time that works."\n\nAvaliação preferencialmente em 24–48h.',
      ],
    },
    {
      id: "s5",
      t: [
        "Qualifying: install, maintenance, ducts (p. 09)",
        "Qualificação: instalação, manutenção, dutos (p. 09)",
      ],
      b: [
        'New installation: new construction or renovation? System type considered? Size and levels? Timeline, site ready? → Send to Richard; never size equipment from square footage alone.\n\nMaintenance: how many systems and type? Last service? Any issue now or routine? Enrolled in our plan? → Confirm scope and approved fee.\n\nDuct cleaning: what prompted it (dust, odors, renovation)? Systems and floors? Last cleaning? Attic/basement access? → Never promise health benefits.\n\nAsk only 4–6 questions not yet answered. Unknown → record "unknown" and move on.',
        'Instalação nova: obra nova ou reforma? Tipo de sistema? Tamanho e andares? Prazo, local pronto? → Encaminhar ao Richard; não dimensionar só pela metragem.\n\nManutenção: quantos sistemas e tipo? Último serviço? Problema agora ou rotina? Tem plano? → Confirmar escopo e taxa aprovada.\n\nDutos: o que motivou (poeira, odor, reforma)? Sistemas e andares? Última limpeza? Acesso a sótão/porão? → Não prometer benefício de saúde.\n\nFaça só 4–6 perguntas ainda não respondidas. Não sabe → registrar "unknown" e seguir.',
      ],
    },
    {
      id: "s6",
      t: ["Missed call (p. 06)", "Chamada perdida (p. 06)"],
      b: [
        '"Hi [Name], sorry we missed your call. This is High Flow. How can we help? Reply here or let us know a good time to call you back."\n\nCall back as soon as possible and record the next contact.',
        '"Hi [Name], sorry we missed your call. This is High Flow. How can we help? Reply here or let us know a good time to call you back."\n\nRetornar assim que possível e registrar o próximo contato.',
      ],
    },
    {
      id: "s7",
      t: ["New-lead cadence messages (p. 11)", "Mensagens da cadência de novos leads (p. 11)"],
      b: [
        'Day 0, later: "Hi [Name], Julia from High Flow again. Still having trouble with your system? Reply with a good time and I\'ll call you."\nDay 3: "Hi [Name], just checking whether you still need help with your HVAC system. We have [real availability] if you\'d like to schedule a visit."\nDay 7: "Hi [Name], I\'ll close your request for now. If you still need help, just reply here and we\'ll be happy to assist."\nVoicemail: "Hi [Name], this is Julia from High Flow, calling about your HVAC request. Please call us back at [business number] or reply to our text when convenient. Thank you!"\n\nStop when the lead replies, books, declines or texts STOP.',
        'Dia 0, mais tarde: "Hi [Name], Julia from High Flow again. Still having trouble with your system? Reply with a good time and I\'ll call you."\nDia 3: "Hi [Name], just checking whether you still need help with your HVAC system. We have [real availability] if you\'d like to schedule a visit."\nDia 7: "Hi [Name], I\'ll close your request for now. If you still need help, just reply here and we\'ll be happy to assist."\nVoicemail: "Hi [Name], this is Julia from High Flow, calling about your HVAC request. Please call us back at [business number] or reply to our text when convenient. Thank you!"\n\nParar quando o lead responder, agendar, recusar ou pedir STOP.',
      ],
    },
    {
      id: "s8",
      t: ["Confirmation, reminder, on the way (p. 13)", "Confirmação, lembrete, a caminho (p. 13)"],
      b: [
        'Confirmed: "Hi [Name], your High Flow appointment is confirmed for [date], between [start] and [end], at [address]. [Technician] will be assisting you. If you need to reschedule, please reply or call [number]. Thank you!"\nDay before: "Hi [Name], a quick reminder of your High Flow appointment tomorrow between [start] and [end]. Please let us know if anything has changed or if there are special access instructions."\nOn the way: "Hi [Name], this is [Technician] from High Flow. I\'m on my way and expect to arrive around [time]. We\'ll let you know if that changes."\nRunning late: "Hi [Name], we\'re running behind on our previous appointment. Our updated estimated arrival is [window]. Does that still work for you, or would you prefer to reschedule?"\nNo access: "Hi [Name], our technician is at your property for the scheduled appointment. Are you available to let us in? Please let us know if we should arrange another time."',
        'Confirmada: "Hi [Name], your High Flow appointment is confirmed for [date], between [start] and [end], at [address]. [Technician] will be assisting you. If you need to reschedule, please reply or call [number]. Thank you!"\nDia anterior: "Hi [Name], a quick reminder of your High Flow appointment tomorrow between [start] and [end]. Please let us know if anything has changed or if there are special access instructions."\nA caminho: "Hi [Name], this is [Technician] from High Flow. I\'m on my way and expect to arrive around [time]. We\'ll let you know if that changes."\nAtraso: "Hi [Name], we\'re running behind on our previous appointment. Our updated estimated arrival is [window]. Does that still work for you, or would you prefer to reschedule?"\nSem acesso: "Hi [Name], our technician is at your property for the scheduled appointment. Are you available to let us in? Please let us know if we should arrange another time."',
      ],
    },
  ],
  follow: [
    {
      id: "f1",
      t: ["Post-estimate cadence (p. 24)", "Cadência pós-orçamento (p. 24)"],
      b: [
        "Day 0 · Richard · text/e-mail — send the proposal, thank, confirm next step.\nDay 1 · Julia · call — experience, preferred option, objection.\nDay 3 · Julia · call or text — specific questions.\nDay 5 · Julia + Richard — approved alternative or benefit, if relevant.\nDay 7 · Julia — confirm interest and timeline.\nDay 14 · Julia — active opportunities only.\nDay 60–90 · Julia — reactivate eligible opportunities (no refusal, no opt-out).\n\nHuman call first. Stop on refusal, sale, opt-out or confirmed loss. Never send an alternative that doesn't exist.",
        'Dia 0 · Richard · SMS/e-mail — enviar proposta, agradecer, confirmar próximo passo.\nDia 1 · Júlia · ligação — experiência, opção preferida, objeção.\nDia 3 · Júlia · ligação ou SMS — dúvidas específicas.\nDia 5 · Júlia + Richard — alternativa ou benefício aprovado, se relevante.\nDia 7 · Júlia — confirmar interesse e prazo.\nDia 14 · Júlia — só oportunidades ativas.\nDia 60–90 · Júlia — reativar elegíveis (sem recusa nem opt-out).\n\nLigação humana primeiro. Parar em recusa, venda, opt-out ou perda confirmada. Nunca enviar "alternativa" inexistente.',
      ],
    },
    {
      id: "f2",
      t: [
        "Recovery call — master script (p. 25)",
        "Ligação de recuperação — script mestre (p. 25)",
      ],
      b: [
        '1. Experience: "Hi [Name], this is Julia from High Flow. I\'m calling on behalf of Richard, who visited your home yesterday. Is now a good time? We wanted to make sure you had a great experience. Was he able to answer all your questions?" (Negative → listen, record, resolve before negotiating.)\n2. Preferred option: "Of the options Richard presented, was there one you preferred? What did you like about it?"\n3. Obstacle: "Is there anything that\'s keeping you from moving forward with that option?" Price → total vs monthly vs other quote. Timing → ask when. Other decision-maker → joint call. Technical → Richard.\n4. Resolve: "I\'d be happy to help clarify that. Let me review the approved options, and if we need Richard\'s input, I\'ll get back to you by [agreed time]."\n5. Ask: "If this option works for you, would you like me to check installation availability with Richard?"\n\nVoicemail: "Hi [Name], Julia from High Flow here. I\'m following up on Richard\'s recent visit to see if we can answer any questions about your estimate. You can reach us at [number]. Thank you!"',
        '1. Experiência: "Hi [Name], this is Julia from High Flow. I\'m calling on behalf of Richard, who visited your home yesterday. Is now a good time? We wanted to make sure you had a great experience. Was he able to answer all your questions?" (Negativa → escutar, registrar, resolver antes de negociar.)\n2. Opção preferida: "Of the options Richard presented, was there one you preferred? What did you like about it?"\n3. Impedimento: "Is there anything that\'s keeping you from moving forward with that option?" Preço → total x parcela x outra oferta. Prazo → perguntar quando. Outro decisor → conversa conjunta. Técnico → Richard.\n4. Resolver: "I\'d be happy to help clarify that. Let me review the approved options, and if we need Richard\'s input, I\'ll get back to you by [agreed time]."\n5. Pedir a decisão: "If this option works for you, would you like me to check installation availability with Richard?"\n\nVoicemail: "Hi [Name], Julia from High Flow here. I\'m following up on Richard\'s recent visit to see if we can answer any questions about your estimate. You can reach us at [number]. Thank you!"',
      ],
    },
    {
      id: "f3",
      t: ["Recovery texts (p. 24)", "Mensagens de recuperação (p. 24)"],
      b: [
        'Day 0 (Richard): "Hi [Name], thank you for meeting with me today. I\'ve sent the options we discussed. Please let me know if you have any questions. With your permission, our team will follow up [agreed time]. — Richard, High Flow"\nDay 3: "Hi [Name], Julia from High Flow. I wanted to check whether you had any questions about [specific option / warranty / financing]. I\'m happy to help or arrange a quick call with Richard."\nDay 5 (only with a real approved alternative): "Hi [Name], we reviewed your concerns about [issue]. We have an approved alternative that may be a better fit. Would you like us to explain the differences?"\nDay 60–90: "Hi [Name], Julia from High Flow. When we last spoke, you were considering [project] for later. Is that still something you\'d like to explore, or would you prefer not to receive further follow-ups?"',
        'Dia 0 (Richard): "Hi [Name], thank you for meeting with me today. I\'ve sent the options we discussed. Please let me know if you have any questions. With your permission, our team will follow up [agreed time]. — Richard, High Flow"\nDia 3: "Hi [Name], Julia from High Flow. I wanted to check whether you had any questions about [specific option / warranty / financing]. I\'m happy to help or arrange a quick call with Richard."\nDia 5 (só com alternativa aprovada de verdade): "Hi [Name], we reviewed your concerns about [issue]. We have an approved alternative that may be a better fit. Would you like us to explain the differences?"\nDia 60–90: "Hi [Name], Julia from High Flow. When we last spoke, you were considering [project] for later. Is that still something you\'d like to explore, or would you prefer not to receive further follow-ups?"',
      ],
    },
    {
      id: "f4",
      t: ["Priority: Hot, Warm, Cold, Lost (p. 23)", "Prioridade: Hot, Warm, Cold, Lost (p. 23)"],
      b: [
        "Hot — close intent, active need, recent proposal or promised callback. First in the daily block.\nWarm — real interest, decision pending, comparing quotes or future date. Call back on the agreed date.\nCold — no answer after 3–4 useful attempts, or no urgency. Lower priority; reactivate if eligible.\nClosed / Lost — bought or confirmed loss. Record the reason. Don't insist.\n\nPrepare the list the day before; read the estimate and Richard's notes before calling. Never offer a discount before understanding the obstacle.",
        "Hot — intenção próxima, necessidade ativa, proposta recente ou retorno combinado. Primeiro no bloco diário.\nWarm — interesse real, decisão pendente, comparando propostas ou prazo futuro. Retomar na data combinada.\nCold — sem resposta após 3–4 tentativas úteis, ou sem urgência. Baixar prioridade; reativar se elegível.\nClosed / Lost — comprou ou perda confirmada. Registrar motivo. Não insistir.\n\nPreparar a lista no dia anterior; ler orçamento e notas do Richard antes de ligar. Nunca oferecer desconto antes de entender o impedimento.",
      ],
    },
    {
      id: "f5",
      t: ["Handoff Richard → Julia (p. 26)", "Handoff Richard → Júlia (p. 26)"],
      b: [
        "No active estimate without status, owner and next step. After each visit record: diagnosis/need, options presented, preferred option and why, decision-makers, real objection, payment interest, timeline/temperature, next contact (date, channel, owner) and what Richard must confirm first.\n\nStatus: Estimate sent · Follow-up scheduled · Won (formal acceptance only) · Lost (competitor, price, timing, scope, gave up, not eligible) · Dormant (no response after the cycle — not a loss).",
        "Nenhum orçamento ativo sem status, dono e próximo passo. Depois de cada visita registrar: diagnóstico/necessidade, opções apresentadas, opção preferida e motivo, decisores, objeção real, interesse em pagamento, prazo/temperatura, próximo contato (data, canal, dono) e o que o Richard precisa confirmar antes.\n\nStatus: Estimate sent · Follow-up scheduled · Won (só com aceite formal) · Lost (concorrente, preço, prazo, escopo, desistência, não elegível) · Dormant (sem retorno após o ciclo — não é perda).",
      ],
    },
  ],
  check: [
    {
      g: ["Before leaving (p. 14)", "Antes de sair (p. 14)"],
      i: [
        [
          "c1",
          "Read the request summary, service type and urgency",
          "Ler resumo da solicitação, tipo de serviço e urgência",
        ],
        [
          "c2",
          "Confirm name, address, window and access info",
          "Confirmar nome, endereço, janela e informações de acesso",
        ],
        [
          "c3",
          "Check equipment, age, repairs, warranties and previous proposals",
          "Consultar equipamentos, idade, reparos, garantias e propostas anteriores",
        ],
        ["c4", "Read Julia's notes", "Ler as notas da Júlia"],
        [
          "c5",
          "Tools, materials, uniform and ID",
          "Conferir ferramentas, materiais, uniforme e identificação",
        ],
        [
          "c6",
          "Send a realistic ETA; tell Julia about delays",
          "Avisar deslocamento e previsão realista; informar atraso à Júlia",
        ],
      ],
    },
    {
      g: ["First five minutes (p. 14)", "Primeiros cinco minutos (p. 14)"],
      i: [
        [
          "c7",
          "Arrive within the window; introduce yourself and High Flow",
          "Chegar dentro da janela; identificar-se com nome e empresa",
        ],
        [
          "c8",
          "Ask permission to enter; shoe covers when appropriate",
          "Pedir permissão para entrar; proteção de calçados quando apropriado",
        ],
        [
          "c9",
          "Let the customer explain before touching the equipment",
          "Deixar o cliente explicar antes de acessar o equipamento",
        ],
        [
          "c10",
          "Explain what you'll do; get approval before extra work",
          "Explicar o que será feito; obter autorização antes de trabalho adicional",
        ],
      ],
    },
    {
      g: ["Minimum technical record (p. 15–16)", "Registro técnico mínimo (p. 15–16)"],
      i: [
        [
          "c11",
          "System and parts: brand, model, approximate age, condition",
          "Sistema e componentes: marca, modelo, idade aproximada, condição",
        ],
        [
          "c12",
          "Authorized service, inspection, readings and evidence photos",
          "Serviço autorizado, inspeção, medições e fotos de evidência",
        ],
        [
          "c13",
          "Failure found, proven consequences, options and limits",
          "Falha identificada, consequências comprovadas, alternativas e limitações",
        ],
        [
          "c14",
          "Customer needs, recommendation, questions and next steps",
          "Necessidades do cliente, recomendação, dúvidas e próximos passos",
        ],
      ],
    },
    {
      g: ["Closing the job (p. 27)", "Encerramento do serviço (p. 27)"],
      i: [
        [
          "c15",
          "Licensed pro validates operation and scope delivered",
          "Profissional habilitado valida funcionamento e entrega do escopo",
        ],
        [
          "c16",
          "Explain use, maintenance, warranty and care",
          "Explicar uso, manutenção, garantia e cuidados",
        ],
        [
          "c17",
          "Record completion, open items, evidence and acceptance",
          "Registrar conclusão, pendências, evidências e aceite",
        ],
        [
          "c18",
          "Invoice and payment through approved methods",
          "Emitir invoice e acompanhar pagamento pelos meios aprovados",
        ],
        [
          "c19",
          "Route complaints before any new sale",
          "Encaminhar reclamações antes de tratar nova venda",
        ],
      ],
    },
  ],
  close: [
    {
      id: "k1",
      t: [
        "Show the problem, then the solution (p. 16)",
        "Mostre o problema, depois a solução (p. 16)",
      ],
      b: [
        '1. Diagnosis — authorized service; separate observation from hypothesis.\n2. Evidence — photo or reading; explain what it shows.\n3. Impact — plain language, proportional to the evidence.\n4. Solution — repair, replacement or improvement when technically viable.\n5. Next step — authorization, or send the estimate to Richard.\n\n"Let me show you what I found. This is your [part]. Here\'s what we observed and what it means for the system. Based on the inspection, there are a few ways we can address it. Would you like me to walk you through them?"\n\nNever use fear, false diagnoses, unproven health claims or unnecessary work.',
        '1. Diagnóstico — serviço autorizado; separar observação de hipótese.\n2. Evidência — foto ou leitura; explicar o que ela demonstra.\n3. Impacto — linguagem simples, proporcional à evidência.\n4. Solução — reparo, substituição ou melhoria quando tecnicamente viável.\n5. Próximo passo — autorização ou encaminhar orçamento ao Richard.\n\n"Let me show you what I found. This is your [part]. Here\'s what we observed and what it means for the system. Based on the inspection, there are a few ways we can address it. Would you like me to walk you through them?"\n\nNunca usar medo, diagnóstico falso, alegação de saúde não comprovada ou trabalho desnecessário.',
      ],
    },
    {
      id: "k2",
      t: [
        "Handoff when the tech can't quote (p. 16)",
        "Handoff quando o técnico não pode orçar (p. 16)",
      ],
      b: [
        '"Based on what we found, there may be a replacement option worth reviewing. Richard handles our installation estimates. Would you like us to arrange a time for him to go over the options with you?"\n\nRecord need, evidence and interest; send to Julia/Richard. Only Richard builds estimates today. No prices or discounts that aren\'t authorized.',
        '"Based on what we found, there may be a replacement option worth reviewing. Richard handles our installation estimates. Would you like us to arrange a time for him to go over the options with you?"\n\nRegistrar necessidade, evidências e interesse; enviar à Júlia/Richard. Só o Richard elabora orçamentos hoje. Sem preço ou desconto não autorizado.',
      ],
    },
    {
      id: "k3",
      t: ["Four installation options (p. 19)", "Quatro opções de instalação (p. 19)"],
      b: [
        'Essential · Comfort · Advanced · Elite — two intermediate options between the base and the premium. Proposed structure, not an approved catalog: Richard defines brands, models, capacity, warranty and price.\n\n"Based on what we discussed, I\'ve put together a few options. Each one meets the requirements we identified, but they differ in features, comfort, warranty and overall investment. Let me walk you through them, and then we can see which fits you best."\n\nShow total cost, scope, exclusions, warranty and timeline. Highlight the option that matches the customer\'s priorities, not the most expensive. Present a viable repair separately. Then: "Which of these options feels like the best fit for your home and budget?"',
        'Essential · Comfort · Advanced · Elite — duas intermediárias entre a base e a premium. Estrutura proposta, não catálogo aprovado: Richard define marcas, modelos, capacidade, garantia e preço.\n\n"Based on what we discussed, I\'ve put together a few options. Each one meets the requirements we identified, but they differ in features, comfort, warranty and overall investment. Let me walk you through them, and then we can see which fits you best."\n\nMostrar custo total, escopo, exclusões, garantia e prazo. Destacar a opção que responde às prioridades do cliente, não a mais cara. Reparo viável vai separado. Depois: "Which of these options feels like the best fit for your home and budget?"',
      ],
    },
    {
      id: "k4",
      t: ["Financing & payment (p. 21)", "Financiamento e pagamento (p. 21)"],
      b: [
        '"Would you prefer to pay in full or explore monthly financing options?"\nLower payment: "We can review the available plans together. A lower monthly payment may mean a longer term or a higher total cost. I\'ll show you the full terms before you decide."\n\nOnly methods High Flow accepts. Julia may explain authorized plans, share the official link, book a call with Richard and track status. Never promise credit approval, take sensitive data by chat or send unapproved terms. Lender, APR, terms and fees are still to be confirmed by Richard — the simulator stays off until then.',
        '"Would you prefer to pay in full or explore monthly financing options?"\nParcela menor: "We can review the available plans together. A lower monthly payment may mean a longer term or a higher total cost. I\'ll show you the full terms before you decide."\n\nSó modalidades aceitas pela High Flow. A Júlia pode explicar planos autorizados, compartilhar link oficial, agendar conversa com o Richard e acompanhar status. Nunca prometer aprovação de crédito, receber dados sensíveis por chat ou enviar condições não aprovadas. Financiadora, APR, prazos e tarifas ainda estão a confirmar com o Richard — o simulador fica desligado até lá.',
      ],
    },
    {
      id: "k5",
      t: ["Negotiation order and closing (p. 22)", "Ordem de negociação e fechamento (p. 22)"],
      b: [
        'One objection at a time. Ask before offering a discount.\nOrder: understand the objection → compare equivalent scope → reinforce proven value → financing → authorized benefit → appropriate scope reduction → discount within the approved limit.\n\nClosing questions:\n• "Which option works best for you?"\n• "What\'s holding you back from moving forward?"\n• "Would you like us to schedule your installation?"\n\nThen wait for the answer. Yes → final proposal, terms, contract, formal acceptance. No → respect it and record the reason. Never invent urgency, availability, discounts or warranties.',
        'Uma objeção de cada vez. Perguntar antes de oferecer desconto.\nOrdem: entender a objeção → comparar escopo equivalente → reforçar valor comprovado → financiamento → benefício autorizado → redução de escopo adequada → desconto dentro do limite aprovado.\n\nPerguntas de fechamento:\n• "Which option works best for you?"\n• "What\'s holding you back from moving forward?"\n• "Would you like us to schedule your installation?"\n\nDepois, aguardar a resposta. Sim → proposta final, condições, contrato, aceite formal. Não → respeitar e registrar o motivo. Nunca inventar urgência, disponibilidade, desconto ou garantia.',
      ],
    },
    {
      id: "k6",
      t: ["After the service and reviews (p. 27)", "Pós-serviço e avaliações (p. 27)"],
      b: [
        '"Hi [Name], Julia from High Flow. Thank you for choosing us. We wanted to check that everything went well with your service and answer any questions you may have. Please let us know if anything needs our attention."\n\nReview: "If you\'d like to share your experience with High Flow, we\'d appreciate an honest review on Google. Here\'s our review link: [approved link]. Thank you for your time!"\n\nAsk every real customer, satisfied or not. Never buy reviews or tie them to a benefit.',
        '"Hi [Name], Julia from High Flow. Thank you for choosing us. We wanted to check that everything went well with your service and answer any questions you may have. Please let us know if anything needs our attention."\n\nAvaliação: "If you\'d like to share your experience with High Flow, we\'d appreciate an honest review on Google. Here\'s our review link: [approved link]. Thank you for your time!"\n\nPedir a todo cliente real, satisfeito ou não. Nunca comprar avaliação nem condicionar a benefício.',
      ],
    },
  ],
  obj: [
    {
      id: "o1",
      t: [
        '"How much would it cost to replace my system?" (p. 10)',
        '"Quanto custa trocar meu sistema?" (p. 10)',
      ],
      b: [
        "\"That's a great question. The price depends on the home, the system and what the installation requires, so we don't want to guess over the phone. Richard can review your system and give you clear options with accurate prices. Our replacement estimate is generally free; let me confirm what applies to your request. Would morning or afternoon work better for you?\"",
        "\"That's a great question. The price depends on the home, the system and what the installation requires, so we don't want to guess over the phone. Richard can review your system and give you clear options with accurate prices. Our replacement estimate is generally free; let me confirm what applies to your request. Would morning or afternoon work better for you?\"",
      ],
    },
    {
      id: "o2",
      t: ['"Do you charge to come out?" (p. 10)', '"Vocês cobram a visita?" (p. 10)'],
      b: [
        "\"For a replacement estimate, we generally don't charge a visit fee. If you're requesting a diagnostic or maintenance service, I'll confirm the applicable fee before we book anything. What type of help do you need?\"\n\nDiagnostic and maintenance fees are still to be confirmed — never promise it's free outside the confirmed policy.",
        "\"For a replacement estimate, we generally don't charge a visit fee. If you're requesting a diagnostic or maintenance service, I'll confirm the applicable fee before we book anything. What type of help do you need?\"\n\nTaxas de diagnóstico e manutenção ainda a confirmar — não prometer gratuidade fora da política confirmada.",
      ],
    },
    {
      id: "o3",
      t: ['"Can you come today?" (p. 10)', '"Podem vir hoje?" (p. 10)'],
      b: [
        "\"I understand this is urgent. Let me check our technician availability. If we have an opening today, I'll offer it to you. If not, I'll give you the earliest confirmed window.\"",
        "\"I understand this is urgent. Let me check our technician availability. If we have an opening today, I'll offer it to you. If not, I'll give you the earliest confirmed window.\"",
      ],
    },
    {
      id: "o4",
      t: ['"I\'m just getting quotes." (p. 10)', '"Só estou pegando orçamentos." (p. 10)'],
      b: [
        '"Of course. We\'d be happy to help you compare your options. Richard can explain what is included in each solution so you can make an informed decision. Would you like to schedule an estimate?"',
        '"Of course. We\'d be happy to help you compare your options. Richard can explain what is included in each solution so you can make an informed decision. Would you like to schedule an estimate?"',
      ],
    },
    {
      id: "o5",
      t: ['"I need to ask the owner." (p. 10)', '"Preciso falar com o proprietário." (p. 10)'],
      b: [
        '"No problem. Could we get the owner\'s contact information or arrange a time when they can approve the service? We want to make sure the right person is involved before work begins."',
        '"No problem. Could we get the owner\'s contact information or arrange a time when they can approve the service? We want to make sure the right person is involved before work begins."',
      ],
    },
    {
      id: "o6",
      t: ['"I\'ll call you back." (p. 10)', '"Eu te ligo depois." (p. 10)'],
      b: [
        '"Absolutely. Would it help if I called you at a specific time instead? I can also send our contact information by text if you\'d prefer."',
        '"Absolutely. Would it help if I called you at a specific time instead? I can also send our contact information by text if you\'d prefer."',
      ],
    },
    {
      id: "o7",
      t: ['"It\'s too expensive." (p. 22)', '"Está muito caro." (p. 22)'],
      b: [
        '"I understand. Is your concern the total investment, the monthly payment, or how it compares to another quote?"',
        '"I understand. Is your concern the total investment, the monthly payment, or how it compares to another quote?"',
      ],
    },
    {
      id: "o8",
      t: ['"I need to think about it." (p. 22)', '"Preciso pensar." (p. 22)'],
      b: [
        '"Of course. Is there anything about the equipment, price, timing or warranty that I can clarify for you?"',
        '"Of course. Is there anything about the equipment, price, timing or warranty that I can clarify for you?"',
      ],
    },
    {
      id: "o9",
      t: ['"I need to talk to my spouse." (p. 22)', '"Preciso falar com meu cônjuge." (p. 22)'],
      b: [
        '"That makes sense. Would it help to review the options together when you\'re both available?"',
        '"That makes sense. Would it help to review the options together when you\'re both available?"',
      ],
    },
    {
      id: "o10",
      t: ['"I got a cheaper estimate." (p. 22)', '"Recebi um orçamento mais barato." (p. 22)'],
      b: [
        '"Thanks for sharing that. Would you be comfortable comparing the equipment, installation scope and warranties side by side?"\n\nNever attack the competitor.',
        '"Thanks for sharing that. Would you be comfortable comparing the equipment, installation scope and warranties side by side?"\n\nNunca atacar o concorrente.',
      ],
    },
    {
      id: "o11",
      t: ['"I\'m not ready right now." (p. 22)', '"Não estou pronto agora." (p. 22)'],
      b: [
        '"No problem. Is there a better time for us to reconnect, or would you prefer to contact us when you\'re ready?"',
        '"No problem. Is there a better time for us to reconnect, or would you prefer to contact us when you\'re ready?"',
      ],
    },
  ],
  train: [
    {
      id: "t1",
      t: ["How High Flow works", "Como a High Flow funciona"],
      d: [
        "Three rules, who does what, confirmed rules and Julia's daily routine.",
        "Três regras, quem faz o quê, regras confirmadas e rotina diária da Júlia.",
      ],
      p: "02, 04–05",
    },
    {
      id: "t2",
      t: ["Speed to lead and the first call", "Speed to Lead e ligação inicial"],
      d: [
        "SLA, first texts and the master call script.",
        "SLA, primeiras mensagens e o script mestre de ligação.",
      ],
      p: "06–07",
    },
    {
      id: "t3",
      t: ["Qualification and price questions", "Qualificação e perguntas de preço"],
      d: [
        "Questions per service and answers when the customer asks the price.",
        "Perguntas por serviço e respostas quando o cliente pergunta o preço.",
      ],
      p: "08–10",
    },
    {
      id: "t4",
      t: ["Cadence, schedule and confirmations", "Cadência, agenda e confirmações"],
      d: [
        "New-lead cadence, scheduling rules, confirmation and no-show.",
        "Cadência de novos leads, regras de agenda, confirmação e no-show.",
      ],
      p: "11–13",
    },
    {
      id: "t5",
      t: ["Visit, evidence and the four options", "Visita, evidência e as quatro opções"],
      d: [
        "Pre-visit checklist, discovery, evidence and presenting options.",
        "Checklist pré-visita, discovery, evidência e apresentação das opções.",
      ],
      p: "14–16, 19",
    },
    {
      id: "t6",
      t: ["Financing, objections and closing", "Financiamento, objeções e fechamento"],
      d: [
        "Payment talk, negotiation order and closing questions.",
        "Conversa sobre pagamento, ordem de negociação e perguntas de fechamento.",
      ],
      p: "21–22",
    },
    {
      id: "t7",
      t: ["Sales Recovery", "Sales Recovery"],
      d: [
        "Priorities, post-estimate cadence, recovery call and handoff.",
        "Prioridades, cadência pós-orçamento, ligação de recuperação e handoff.",
      ],
      p: "23–26",
    },
    {
      id: "t8",
      t: ["Role-play cases 01 and 02", "Role-play: casos 01 e 02"],
      d: [
        "Practice the price question and the cheaper-quote objection; score 0–12.",
        "Treinar a pergunta de preço e a objeção do orçamento mais barato; nota de 0 a 12.",
      ],
      p: "28",
    },
  ],
  company: [
    {
      id: "r1",
      t: ["Three rules (p. 02)", "Três regras de uso (p. 02)"],
      b: [
        "Owner: every lead, visit and estimate has an owner and a dated next step.\nRecord: what happened must be visible to Richard and Julia — not in loose messages or memory.\nAuthorization: never offer a price, discount, warranty, financing or timeline that isn't approved and available.\n\nIf you don't know: record the question, agree a return time and send it to Richard. Never improvise commercial terms.",
        "Responsável: cada lead, visita e orçamento tem dono e próximo passo com data.\nRegistro: o que aconteceu precisa ficar visível para Richard e Júlia — não em mensagens soltas ou na memória.\nAutorização: não oferecer preço, desconto, garantia, financiamento ou prazo que não esteja aprovado e disponível.\n\nSe não souber: registrar a dúvida, combinar prazo de retorno e encaminhar ao Richard. Nunca improvisar condição comercial.",
      ],
    },
    {
      id: "r2",
      t: ["Who does what (p. 04)", "Quem faz o quê (p. 04)"],
      b: [
        "Lead and qualification — Julia (contact, need, data, authorization, next action).\nScheduling — Julia; Richard validates uncertain cases.\nVisit and diagnosis — licensed technician (service, evidence, outcome).\nEstimate and sale — Richard (scope, price, options, contract).\nRecovery — Julia follows up; Richard approves technical/commercial changes.\nInstall and after-sale — Richard/team execute; Julia confirms, bills and follows up.",
        "Lead e qualificação — Júlia (contato, necessidade, dados, autorização, próxima ação).\nAgendamento — Júlia; Richard valida casos incertos.\nVisita e diagnóstico — técnico habilitado (serviço, evidências, resultado).\nOrçamento e venda — Richard (escopo, preço, opções, contrato).\nRecuperação — Júlia faz o follow-up; Richard aprova mudanças técnicas/comerciais.\nInstalação e pós-venda — Richard/equipe executam; Júlia confirma, cobra e acompanha.",
      ],
    },
    {
      id: "r3",
      t: ["Rules confirmed on Dec 2 (p. 04, 12)", "Regras confirmadas em 02/12 (p. 04, 12)"],
      b: [
        "Office hours: Julia 8am–3pm local time; Richard covers after hours when available.\nEstimates: about 2h including travel; quote usually free.\nUrgent: try same day if there's capacity; never promise a slot that doesn't exist.\nReplacement: assessment preferably within 24–48h.\nEstimates: only Richard builds them for now. Diagnostic/maintenance may be charged — amounts to be confirmed.\nTime zone: Eastern Time (Massachusetts). Offer two real windows.",
        "Expediente: Júlia 8h–15h, horário local; Richard cobre fora do horário quando disponível.\nEstimates: cerca de 2h com deslocamento; cotação geralmente gratuita.\nUrgência: tentar no mesmo dia se houver capacidade; não prometer vaga inexistente.\nSubstituição: avaliação preferencialmente em 24–48h.\nOrçamentos: por enquanto só o Richard elabora. Diagnóstico/manutenção podem ser cobrados — valores a confirmar.\nFuso: Eastern Time (Massachusetts). Oferecer duas janelas reais.",
      ],
    },
    {
      id: "r4",
      t: ["Julia's daily routine (p. 05)", "Rotina diária da Júlia (p. 05)"],
      b: [
        "8am: leads and calls from after hours (urgent first); real schedule of Richard and techs; yesterday's estimates and overdue follow-ups; tasks by promised time, urgency and stage.\nDuring the day: new form → check, call, qualify, offer a visit or log the attempt. Missed call → call back, approved text, next contact. Customer replies → pause the automatic cadence. Proposal sent → Richard's notes, schedule the follow-up.\nBefore 3pm: update status, last touch, loss reason and next task; prepare tomorrow's follow-ups; tell Richard about urgencies and approvals.\nPilot suggestion: review 8–8:15; recovery blocks at 10am and 2pm when demand allows.",
        "8h: leads e chamadas de fora do horário (urgências primeiro); agenda real do Richard e técnicos; orçamentos do dia anterior e follow-ups vencidos; tarefas por horário prometido, urgência e etapa.\nDurante o dia: formulário novo → conferir, ligar, qualificar, oferecer visita ou registrar tentativa. Chamada perdida → retornar, SMS autorizado, próximo contato. Cliente responde → suspender cadência automática. Proposta enviada → notas do Richard, agendar follow-up.\nAntes das 15h: atualizar status, última interação, motivo de perda e próxima tarefa; preparar follow-ups de amanhã; avisar o Richard de urgências e aprovações.\nSugestão de piloto: revisão 8h–8h15; blocos de recuperação às 10h e 14h quando a demanda permitir.",
      ],
    },
    {
      id: "r5",
      t: ["Safety (p. 08)", "Segurança (p. 08)"],
      b: [
        "Suspected gas leak, carbon monoxide alarm, smoke or immediate risk: no remote diagnosis and no instructions to handle the equipment. Tell them to leave the risk area and call emergency services or the utility from a safe place; then escalate internally.",
        "Suspeita de vazamento de gás, alarme de monóxido de carbono, fumaça ou risco imediato: não fazer diagnóstico remoto nem orientar manipulação do equipamento. Orientar a sair da área de risco e contatar serviços de emergência ou a concessionária de local seguro; depois escalar internamente.",
      ],
    },
    {
      id: "r6",
      t: ["Still to confirm with Richard (p. 32)", "Pendências com o Richard (p. 32)"],
      b: [
        "• Diagnostic and maintenance fees, fixed prices\n• Payment methods, deposit, balance, cancellation\n• Lenders, plans/APR, limits and company fees\n• Brands, models, warranties, costs and Pricebook\n• Duration per service, region and urgent coverage (partly defined)\n• Two-visit plan, terms and capacity\n• Julia's autonomy, discounts and approvals\n• Visit recording tool and integration\n\nUntil confirmed: apply only what is confirmed and send exceptions to Richard.",
        "• Taxas de diagnóstico e manutenção, preços fixos\n• Formas de pagamento, sinal, saldo, cancelamento\n• Financiadoras, planos/APR, limites e taxas da empresa\n• Marcas, modelos, garantias, custos e Pricebook\n• Duração por serviço, região e cobertura de urgências (parcial)\n• Plano de 2 visitas, condições e capacidade\n• Autonomia da Júlia, descontos e aprovações\n• Ferramenta de gravação de visitas e integração\n\nAté confirmar: aplicar só o que está confirmado e encaminhar exceções ao Richard.",
      ],
    },
  ],
} as const satisfies {
  scripts: readonly PlaybookCard[];
  follow: readonly PlaybookCard[];
  check: readonly ChecklistGroup[];
  close: readonly PlaybookCard[];
  obj: readonly PlaybookCard[];
  train: readonly TrainingModule[];
  company: readonly PlaybookCard[];
};

export const PLAYBOOK_TABS = [
  "company",
  "scripts",
  "follow",
  "check",
  "close",
  "obj",
  "train",
] as const;
export type PlaybookTab = (typeof PLAYBOOK_TABS)[number];
