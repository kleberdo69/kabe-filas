const { Client } = require("discord.js-selfbot-v13");
const { lg } = require("./database");

let activeSessions = {};

function cleanName(s) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^\w-]/g, "").toLowerCase();
}

function createValorRegex(valor) {
  const inteiro = Math.floor(valor);
  const decimal = Math.round((valor - inteiro) * 100);
  // Se tem decimal (ex: 10,50), exige ,50 ou .50
  // Se é inteiro (ex: 10), opcional ,00 ou .00
  const decPart = decimal ? `[.,]${decimal.toString().padStart(2, "0")}` : "(?:[.,]00)?";
  // Só match quando:
  // 1. Precedido por R$, RS ou $ → é preço com certeza
  // 2. Seguido de / → é entrada em formato "10/20" (entrada/total)
  return new RegExp(
    `(?:r\\$|rs|\\$)\\s*${inteiro}${decPart}` +
    `|` +
    `${inteiro}${decPart}\\s*\\/`,
    "i"
  );
}

function extractFullText(msg) {
  let text = msg.content || "";
  for (const e of msg.embeds || []) {
    text += ` ${e.title || ""} ${e.description || ""}`;
    if (e.fields?.length) text += " " + e.fields.map(f => `${f.name}: ${f.value}`).join(" ");
  }
  return text;
}

async function startQueueSession(userId, format, type, value, config, onLog) {
  if (activeSessions[userId] && !activeSessions[userId].pending) {
    try { activeSessions[userId].client.destroy(); } catch {}
    try { clearInterval(activeSessions[userId].interval); } catch {}
    try { clearTimeout(activeSessions[userId].timeout); } catch {}
    delete activeSessions[userId];
  }

  const log = (msg) => { console.log(`[${userId.slice(0,6)}] ${msg}`); if (onLog) onLog(msg); };
  activeSessions[userId] = { pending: true, startTime: Date.now() };

  try {
    const self = new Client({ checkUpdate: false });
    await self.login(config.token);
    log(`Logado como ${self.user.tag}`);

    const goDetector = (msg) => {
      if (msg.author.id === self.user.id) return;
      if (!msg.guild) return;
      const chName = (msg.channel.name || '').toLowerCase();
      if (!chName.includes('aguardando') && !chName.includes('fila') && !chName.includes('partida')) return;
      const c = msg.content.toLowerCase().trim();
      if (c === 'go' || c === 'gg' || c.startsWith('go ') || c.endsWith(' go') || c.includes('vai') || c.includes('bora')) {
        log(`[GO] ${msg.author.username} respondeu "${msg.content}" em #${msg.channel.name} (${msg.guild.name}) https://discord.com/channels/${msg.guild.id}/${msg.channel.id}`);
      }
    };
    self.on('messageCreate', goDetector);

    const leaveDetector = (msg) => {
      if (!msg.guild) return;
      const isFormat = msg.channel.id && canaisAlvo.has(msg.channel.id);
      const chName = (msg.channel.name || '').toLowerCase();
      if (!isFormat && !chName.includes('aguardando') && !chName.includes('fila') && !chName.includes('partida')) return;
      const txt = msg.content.toLowerCase();
      const leaveWords = ['saiu', 'cancelou', 'removido', 'removeu', 'leave', 'kicked', 'expirou', 'finalizou', 'encerrou', 'sair'];
      if (leaveWords.some(w => txt.includes(w))) {
        if (cooldownFila.delete(msg.channel.id)) {
          log(`[REENTRY] Saida detectada em ${msg.guild.name} / #${msg.channel.name} — re-entrando`);
        }
        if (processadosMatch.delete(msg.channel.id)) {
          log(`[REENTRY] Match liberado em ${msg.guild.name} / #${msg.channel.name}`);
        }
        msgEnviadas.delete(msg.channel.id);
      }
    };
    self.on('messageCreate', leaveDetector);

    // Instant queue detector — reage assim que a mensagem aparece
    const queueDetector = (msg) => {
      if (msg.author.id === self.user.id) return;
      if (!msg.guild || !msg.components?.length) return;
      const ft = extractFullText(msg);
      if (!valorRegex.test(ft)) return;
      // Check if it's a relevant channel
      const inMatch = (msg.channel.name || '').toLowerCase().match(/aguardando|fila|partida/);
      const inAlvo = canaisAlvo.has(msg.channel.id);
      if (!inMatch && !inAlvo) return;
      log(`[INSTANT] ${chInfo(msg.channel)}: fila detectada — entrando`);
      clickAndLog(msg, msg.channel);
    };
    self.on('messageCreate', queueDetector);

    const formatVariants = {
      "1v1": ["1v1", "1x1", "x1"],
      "2v2": ["2v2", "2x2", "x2"],
      "3v3": ["3v3", "3x3", "x3"],
      "4v4": ["4v4", "4x4", "x4"],
    };
    const keywords = formatVariants[format] || [format];

    const tipoKey = type.split("_")[0];
    const tipoMap = { tatico: "tatico", mobile: "mob", emu: "emu" };
    const tipo = tipoMap[tipoKey];
    if (!tipo) { log(`Tipo invalido: ${type}`); throw new Error("Tipo invalido"); }

    const canaisAlvo = self.channels.cache.filter(c => {
      if (!c || !c.isText()) return false;
      const name = cleanName(c.name || "");
      if (name.includes("inf") || name.includes("infinito")) return false;
      const formatoOk = keywords.some(k => name.includes(k.replace("v", "x")) || name.includes(k));
      const tipoOk = name.includes(tipo);
      return formatoOk && tipoOk;
    });

    log(`Canais encontrados para ${format} ${type}: ${canaisAlvo.size}`);
    if (canaisAlvo.size < 1) {
      log("Nenhum canal encontrado. Finalizando.");
      self.destroy();
      return false;
    }

    const chInfo = (ch) => `${ch.guild?.name || '?'} / #${ch.name}`;
    const chUrl = (ch) => `https://discord.com/channels/${ch.guild?.id || '0'}/${ch.id}`;

    let totalEntradas = 0;
    const processadosScan = new Set();
    const processadosMatch = new Set();
    const cooldownFila = new Set();
    const failedChannels = new Set();
    const msgEnviadas = new Set();

    const valorRegex = createValorRegex(value);

    async function sendRegrasMsg(c) {
      if (msgEnviadas.has(c.id)) return;
      const regras = config.msgauto?.trim();
      if (!regras) return;
      // Marca como ja processado ANTES de qualquer async pra evitar race condition
      msgEnviadas.add(c.id);
      try {
        // Ler as ultimas 10 mensagens pra ver se a regra ja foi enviada
        const recent = await c.messages.fetch({ limit: 10 });
        for (const m of recent.values()) {
          if (m.author.id === self.user.id && m.content === regras) {
            log(`[MSG] Regras ja enviadas em ${chInfo(c)} — pulando`);
            return;
          }
        }
        // Delay + typing pra evitar anti-bot
        await c.sendTyping();
        await new Promise(r => setTimeout(r, 1000 + Math.random() * 3000));
        await c.send(regras);
        log(`[MSG] Regras enviadas em ${chInfo(c)}`);
      } catch (err) {
        // Se falhar, tenta mais uma vez depois de 3s
        try {
          await new Promise(r => setTimeout(r, 3000));
          await c.send(regras);
          log(`[MSG] Regras enviadas em ${chInfo(c)} (retry)`);
        } catch (err2) {
          log(`[ERR] Falha ao enviar regras em ${chInfo(c)}: ${err2.message}`);
        }
      }
    }

    async function scheduleMention(c) {
      const delay = config.mentionauto;
      if (!delay || delay <= 0) return;
      let attempts = 0;
      const maxAttempts = 15; // 30s total
      const iv = setInterval(async () => {
        attempts++;
        try {
          const recent = await c.messages.fetch({ limit: 10 });
          let mentions = [];
          for (const m of recent.values()) {
            const ids = [...(m.content || "").matchAll(/<@!?(\d+)>/g)].map(x => x[1]).filter(id => id !== self.user.id);
            mentions.push(...ids);
            for (const e of m.embeds || []) {
              if (e.description) mentions.push(...[...e.description.matchAll(/<@!?(\d+)>/g)].map(x => x[1]));
              if (e.fields) e.fields.forEach(f => mentions.push(...[...f.value.matchAll(/<@!?(\d+)>/g)].map(x => x[1])));
            }
          }
          mentions = [...new Set(mentions)].filter(id => id !== self.user.id).map(id => `<@${id}>`);
          if (mentions.length) {
            await c.send(mentions.join(" ")).catch(() => {});
            log(`[MSG] Mencao enviada em ${chInfo(c)}`);
            clearInterval(iv);
            return;
          }
        } catch {}
        if (attempts >= maxAttempts) clearInterval(iv);
      }, 2000);
    }

    async function scheduleConfirm(c) {
      const delay = config.confirmauto;
      if (!delay || delay <= 0) return;
      let attempts = 0;
      const maxAttempts = 30; // 60s total (2s * 30)
      const iv = setInterval(async () => {
        attempts++;
        try {
          const recent = await c.messages.fetch({ limit: 10 });
          for (const m of recent.values()) {
            if (!m.components?.length) continue;
            for (const row of m.components) {
              for (const btn of row.components) {
                const lbl = cleanName(btn.label || "");
                if (["confirmar", "aceitar", "sim", "ok", "go"].some(w => lbl.includes(w))) {
                  await m.clickButton(btn.customId).catch(() => {});
                  log(`[MSG] Confirmacao automatica em ${chInfo(c)}`);
                  clearInterval(iv);
                  return;
                }
              }
            }
          }
        } catch {}
        if (attempts >= maxAttempts) clearInterval(iv);
      }, 2000);
    }

    // Preferencia: Full UMP/XM8 > Gel > Normal
    function findBestButton(msg) {
      let best = null, bestScore = -1;
      for (const row of msg.components) {
        for (const btn of row.components) {
          const lbl = cleanName(btn.label || "");
          if (lbl.includes("inf") || lbl.includes("infinito") || ["cancelar", "finalizar", "recusar", "fechar"].includes(lbl)) continue;
          let score = 0;
          if (lbl.includes("full") || lbl.includes("ump") || lbl.includes("xm8")) score = 3;
          else if (lbl.includes("gel")) score = 2;
          else if (lbl.includes("normal")) score = 1;
          if (score > bestScore) { bestScore = score; best = { btn, row, msg }; }
        }
      }
      return best;
    }

    async function clickAndLog(msg, c) {
      const found = findBestButton(msg);
      if (!found) return null;
      const { btn } = found;
      try {
        await sendRegrasMsg(c);
        await msg.clickButton(btn.customId);
        totalEntradas++;
        log(`[FILA] Entrou em ${chInfo(c)} - "${btn.label || btn.customId}" ${chUrl(c)}`);
        // Schedule mention + confirm
        scheduleMention(c);
        scheduleConfirm(c);
        return `"${btn.label || btn.customId}"`;
      } catch (err) {
        log(`[ERR] ${chInfo(c)} botao: ${err.message}`);
      }
      return null;
    }

    // Primeira passada
    for (const c of canaisAlvo.values()) {
      if (cooldownFila.has(c.id)) continue;
      try {
        const msgs = await c.messages.fetch({ limit: 10 });
        for (const msg of msgs.values()) {
          if (!msg.components?.length) continue;
          const ft = extractFullText(msg);
          if (!valorRegex.test(ft)) continue;
          cooldownFila.add(c.id);
          setTimeout(() => cooldownFila.delete(c.id), 5000);
          log(`[SCAN] ${chInfo(c)}: valor encontrado`);
          await clickAndLog(msg, c);
          break;
        }
      } catch (err) {
        if (err.message?.includes("Missing Access")) {
          failedChannels.add(c.id);
          log(`[ERR] ${chInfo(c)}: Missing Access`);
        }
      }
    }

    log(`Scan inicial: ${canaisAlvo.size} canais | Entradas: ${totalEntradas} | Sem acesso: ${failedChannels.size}`);

    const interval = setInterval(async () => {
      try {
        // Canais de match (aguardando/fila/partida)
        const matchChs = self.channels.cache.filter(ch =>
          ch.guild && ch.isText() && ch.viewable &&
          (ch.name?.toLowerCase().includes("aguardando") ||
           ch.name?.toLowerCase().includes("fila") ||
           ch.name?.toLowerCase().includes("partida"))
        );

        for (const [, c] of matchChs) {
          if (processadosMatch.has(c.id)) continue;
          try {
            const msgs = await c.messages.fetch({ limit: 5 });
            const msg = msgs.find(m => m.components?.length);
            processadosMatch.add(c.id);
            if (msg) {
              log(`[PARTIDA] Botao encontrado em ${chInfo(c)} ${chUrl(c)}`);
              await clickAndLog(msg, c);
            }
          } catch (err) {
            if (err.message?.includes("Missing Access")) failedChannels.add(c.id);
          }
        }

        // Canais de formato (re-entry)
        for (const c of canaisAlvo.values()) {
          if (cooldownFila.has(c.id)) continue;
          try {
            const msgs = await c.messages.fetch({ limit: 10 });
            let found = false;
            for (const msg of msgs.values()) {
              if (!msg.components?.length) continue;
              const ft = extractFullText(msg);
              const matchValor = valorRegex.test(ft);
              if (!matchValor) continue;
              cooldownFila.add(c.id);
              setTimeout(() => cooldownFila.delete(c.id), 5000);
              log(`[SCAN] ${chInfo(c)}: valor encontrado`);
              await clickAndLog(msg, c);
              found = true;
              break;
            }
            if (!found) {
              // Fallback: tentar sem value check
              for (const msg of msgs.values()) {
                if (!msg.components?.length || msg.author.id === self.user.id) continue;
                cooldownFila.add(c.id);
                setTimeout(() => cooldownFila.delete(c.id), 5000);
                log(`[FALLBACK] ${chInfo(c)}: botao encontrado (sem valor)`);
                await clickAndLog(msg, c);
                break;
              }
            }
          } catch {}
        }
      } catch {}
    }, 3000);

    const timeout = setTimeout(() => {
      clearInterval(interval);
      try { self.removeListener('messageCreate', goDetector); } catch {}
      try { self.removeListener('messageCreate', leaveDetector); } catch {}
      try { self.removeListener('messageCreate', queueDetector); } catch {}
      try { self.destroy(); } catch {}
      delete activeSessions[userId];
      log("Sessao encerrada (30min)");
    }, 30 * 60 * 1000);

    activeSessions[userId] = { client: self, interval, timeout, startTime: Date.now(), goDetector, leaveDetector, queueDetector };
    log("Sistema de filas iniciado com sucesso!");
    return true;
  } catch (err) {
    delete activeSessions[userId];
    log(`Erro ao iniciar: ${err.message}`);
    throw err;
  }
}

function stopQueueSession(userId) {
  const session = activeSessions[userId];
  if (!session) return false;
  try { clearInterval(session.interval); } catch {}
  try { clearTimeout(session.timeout); } catch {}
  try { if (session.goDetector && session.client) session.client.removeListener('messageCreate', session.goDetector); } catch {}
  try { if (session.leaveDetector && session.client) session.client.removeListener('messageCreate', session.leaveDetector); } catch {}
  try { if (session.queueDetector && session.client) session.client.removeListener('messageCreate', session.queueDetector); } catch {}
  try { session.client.destroy(); } catch {}
  delete activeSessions[userId];
  return true;
}

function getSessionStatus(userId) {
  const session = activeSessions[userId];
  if (!session) return { active: false };
  if (session.pending) return { active: true, starting: true, elapsedSeconds: 0, remainingSeconds: 1800 };
  const elapsed = Math.floor((Date.now() - session.startTime) / 1000);
  const remaining = Math.max(0, 1800 - elapsed);
  return {
    active: true, starting: false,
    userTag: session.client?.user?.tag || "N/A",
    elapsedSeconds: elapsed, remainingSeconds: remaining,
  };
}

function isSessionActive(userId) {
  return !!activeSessions[userId];
}

module.exports = { startQueueSession, stopQueueSession, getSessionStatus, isSessionActive };
