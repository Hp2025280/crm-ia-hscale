// Static sales playbook content (EN, PT), ported from the Plenum reference app.
// Index 0 = English, 1 = Portuguese.

export type Bi = readonly [string, string];
export type PlaybookCard = { id: string; t: Bi; b: Bi };
export type ChecklistGroup = { g: Bi; i: readonly (readonly [string, string, string])[] };
export type TrainingModule = { id: string; t: Bi; d: Bi; m: number };

export const PLAYBOOK = {
  scripts: [
    {
      id: "s1",
      t: ["Inbound call: first 30 seconds", "Ligação recebida: primeiros 30 segundos"],
      b: [
        '"Thanks for calling [Company], this is [Name]. Are you calling about a repair or a new system?"\n\n1) Listen first, don\'t interrupt.\n2) "I can help with that. Can I get your name and the best number in case we get disconnected?"\n3) "What is the system doing right now, and about how old is it?"\n4) "I have [day/time] or [day/time] for a free in-home estimate. Which works better for you?"\n5) Confirm address, who will be home, and ask that every decision-maker be present.',
        '"Obrigado por ligar para a [Empresa], aqui é o [Nome]. Você liga por um reparo ou por um sistema novo?"\n\n1) Ouça primeiro, sem interromper.\n2) "Posso ajudar. Qual seu nome e o melhor telefone, caso a ligação caia?"\n3) "O que o sistema está fazendo agora e mais ou menos quantos anos ele tem?"\n4) "Tenho [dia/hora] ou [dia/hora] para uma visita grátis. Qual fica melhor?"\n5) Confirme endereço, quem estará em casa e peça que todos os decisores estejam presentes.',
      ],
    },
    {
      id: "s2",
      t: ["Speed-to-lead text (under 5 minutes)", "Mensagem de resposta rápida (em até 5 minutos)"],
      b: [
        "Hi [First name], this is [Name] from [Company]. I just saw your request about [service] and I'd love to help. Is now a good time for a quick call, or would you rather text? Reply 1 to talk now, 2 for later today.",
        "Olá [Nome], aqui é o [Seu nome] da [Empresa]. Acabei de ver seu pedido sobre [serviço] e quero ajudar. Pode ser agora uma ligação rápida ou prefere por mensagem? Responda 1 para falar agora, 2 para mais tarde hoje.",
      ],
    },
    {
      id: "s3",
      t: ["Qualification questions", "Perguntas de qualificação"],
      b: [
        "1) What is going on with the system today?\n2) Brand, type and approximate age?\n3) Do you own the home?\n4) Who else is involved in the decision?\n5) Timeline: no heat/cooling right now, this month, or just planning?\n6) Have you looked at financing or rebates?\n7) Are you getting other quotes?\n\nHot = no comfort now + owner + decision-maker present. Warm = planning within 60 days. Cold = just researching.",
        "1) O que está acontecendo com o sistema hoje?\n2) Marca, tipo e idade aproximada?\n3) O imóvel é seu?\n4) Quem mais participa da decisão?\n5) Prazo: sem aquecimento/refrigeração agora, neste mês ou só planejando?\n6) Já olhou financiamento ou incentivos?\n7) Está pedindo outros orçamentos?\n\nHot = sem conforto agora + proprietário + decisor presente. Warm = planeja em até 60 dias. Cold = só pesquisando.",
      ],
    },
    {
      id: "s4",
      t: ["Missed-call text-back", "Retorno por mensagem a ligação perdida"],
      b: [
        "Sorry we missed your call! This is [Company]. How can we help today? We can usually get a technician out within 24 hours.",
        "Desculpe, perdemos sua ligação! Aqui é a [Empresa]. Como podemos ajudar hoje? Normalmente conseguimos enviar um técnico em até 24 horas.",
      ],
    },
    {
      id: "s5",
      t: ["Appointment confirmation (day before)", "Confirmação de visita (dia anterior)"],
      b: [
        "Hi [Name], confirming your visit tomorrow at [time] with [Tech]. They'll call when on the way. Reply C to confirm or R to reschedule.",
        "Olá [Nome], confirmando sua visita amanhã às [hora] com [Técnico]. Ele(a) liga quando estiver a caminho. Responda C para confirmar ou R para remarcar.",
      ],
    },
  ],
  follow: [
    {
      id: "f1",
      t: ["Day 1: call", "Dia 1: ligação"],
      b: [
        "\"Hi [Name], it's [Name] from [Company]. I'm following up on the estimate for your [system]. Do you have any questions I can answer? Is there anything about the options or the price I could explain better?\"",
        '"Olá [Nome], aqui é o [Nome] da [Empresa]. Estou retornando sobre o orçamento do seu [sistema]. Ficou alguma dúvida que eu possa responder? Algo sobre as opções ou o valor que eu possa explicar melhor?"',
      ],
    },
    {
      id: "f2",
      t: ["Day 3: text", "Dia 3: mensagem"],
      b: [
        "Hi [Name], quick check-in on the [system] proposal. If it helps, I can walk you through financing. The monthly payment often surprises people in a good way. Want me to send the options?",
        "Olá [Nome], passando para saber do orçamento do [sistema]. Se ajudar, posso explicar as opções de financiamento. A parcela mensal costuma surpreender positivamente. Quer que eu envie?",
      ],
    },
    {
      id: "f3",
      t: ["Day 7: email", "Dia 7: e-mail"],
      b: [
        "Subject: Your [Company] estimate is valid until [date]\n\nHi [Name],\n\nHere is a quick recap of what we recommended for your home:\n• [System / scope]\n• Why: [diagnosis in one sentence]\n• Warranty: [terms]\n\nYour estimate stays valid until [date]. If you'd like to move forward, or want to adjust anything, just reply or call me at [phone].",
        "Assunto: Seu orçamento da [Empresa] é válido até [data]\n\nOlá [Nome],\n\nSegue um resumo do que recomendamos para sua casa:\n• [Sistema / escopo]\n• Motivo: [diagnóstico em uma frase]\n• Garantia: [condições]\n\nO orçamento continua válido até [data]. Se quiser avançar ou ajustar algo, é só responder ou ligar para [telefone].",
      ],
    },
    {
      id: "f4",
      t: ["Day 14: call with a reason to act", "Dia 14: ligação com motivo para decidir"],
      b: [
        '"Hi [Name], I wanted to let you know [rebate / seasonal promotion / install slot] ends on [date]. I can hold an installation slot for you until then. What would help you decide?"',
        '"Olá [Nome], queria avisar que [incentivo / promoção / vaga de instalação] termina em [data]. Posso reservar uma vaga para você até lá. O que ajudaria você a decidir?"',
      ],
    },
    {
      id: "f5",
      t: ["Day 30: last touch", "Dia 30: último contato"],
      b: [
        "Hi [Name], I haven't heard back, so I'll assume the timing isn't right and close your file. If anything changes, or the system acts up, just reply here. We're always happy to help.",
        "Olá [Nome], não tive retorno, então vou entender que o momento não é este e encerrar seu atendimento. Se algo mudar, ou o sistema der problema, é só responder aqui. Teremos prazer em ajudar.",
      ],
    },
  ],
  check: [
    {
      g: ["Before the visit", "Antes da visita"],
      i: [
        [
          "c1",
          "Confirm the appointment and review the lead notes",
          "Confirmar a visita e revisar as notas do lead",
        ],
        [
          "c2",
          "Check system history and any previous quotes",
          "Checar histórico do sistema e orçamentos anteriores",
        ],
        [
          "c3",
          "Uniform, shoe covers, ID badge, tablet charged",
          "Uniforme, protetor de calçado, crachá, tablet carregado",
        ],
        ["c4", 'Call/text "on my way" with ETA', 'Avisar "a caminho" com horário previsto'],
      ],
    },
    {
      g: ["During the visit", "Durante a visita"],
      i: [
        [
          "c5",
          "Introduce yourself and ask all decision-makers to join",
          "Apresentar-se e pedir que todos os decisores participem",
        ],
        [
          "c6",
          "Ask about comfort problems, noise, bills and priorities",
          "Perguntar sobre conforto, ruído, contas e prioridades",
        ],
        [
          "c7",
          "Inspect system: data plate, age, refrigerant, filter, ducts",
          "Inspecionar o sistema: placa, idade, refrigerante, filtro, dutos",
        ],
        ["c8", "Take photos of every problem found", "Fotografar cada problema encontrado"],
        [
          "c9",
          "Explain findings with the photos, in plain language",
          "Explicar os achados com as fotos, em linguagem simples",
        ],
        ["c10", "Present Good / Better / Best options", "Apresentar opções Good / Better / Best"],
        [
          "c11",
          "Present financing and rebates before the price objection",
          "Apresentar financiamento e incentivos antes da objeção de preço",
        ],
      ],
    },
    {
      g: ["After the visit", "Depois da visita"],
      i: [
        ["c12", "Send the quote the same day", "Enviar o orçamento no mesmo dia"],
        [
          "c13",
          "Fill in the visit report and attach photos/quote",
          "Preencher o relatório de visita e anexar fotos/orçamento",
        ],
        [
          "c14",
          "Set the next step and follow-up date before leaving",
          "Definir o próximo passo e a data de follow-up antes de sair",
        ],
      ],
    },
  ],
  close: [
    {
      id: "k1",
      t: ["Good / Better / Best", "Good / Better / Best"],
      b: [
        'Present three options so the question becomes "which one" instead of "whether". Anchor on the middle option and explain what the customer gains and loses with each.',
        'Apresente três opções para que a pergunta seja "qual" e não "se". Ancore na opção do meio e explique o que o cliente ganha e perde em cada uma.',
      ],
    },
    {
      id: "k2",
      t: ["Assumptive close", "Fechamento presuntivo"],
      b: [
        '"Based on what you told me, the better option fits best. I can have the crew here Thursday or Friday. Which is easier for you?"',
        '"Pelo que você me contou, a opção intermediária atende melhor. Posso ter a equipe aqui na quinta ou na sexta. Qual fica mais fácil?"',
      ],
    },
    {
      id: "k3",
      t: ["Summary close", "Fechamento por resumo"],
      b: [
        'Recap what the customer said matters (comfort, bills, safety), connect each point to the recommendation, then ask: "Does that solve what we talked about?"',
        'Recapitule o que o cliente disse que importa (conforto, contas, segurança), ligue cada ponto à recomendação e pergunte: "Isso resolve o que conversamos?"',
      ],
    },
    {
      id: "k4",
      t: ["Trial close", "Fechamento de teste"],
      b: [
        '"If we could get the monthly payment where you are comfortable, would you be ready to move forward today?" It reveals the real objection early.',
        '"Se conseguirmos deixar a parcela em um valor confortável, você estaria pronto para avançar hoje?" Revela a objeção real mais cedo.',
      ],
    },
    {
      id: "k5",
      t: ["Urgency with a real reason", "Urgência com motivo real"],
      b: [
        "Only use honest reasons: failing equipment, safety risk, rebate deadline, install calendar filling up. Never invent a deadline.",
        "Use apenas motivos honestos: equipamento falhando, risco de segurança, prazo de incentivo, agenda de instalação lotando. Nunca invente prazo.",
      ],
    },
    {
      id: "k6",
      t: ["Financing close", "Fechamento com financiamento"],
      b: [
        'Translate the price into a monthly payment and compare it to what they pay today in repairs and energy. "For about [x] a month you stop paying for repairs."',
        'Traduza o preço em parcela mensal e compare com o que pagam hoje em reparos e energia. "Por cerca de [x] por mês você deixa de pagar por reparos."',
      ],
    },
  ],
  obj: [
    {
      id: "o1",
      t: ['"It is too expensive"', '"Está caro"'],
      b: [
        '"I understand, it is a big decision. Compared to what? Is it the total or the monthly payment? Let me show how the better option pays back in energy savings and fewer repairs, and what financing looks like."',
        '"Entendo, é uma decisão grande. Comparado a quê? É o valor total ou a parcela? Deixe-me mostrar como a opção melhor se paga em economia de energia e menos reparos, e como fica o financiamento."',
      ],
    },
    {
      id: "o2",
      t: ['"I need to talk to my spouse"', '"Preciso falar com meu cônjuge"'],
      b: [
        '"Of course. What do you think they will want to know? Would it help if I do a 10-minute call with both of you tonight, or send a summary with photos you can share?"',
        '"Claro. O que você acha que ele(a) vai querer saber? Ajudaria se eu fizesse uma chamada de 10 minutos com vocês dois hoje à noite, ou enviasse um resumo com fotos para compartilhar?"',
      ],
    },
    {
      id: "o3",
      t: ['"I am getting other quotes"', '"Vou pedir outros orçamentos"'],
      b: [
        '"Smart. Make sure you compare the same scope: equipment, warranty, permits and cleanup. If another quote is lower, send it to me and I will walk through the differences honestly."',
        '"Faz sentido. Compare o mesmo escopo: equipamento, garantia, licenças e limpeza. Se outro orçamento for menor, me envie que eu explico as diferenças com honestidade."',
      ],
    },
    {
      id: "o4",
      t: ['"Not now, maybe later"', '"Agora não, talvez depois"'],
      b: [
        '"No problem. Is the system working well today? If it fails in peak season, wait times and prices go up. Can I check in on [date] and keep your quote on file?"',
        '"Sem problema. O sistema está funcionando bem hoje? Se falhar na alta temporada, prazos e preços sobem. Posso falar com você em [data] e manter seu orçamento arquivado?"',
      ],
    },
    {
      id: "o5",
      t: ['"I cannot afford it right now"', '"Não consigo pagar agora"'],
      b: [
        '"Many customers feel that. We have financing with low monthly payments, and some options start with a smaller repair. Would you like to see a plan that fits your budget?"',
        '"Muitos clientes sentem isso. Temos financiamento com parcelas baixas e algumas opções começam com um reparo menor. Quer ver um plano que caiba no seu orçamento?"',
      ],
    },
    {
      id: "o6",
      t: ['"I do not know your company"', '"Não conheço sua empresa"'],
      b: [
        '"Fair question. We are licensed and insured, we have [x] reviews, and every install includes a [x]-year labor warranty. Would you like to talk to a recent customer nearby?"',
        '"Pergunta justa. Somos licenciados e segurados, temos [x] avaliações e toda instalação inclui garantia de mão de obra de [x] anos. Quer falar com um cliente recente da sua região?"',
      ],
    },
  ],
  train: [
    {
      id: "t1",
      t: ["Speed-to-lead: the 5-minute rule", "Resposta rápida: a regra dos 5 minutos"],
      d: [
        "Why the first response decides who wins the job, and how to answer in minutes.",
        "Por que a primeira resposta decide quem ganha o serviço e como responder em minutos.",
      ],
      m: 8,
    },
    {
      id: "t2",
      t: ["Running a 60-minute estimate visit", "Conduzindo uma visita de 60 minutos"],
      d: [
        "Structure of the visit from greeting to next step.",
        "Estrutura da visita, da recepção ao próximo passo.",
      ],
      m: 15,
    },
    {
      id: "t3",
      t: ["Good / Better / Best proposals", "Propostas Good / Better / Best"],
      d: [
        "How to build and present three options without discounting.",
        "Como montar e apresentar três opções sem dar desconto.",
      ],
      m: 12,
    },
    {
      id: "t4",
      t: ["Objection handling role-play", "Role-play de contorno de objeções"],
      d: [
        "Practice the six most common objections in pairs.",
        "Pratique em duplas as seis objeções mais comuns.",
      ],
      m: 20,
    },
    {
      id: "t5",
      t: ["Follow-up cadence in practice", "Cadência de follow-up na prática"],
      d: [
        "The 30-day cadence, scripts and when to stop.",
        "A cadência de 30 dias, os scripts e quando parar.",
      ],
      m: 10,
    },
    {
      id: "t6",
      t: ["Using the system every day", "Usando o sistema todos os dias"],
      d: [
        "My Day, pipeline, visit report and Sales Recovery in 6 minutes.",
        "Meu Dia, pipeline, relatório de visita e Sales Recovery em 6 minutos.",
      ],
      m: 6,
    },
  ],
} as const satisfies {
  scripts: readonly PlaybookCard[];
  follow: readonly PlaybookCard[];
  check: readonly ChecklistGroup[];
  close: readonly PlaybookCard[];
  obj: readonly PlaybookCard[];
  train: readonly TrainingModule[];
};

export const PLAYBOOK_TABS = [
  "scripts",
  "follow",
  "check",
  "close",
  "obj",
  "train",
  "company",
] as const;
export type PlaybookTab = (typeof PLAYBOOK_TABS)[number];
