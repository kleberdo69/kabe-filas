const express = require("express");
const path = require("path");
const fs = require("fs");
const { us, ks, lg } = require("./services/database");
const { hashPassword, verifyPassword, createSession, getSession, removeSession } = require("./services/auth");
const {
  startQueueSession,
  stopQueueSession,
  getSessionStatus,
} = require("./services/queueManager");
const { Client } = require("discord.js-selfbot-v13");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const app = express();
const PORT = process.env.PORT || 3000;
const ADMINS_FILE = path.join(DATA_DIR, "admins.json");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "kabe2024";

const sessionLogs = {};
const matchesLog = {}; // username -> [{ time, guild, channel, channelId, url, msg }]

function getAdmins() {
  try { return JSON.parse(fs.readFileSync(ADMINS_FILE, "utf8")); }
  catch { return []; }
}
function saveAdmins(list) {
  fs.writeFileSync(ADMINS_FILE, JSON.stringify(list, null, 2), "utf8");
}
function isAdmin(username) {
  return getAdmins().includes(username);
}

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Auth middleware
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, error: "Nao autenticado" });
  }
  const session = getSession(header.slice(7));
  if (!session) {
    return res.status(401).json({ success: false, error: "Sessao invalida ou expirada" });
  }
  req.username = session.username;
  next();
}

// ─── Auth Routes ───────────────────────────────────────────────

app.post("/api/auth/register-admin", async (req, res) => {
  try {
    const { username, password, adminPassword, hwid } = req.body;
    if (!username || !password) {
      return res.json({ success: false, error: "Preencha todos os campos" });
    }
    if (adminPassword !== ADMIN_PASSWORD) {
      return res.json({ success: false, error: "Senha de admin incorreta" });
    }
    if (username.length < 3 || username.length > 20 || !/^[a-zA-Z0-9_]+$/.test(username)) {
      return res.json({ success: false, error: "Usuario: 3-20 caracteres, apenas letras, numeros e _" });
    }
    if (password.length < 4) {
      return res.json({ success: false, error: "Senha deve ter no minimo 4 caracteres" });
    }
    if (us.get(username)) {
      return res.json({ success: false, error: "Nome de usuario ja existe" });
    }

    const now = Date.now();
    const farFuture = now + 3650 * 24 * 60 * 60 * 1000; // 10 years
    us.set(username, {
      discordToken: null,
      msgauto: "",
      mentionauto: false,
      confirmauto: false,
      plans: { "1v1": farFuture, "2v2": farFuture, "3v3": farFuture, "4v4": farFuture },
      passwordHash: hashPassword(password),
      createdAt: now,
      hwid: hwid || null,
    });

    const admins = getAdmins();
    if (!admins.includes(username)) {
      admins.push(username);
      saveAdmins(admins);
    }

    const token = createSession(username);
    res.json({
      success: true,
      token,
      username,
      message: "Conta admin criada! Todos os planos ativos.",
    });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, password, key, hwid } = req.body;
    if (!username || !password || !key) {
      return res.json({ success: false, error: "Preencha todos os campos" });
    }
    if (username.length < 3 || username.length > 20 || !/^[a-zA-Z0-9_]+$/.test(username)) {
      return res.json({ success: false, error: "Usuario: 3-20 caracteres, apenas letras, numeros e _" });
    }
    if (password.length < 4) {
      return res.json({ success: false, error: "Senha deve ter no minimo 4 caracteres" });
    }

    // Check if account exists
    if (us.get(username)) {
      return res.json({ success: false, error: "Nome de usuario ja existe" });
    }

    // Validate key
    const keyData = ks.get(`key_${key.toUpperCase()}`);
    if (!keyData) {
      return res.json({ success: false, error: "Key invalida ou ja usada" });
    }

    // Create account
    const now = Date.now();
    const addMs = (keyData.dias || 0) * 24 * 60 * 60 * 1000;
    const expire = now + addMs;

    us.set(username, {
      discordToken: null,
      msgauto: "",
      mentionauto: false,
      confirmauto: false,
      plans: { [keyData.formato]: expire },
      passwordHash: hashPassword(password),
      createdAt: now,
      hwid: hwid || null,
    });

    // Redeem key
    ks.delete(`key_${key.toUpperCase()}`);

    // Auto-login
    const token = createSession(username);

    res.json({
      success: true,
      token,
      username,
      message: `Conta criada! ${keyData.dias} dias em ${keyData.formato}`,
    });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password, hwid } = req.body;
    if (!username || !password) {
      return res.json({ success: false, error: "Preencha todos os campos" });
    }

    const user = us.get(username);
    if (!user || !user.passwordHash) {
      return res.json({ success: false, error: "Usuario ou senha incorretos" });
    }

    if (!verifyPassword(password, user.passwordHash)) {
      return res.json({ success: false, error: "Usuario ou senha incorretos" });
    }

    // HWID check
    if (hwid) {
      if (user.hwid && user.hwid !== hwid) {
        return res.json({ success: false, error: "Esta conta ja esta vinculada a outro dispositivo" });
      }
      // First login from this device — bind HWID
      if (!user.hwid) {
        us.set(username, { ...user, hwid });
      }
    }

    const token = createSession(username);
    const plans = getPlansData(username);

    res.json({
      success: true,
      token,
      username,
      discordToken: user.discordToken || "",
      msgauto: user.msgauto || "",
      mentionauto: user.mentionauto || false,
      confirmauto: user.confirmauto || false,
      plans,
    });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

app.post("/api/auth/logout", (req, res) => {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    removeSession(header.slice(7));
  }
  res.json({ success: true });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  const user = us.get(req.username);
  if (!user) return res.json({ success: false, error: "Usuario nao encontrado" });

  res.json({
    success: true,
    username: req.username,
    discordToken: !!(user.discordToken),
    msgauto: user.msgauto || "",
    mentionauto: user.mentionauto || false,
    confirmauto: user.confirmauto || false,
    plans: getPlansData(req.username),
    admin: isAdmin(req.username),
  });
});

function getPlansData(username) {
  const user = us.get(username);
  if (!user) return {};
  const formats = ["1v1", "2v2", "3v3", "4v4"];
  const plans = {};
  const now = Date.now();
  for (const f of formats) {
    const expire = user.plans?.[f];
    if (expire && expire > now) {
      plans[f] = { active: true, expiresAt: expire, expiresIn: Math.floor((expire - now) / 1000) };
    } else {
      plans[f] = { active: false };
    }
  }
  return plans;
}

// ─── Protected Routes ──────────────────────────────────────────

app.post("/api/verify-token", requireAuth, async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) return res.json({ success: false, error: "Token nao fornecido" });
    const self = new Client({ checkUpdate: false });
    await self.login(token);
    const userTag = self.user.tag;
    const userId = self.user.id;
    await self.destroy();

    // Save discord token
    const user = us.get(req.username) || {};
    us.set(req.username, { ...user, discordToken: token, discordTag: userTag, discordId: userId });

    res.json({ success: true, userTag, userId });
  } catch {
    res.json({ success: false, error: "Token invalido" });
  }
});

app.post("/api/config", requireAuth, async (req, res) => {
  try {
    const { msgauto, mentionauto, confirmauto } = req.body;
    const user = us.get(req.username) || {};
    const updates = {};
    if (msgauto !== undefined) updates.msgauto = msgauto;
    if (mentionauto !== undefined) updates.mentionauto = mentionauto;
    if (confirmauto !== undefined) updates.confirmauto = confirmauto;
    us.set(req.username, { ...user, ...updates });
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

app.get("/api/config", requireAuth, (req, res) => {
  const user = us.get(req.username) || {};
  res.json({
    success: true,
    config: {
      token: user.discordToken || "",
      msgauto: user.msgauto || "",
      mentionauto: user.mentionauto || false,
      confirmauto: user.confirmauto || false,
    },
  });
});

app.get("/api/plans", requireAuth, (req, res) => {
  res.json({ success: true, plans: getPlansData(req.username) });
});

app.post("/api/redeem-key", requireAuth, async (req, res) => {
  try {
    const { key } = req.body;
    if (!key) return res.json({ success: false, error: "Key nao fornecida" });

    const keyData = ks.get(`key_${key.toUpperCase()}`);
    if (!keyData) return res.json({ success: false, error: "Key invalida ou ja usada" });

    const user = us.get(req.username) || {};
    const now = Date.now();
    const addMs = (keyData.dias || 0) * 24 * 60 * 60 * 1000;
    const formato = keyData.formato;

    const currentPlans = user.plans || {};
    let expire = currentPlans[formato] || 0;
    expire = expire < now ? now + addMs : expire + addMs;

    us.set(req.username, { ...user, plans: { ...currentPlans, [formato]: expire } });
    ks.delete(`key_${key.toUpperCase()}`);

    res.json({ success: true, formato, dias: keyData.dias });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

app.post("/api/start-queue", requireAuth, async (req, res) => {
  try {
    const { format, type, value } = req.body;
    if (!format || !type || value === undefined) {
      return res.json({ success: false, error: "Dados incompletos" });
    }

    const user = us.get(req.username);
    if (!user?.discordToken) {
      return res.json({ success: false, error: "Configure seu token do Discord primeiro" });
    }

    const plans = user.plans || {};
    const expire = plans[format];
    if (!expire || expire < Date.now()) {
      return res.json({ success: false, error: `Plano ${format} inativo ou expirado` });
    }

    const valor = Number(parseFloat(value.toString().replace(",", ".")).toFixed(2));
    if (isNaN(valor) || valor <= 0) {
      return res.json({ success: false, error: "Valor invalido" });
    }

    sessionLogs[req.username] = [];
    if (!matchesLog[req.username]) matchesLog[req.username] = [];
    const onLog = (msg) => {
      sessionLogs[req.username].push(msg);
      if (sessionLogs[req.username].length > 200) sessionLogs[req.username].shift();
      // Capture GO matches
      if (msg.startsWith("[GO]")) {
        const urlMatch = msg.match(/(https:\/\/discord\.com\/channels\/\S+)/);
        const guildMatch = msg.match(/\(([^)]+)\)/);
        const chanMatch = msg.match(/#(\S+)/);
        matchesLog[req.username].push({
          time: Date.now(),
          guild: guildMatch ? guildMatch[1] : "?",
          channel: chanMatch ? "#" + chanMatch[1] : "?",
          channelId: urlMatch ? urlMatch[1].split("/").pop() : "",
          guildId: urlMatch ? urlMatch[1].split("/")[4] : "",
          url: urlMatch ? urlMatch[1] : "",
          msg: msg.replace(/\[GO\]\s*/, "").replace(/\s*https:\/\/discord\.com\/channels\/\S+\s*/, "").trim(),
        });
        if (matchesLog[req.username].length > 100) matchesLog[req.username].shift();
      }
    };

    res.json({ success: true, message: "Iniciando sistema de filas..." });

    startQueueSession(req.username, format, type, valor, {
      token: user.discordToken,
      msgauto: user.msgauto || "",
      mentionauto: user.mentionauto || false,
      confirmauto: user.confirmauto || false,
    }, onLog).catch((err) => {
      onLog(`Erro: ${err.message}`);
    });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

app.post("/api/stop-queue", requireAuth, (req, res) => {
  const stopped = stopQueueSession(req.username);
  res.json({ success: stopped, message: stopped ? "Sessao encerrada" : "Nenhuma sessao ativa" });
});

app.get("/api/status", requireAuth, (req, res) => {
  const status = getSessionStatus(req.username);
  res.json({ success: true, ...status });
});

app.get("/api/logs", requireAuth, (req, res) => {
  res.json({ success: true, logs: sessionLogs[req.username] || [] });
});

app.get("/api/matches", requireAuth, (req, res) => {
  res.json({ success: true, matches: matchesLog[req.username] || [] });
});

app.post("/api/clear-matches", requireAuth, (req, res) => {
  matchesLog[req.username] = [];
  res.json({ success: true });
});

app.post("/api/set-admin", requireAuth, (req, res) => {
  const { password } = req.body;
  if (password !== ADMIN_PASSWORD) {
    return res.json({ success: false, error: "Senha de admin incorreta" });
  }
  const admins = getAdmins();
  if (!admins.includes(req.username)) {
    admins.push(req.username);
    saveAdmins(admins);
  }
  res.json({ success: true, message: "Admin ativado!" });
});

app.get("/api/check-admin", requireAuth, (req, res) => {
  res.json({ success: true, admin: isAdmin(req.username) });
});

app.post("/api/generate-keys", requireAuth, async (req, res) => {
  try {
    if (!isAdmin(req.username)) {
      return res.json({ success: false, error: "Apenas admins podem gerar keys" });
    }
    const { formato, tipo, quantidade, quantidade_keys } = req.body;
    const diasMap = { diario: 1, semanal: 7, mensal: 30 };
    const diasBase = diasMap[tipo] || 1;
    const dias = diasBase * (quantidade || 1);
    const qtd = quantidade_keys || 1;

    const generated = [];
    for (let i = 0; i < qtd; i++) {
      const code = Array.from({ length: 12 }, () =>
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 36)]
      ).join("");
      await ks.set(`key_${code}`, { formato, tipo, dias });
      generated.push({ code, formato, tipo, dias });
    }
    res.json({ success: true, generated });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Erro no servidor:", err);
  res.status(500).json({ success: false, error: err.message || "Erro interno" });
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
