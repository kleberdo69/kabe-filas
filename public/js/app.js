let authToken = localStorage.getItem("authToken") || "";
let username = "";
let sessionActive = false;
let logPollInterval = null;
let logCount = 0;
let hwid = localStorage.getItem("hwid") || "";

// ─── HWID Generator ─────────────────────────────────────────────

async function generateHWID() {
  if (hwid) return hwid;
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "top";
  ctx.font = "14px Arial";
  ctx.fillStyle = "#f60";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#fff";
  ctx.fillText(navigator.userAgent, 2, 2);
  ctx.fillText(navigator.language + navigator.platform, 2, 20);
  ctx.fillText(screen.width + "x" + screen.height + "x" + screen.colorDepth, 2, 38);
  const data = [...new Uint8Array(ctx.getImageData(0, 0, 256, 64).data)].slice(0, 500).join(",");
  const raw = data + "|" + navigator.userAgent + "|" + navigator.language + "|" + navigator.platform +
    "|" + navigator.hardwareConcurrency + "|" + screen.width + "x" + screen.height +
    "|" + screen.colorDepth + "|" + new Date().getTimezoneOffset();
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  hwid = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  localStorage.setItem("hwid", hwid);
  return hwid;
}

const typeOptions = {
  "1v1": [
    { value: "mobile_gel_info", label: "Mobile Gel/Inf" },
    { value: "mobile_gel_normal", label: "Mobile Gel/Normal" },
    { value: "emu_gel_info", label: "Emulador Gel/Inf" },
    { value: "emu_gel_normal", label: "Emulador Gel/Normal" },
    { value: "tatico_mobile", label: "Tatico Mobile" },
    { value: "tatico_emu", label: "Tatico Emulador" },
  ],
  "2v2": [
    { value: "tatico_mobile", label: "Tatico Mobile" },
    { value: "tatico_emu", label: "Tatico Emulador" },
    { value: "emu", label: "Emulador" },
    { value: "mobile", label: "Mobile" },
    { value: "misto_1_emu", label: "Misto 1 Emu" },
  ],
  "3v3": [
    { value: "tatico_mobile", label: "Tatico Mobile" },
    { value: "tatico_emu", label: "Tatico Emulador" },
    { value: "emu", label: "Emulador" },
    { value: "mobile", label: "Mobile" },
    { value: "misto_1_emu", label: "Misto 1 Emu" },
    { value: "misto_2_emu", label: "Misto 2 Emu" },
  ],
  "4v4": [
    { value: "tatico_mobile", label: "Tatico Mobile" },
    { value: "tatico_emu", label: "Tatico Emulador" },
    { value: "emu", label: "Emulador" },
    { value: "mobile", label: "Mobile" },
    { value: "misto_1_emu", label: "Misto 1 Emu" },
    { value: "misto_2_emu", label: "Misto 2 Emu" },
    { value: "misto_3_emu", label: "Misto 3 Emu" },
  ],
};

// ─── Background Effects ─────────────────────────────────────────

document.addEventListener("mousemove", (e) => {
  const glow = document.getElementById("mouseGlow");
  glow.style.left = e.clientX + "px";
  glow.style.top = e.clientY + "px";
});

// Sparkles
(function initSparkles() {
  const container = document.getElementById("sparkles");
  if (!container) return;
  for (let i = 0; i < 25; i++) {
    const s = document.createElement("span");
    s.style.left = Math.random() * 100 + "%";
    s.style.width = s.style.height = (1.5 + Math.random() * 2.5) + "px";
    s.style.animationDuration = (8 + Math.random() * 15) + "s";
    s.style.animationDelay = (Math.random() * -20) + "s";
    s.style.boxShadow = "0 0 " + (4 + Math.random() * 8) + "px rgba(255,255,255,0." + (2 + Math.floor(Math.random() * 4)) + ")";
    container.appendChild(s);
  }
})();

// Auth page floating embers
(function initAuthEmbers() {
  const container = document.getElementById("authEmbers");
  if (!container) return;
  for (let i = 0; i < 20; i++) {
    const e = document.createElement("span");
    e.style.left = (5 + Math.random() * 90) + "%";
    e.style.width = e.style.height = (2 + Math.random() * 4) + "px";
    e.style.animationDuration = (8 + Math.random() * 20) + "s";
    e.style.animationDelay = (Math.random() * -25) + "s";
    container.appendChild(e);
  }
})();

// Card inner particles
(function initCardParticles() {
  const container = document.getElementById("cardParticles");
  if (!container) return;
  for (let i = 0; i < 15; i++) {
    const p = document.createElement("span");
    p.style.left = (5 + Math.random() * 90) + "%";
    p.style.width = p.style.height = (1.5 + Math.random() * 1.5) + "px";
    p.style.background = ["rgba(231,76,60,", "rgba(255,255,255,"][i % 2] + (0.1 + Math.random() * 0.2) + ")";
    p.style.animationDuration = (4 + Math.random() * 8) + "s";
    p.style.animationDelay = (Math.random() * -10) + "s";
    container.appendChild(p);
  }
})();

// Animated logo icon pulse
(function initAuthLogo() {
  const icon = document.getElementById("authLogoIcon");
  if (!icon) return;
  setInterval(() => {
    icon.style.transform = "scale(" + (1 + Math.sin(Date.now() / 1000) * 0.04) + ")";
    requestAnimationFrame(() => {});
  }, 50);
})();

// Typewriter effect for auth subtitle
(function initTypewriter() {
  const el = document.getElementById("authSubtitle");
  if (!el) return;
  const text = el.textContent;
  el.textContent = "";
  let i = 0;
  function type() {
    if (i < text.length) {
      el.textContent += text[i];
      i++;
      setTimeout(type, 50 + Math.random() * 40);
    }
  }
  setTimeout(type, 800);
})();

(function initShapes() {
  const container = document.getElementById("shapes");
  const types = ["shape-sq", "shape-circ", "shape-tri"];
  for (let i = 0; i < 12; i++) {
    const s = document.createElement("div");
    const type = types[i % 3];
    s.className = type;
    s.style.left = Math.random() * 100 + "%";
    if (type === "shape-tri") {
      s.style.borderLeftWidth = (12 + Math.random() * 16) + "px";
      s.style.borderRightWidth = (12 + Math.random() * 16) + "px";
      s.style.borderBottomWidth = (20 + Math.random() * 25) + "px";
    } else {
      s.style.width = s.style.height = (15 + Math.random() * 35) + "px";
    }
    s.style.animationDuration = (25 + Math.random() * 40) + "s";
    s.style.animationDelay = (Math.random() * -40) + "s";
    container.appendChild(s);
  }
})();

(function initParticles() {
  const container = document.getElementById("particles");
  const colors = ["rgba(231,76,60,", "rgba(192,57,43,", "rgba(255,95,79,"];
  for (let i = 0; i < 50; i++) {
    const p = document.createElement("span");
    p.style.left = Math.random() * 100 + "%";
    p.style.width = p.style.height = (1 + Math.random() * 2.5) + "px";
    p.style.background = colors[i % 3] + (0.1 + Math.random() * 0.2) + ")";
    p.style.animationDuration = (15 + Math.random() * 30) + "s";
    p.style.animationDelay = (Math.random() * 25) + "s";
    container.appendChild(p);
  }
})();

// ─── API Helper ─────────────────────────────────────────────────

async function api(url, opts = {}) {
  try {
    const headers = { "Content-Type": "application/json" };
    if (authToken) headers["Authorization"] = "Bearer " + authToken;
    const res = await fetch(url, { headers, ...opts });
    const text = await res.text();
    try { return JSON.parse(text); }
    catch { return { success: false, error: "Resposta invalida do servidor" }; }
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ─── Auth ───────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {
  initAuthTabs();
  initAuthForms();

  // Check if already logged in
  if (authToken) {
    const res = await api("/api/auth/me");
    if (res.success) {
      username = res.username;
      showDashboard(res);
      return;
    }
    // Token expired/invalid
    localStorage.removeItem("authToken");
    authToken = "";
  }
  showAuth();
});

function showAuth() {
  document.getElementById("authPage").classList.remove("hidden");
  document.getElementById("app").style.display = "none";
}

function showDashboard(data) {
  document.getElementById("authPage").classList.add("hidden");
  document.getElementById("app").style.display = "flex";

  document.getElementById("userName").textContent = data.username;
  document.getElementById("userAvatar").textContent = data.username[0].toUpperCase();
  document.getElementById("userId").textContent = "Logado como @" + data.username;
  document.getElementById("statUser").textContent = data.username;

  if (data.discordToken) {
    document.getElementById("cfgToken").value = "[Token configurado]";
  }
  if (data.msgauto) document.getElementById("cfgMsg").value = data.msgauto;
  if (data.mentionauto) document.getElementById("cfgMention").value = data.mentionauto;
  if (data.confirmauto) document.getElementById("cfgConfirm").value = data.confirmauto;

  if (data.admin) {
    document.getElementById("navAdmin").style.display = "";
    document.getElementById("adminKeyGen").style.display = "";
  }

  // Immediate data load (no need to wait for poll)
  loadUserPlans();
  loadMatches();
  checkAdminStatus();
  startDashboardPoll();
  startMatchPoll();

  // Initialize dashboard functionality
  initNavigation();
  initConfig();
  initQueue();
  initKeys();
  initPlans();
  initMatches();
  initAdmin();
  initLogout();
}

function initAuthTabs() {
  document.querySelectorAll(".auth-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".auth-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.querySelectorAll(".auth-form").forEach((f) => f.classList.remove("active"));
      document.getElementById("form" + btn.dataset.auth.charAt(0).toUpperCase() + btn.dataset.auth.slice(1)).classList.add("active");
      clearAuthMsg();
    });
  });
}

function initAuthForms() {
  // Login
  document.getElementById("btnLogin").addEventListener("click", doLogin);
  document.getElementById("loginPass").addEventListener("keydown", (e) => {
    if (e.key === "Enter") doLogin();
  });

  // Register
  document.getElementById("btnRegister").addEventListener("click", doRegister);
  document.getElementById("regKey").addEventListener("keydown", (e) => {
    if (e.key === "Enter") doRegister();
  });

  // Admin toggle
  document.getElementById("regAdminToggle").addEventListener("change", (e) => {
    const showAdmin = e.target.checked;
    document.getElementById("regAdminGroup").style.display = showAdmin ? "" : "none";
    document.getElementById("regKeyGroup").style.display = showAdmin ? "none" : "";
  });
}

async function doLogin() {
  const btn = document.getElementById("btnLogin");
  const loginUser = document.getElementById("loginUser").value.trim();
  const loginPass = document.getElementById("loginPass").value;

  if (!loginUser || !loginPass) return showAuthMsg("Preencha todos os campos", "error");

  btn.classList.add("loading");
  clearAuthMsg();

  const deviceId = await generateHWID();

  const res = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: loginUser, password: loginPass, hwid: deviceId }),
  });

  btn.classList.remove("loading");

  if (res.success) {
    authToken = res.token;
    localStorage.setItem("authToken", res.token);
    username = res.username;
    showDashboard(res);
  } else {
    showAuthMsg(res.error || "Erro ao entrar", "error");
  }
}

async function doRegister() {
  const btn = document.getElementById("btnRegister");
  const regUser = document.getElementById("regUser").value.trim();
  const regPass = document.getElementById("regPass").value;
  const regPass2 = document.getElementById("regPass2").value;
  const regKey = document.getElementById("regKey").value.trim();
  const regAdminPass = document.getElementById("regAdminPass").value;
  const regIsAdmin = document.getElementById("regAdminToggle").checked;

  if (!regUser || !regPass || !regPass2) {
    return showAuthMsg("Preencha todos os campos", "error");
  }
  if (regPass !== regPass2) {
    return showAuthMsg("Senhas nao conferem", "error");
  }
  if (!regIsAdmin && !regKey) {
    return showAuthMsg("Insira uma key ou marque 'Sou admin' com a senha de admin", "error");
  }

  btn.classList.add("loading");
  clearAuthMsg();

  const deviceId = await generateHWID();
  if (regIsAdmin) {
    res = await api("/api/auth/register-admin", {
      method: "POST",
      body: JSON.stringify({ username: regUser, password: regPass, adminPassword: regAdminPass, hwid: deviceId }),
    });
  } else {
    res = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: regUser, password: regPass, key: regKey, hwid: deviceId }),
    });
  }

  btn.classList.remove("loading");

  if (res.success) {
    authToken = res.token;
    localStorage.setItem("authToken", res.token);
    username = res.username;
    showAuthMsg("Conta criada com sucesso! Entrando...", "success");
    setTimeout(() => showDashboard(res), 800);
  } else {
    showAuthMsg(res.error || "Erro ao criar conta", "error");
  }
}

function showAuthMsg(msg, type) {
  const el = document.getElementById("authMsg");
  el.textContent = msg;
  el.className = "auth-msg " + type;
}
function clearAuthMsg() {
  document.getElementById("authMsg").className = "auth-msg";
  document.getElementById("authMsg").textContent = "";
}

// ─── Dashboard Functions ────────────────────────────────────────

function initNavigation() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.querySelectorAll(".tab-content").forEach((t) => t.classList.remove("active"));
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
    });
  });
}

function initLogout() {
  document.getElementById("btnLogout").addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" });
    localStorage.removeItem("authToken");
    authToken = "";
    username = "";
    if (logPollInterval) { clearInterval(logPollInterval); logPollInterval = null; }
    if (matchPollInterval) { clearInterval(matchPollInterval); matchPollInterval = null; }
    sessionActive = false;
    showAuth();
  });
}

// ─── Config ─────────────────────────────────────────────────────

function initConfig() {
  document.getElementById("btnVerifyToken").addEventListener("click", async () => {
    const token = document.getElementById("cfgToken").value.trim();
    if (!token || token === "[Token configurado]") return showTokenStatus("Insira um token", "error");
    const res = await api("/api/verify-token", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    if (res.success) {
      showTokenStatus("Token valido! Conta: " + res.userTag, "success");
      document.getElementById("userName").textContent = res.userTag;
      document.getElementById("userAvatar").textContent = res.userTag[0].toUpperCase();
      document.getElementById("statUser").textContent = res.userTag;
    } else {
      showTokenStatus("Token invalido", "error");
    }
  });

  document.getElementById("btnSaveConfig").addEventListener("click", async () => {
    const msg = document.getElementById("cfgMsg").value.trim();
    const mention = document.getElementById("cfgMention").value.trim();
    const confirm = document.getElementById("cfgConfirm").value.trim();

    let tokenToSend;
    const tokenVal = document.getElementById("cfgToken").value.trim();
    if (tokenVal && tokenVal !== "[Token configurado]") {
      tokenToSend = tokenVal;
    }

    const body = {};
    if (tokenToSend) body.token = tokenToSend;
    body.msgauto = msg || false;
    body.mentionauto = mention ? parseInt(mention) : false;
    body.confirmauto = confirm ? parseInt(confirm) : false;

    const res = await api("/api/config", {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (res.success) {
      showConfigMsg("Configuracoes salvas com sucesso!", "success");
    } else {
      showConfigMsg(res.error || "Erro ao salvar", "error");
    }
  });
}

function showTokenStatus(msg, type) {
  const el = document.getElementById("tokenStatus");
  el.textContent = msg;
  el.className = "field-info " + type;
}
function showConfigMsg(msg, type) {
  const el = document.getElementById("configMsg");
  el.textContent = msg;
  el.className = "msg " + type;
  setTimeout(() => { el.textContent = ""; el.className = "msg"; }, 5000);
}

// ─── Queue ──────────────────────────────────────────────────────

function initQueue() {
  const formatSelect = document.getElementById("queueFormat");
  const typeSelect = document.getElementById("queueType");

  formatSelect.addEventListener("change", () => {
    const format = formatSelect.value;
    typeSelect.innerHTML = '<option value="">Selecione...</option>';
    if (typeOptions[format]) {
      typeOptions[format].forEach((opt) => {
        const option = document.createElement("option");
        option.value = opt.value;
        option.textContent = opt.label;
        typeSelect.appendChild(option);
      });
      typeSelect.disabled = false;
    } else {
      typeSelect.disabled = true;
    }
  });

  document.getElementById("btnStartQueue").addEventListener("click", async () => {
    const format = formatSelect.value;
    const type = typeSelect.value;
    const value = document.getElementById("queueValue").value.trim();

    if (!format) return showQueueStatus("Selecione o formato", "error");
    if (!type) return showQueueStatus("Selecione o tipo", "error");
    if (!value) return showQueueStatus("Digite o valor", "error");

    document.getElementById("btnStartQueue").disabled = true;
    showQueueStatus("Iniciando sistema de filas...", "success");
    addLog("Iniciando sessao de filas...");

    const res = await api("/api/start-queue", {
      method: "POST",
      body: JSON.stringify({ format, type, value }),
    });

    if (res.success) {
      sessionActive = true;
      showQueueStatus(res.message || "Sessao iniciada!", "success");
      addLog("Sessao iniciada com sucesso!");
      startLogPolling();
    } else {
      document.getElementById("btnStartQueue").disabled = false;
      showQueueStatus(res.error || "Erro ao iniciar", "error");
      addLog("Erro: " + (res.error || "Falha ao iniciar"));
    }
  });

  document.getElementById("btnStopQueue").addEventListener("click", async () => {
    const res = await api("/api/stop-queue", { method: "POST" });
    if (res.success) {
      sessionActive = false;
      document.getElementById("btnStartQueue").disabled = false;
      showQueueStatus("Sessao encerrada", "success");
      addLog("Sessao encerrada pelo usuario");
      if (logPollInterval) { clearInterval(logPollInterval); logPollInterval = null; }
    }
  });

  document.getElementById("queueValue").addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("btnStartQueue").click();
  });
}

function showQueueStatus(msg, type) {
  const el = document.getElementById("queueStatus");
  el.innerHTML = '<div class="status-line" style="color: ' +
    (type === "error" ? "var(--danger)" : type === "success" ? "var(--success)" : "var(--text-secondary)") +
    '">' + msg + '</div>';
}

// ─── Logs ───────────────────────────────────────────────────────

function addLog(msg) {
  const logBox = document.getElementById("logBox");
  const time = new Date().toLocaleTimeString("pt-BR");

  const types = [
    { key: "[FILA]",     type: "fila",    badge: "FILA",     icon: "&#9654;" },
    { key: "[GO]",       type: "go",      badge: "GO",       icon: "&#9989;" },
    { key: "[PARTIDA]",  type: "msg",     badge: "PARTIDA",  icon: "&#128228;" },
    { key: "[MSG]",      type: "msg",     badge: "MSG",      icon: "&#128228;" },
    { key: "[SCAN]",     type: "scan",    badge: "SCAN",     icon: "&#128269;" },
    { key: "[FALLBACK]", type: "scan",    badge: "FALLBACK", icon: "&#128269;" },
    { key: "[ERR]",      type: "err",     badge: "ERRO",     icon: "&#10060;" },
    { key: "[DEBUG]",    type: "debug",   badge: "DEBUG",    icon: "&#9888;" },
  ];

  let type = "info", badge = "INFO", icon = "&#9679;", text = msg;
  for (const p of types) {
    if (msg.startsWith(p.key)) { type = p.type; badge = p.badge; icon = p.icon; text = msg.slice(p.key.length).trim(); break; }
  }

  let linkHtml = "";
  if (type === "go") {
    text = text.replace(/(https:\/\/discord\.com\/channels\/\S+)/g, (m) => {
      linkHtml = '<span class="log-link" onclick="window.open(\'' + m + '\',\'discordWindow\')"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg> Abrir</span>';
      return '';
    });
  } else {
    text = text.replace(/\s*https:\/\/discord\.com\/channels\/\S+/g, '');
  }

  let guildHtml = "", chanHtml = "", descHtml = "";
  const gSlash = text.match(/^(.+?)\s*\/\s*(#\S+)/);
  if (gSlash) {
    guildHtml = '<span class="log-guild">' + gSlash[1] + '</span>';
    chanHtml = ' <span class="log-chan">' + gSlash[2] + '</span>';
    descHtml = gSlash[0].length < text.length ? ' <span class="log-desc">' + text.slice(gSlash[0].length).trim() + '</span>' : '';
  } else {
    const gParen = text.match(/^(.*?)\s*\(([^)]{1,30})\)\s*(.*)/);
    if (gParen) {
      guildHtml = '<span class="log-guild">' + gParen[2] + '</span>';
      const chP = gParen[1].match(/(#\S+)/);
      if (chP) {
        chanHtml = ' <span class="log-chan">' + chP[1] + '</span>';
        descHtml = ' <span class="log-desc">' + gParen[1].replace(/#\S+/, '').trim() + ' ' + gParen[3] + '</span>';
      } else {
        descHtml = ' <span class="log-desc">' + gParen[1] + ' ' + gParen[3] + '</span>';
      }
    } else {
      text = text.replace(/(#\S+)/g, '<span class="log-chan">$1</span>');
      descHtml = ' <span class="log-desc">' + text + '</span>';
    }
  }

  const entry = document.createElement("div");
  entry.className = "log-entry log-" + type;
  entry.innerHTML = '<span class="log-badge badge-' + type + '">' + icon + ' ' + badge + '</span>' +
    '<span class="log-body">' +
    '<span class="log-time">' + time + '</span>' +
    guildHtml + chanHtml + descHtml + linkHtml +
    '</span>';
  if (logBox.querySelector(".log-empty")) logBox.innerHTML = "";
  logBox.appendChild(entry);
  logBox.scrollTop = logBox.scrollHeight;
  logCount++;
  document.getElementById("logCounter").textContent = logCount + " eventos";
}

function startLogPolling() {
  let lastLogCount = 0;
  if (logPollInterval) clearInterval(logPollInterval);
  logPollInterval = setInterval(async () => {
    const [statusRes, logsRes] = await Promise.all([
      api("/api/status"),
      api("/api/logs"),
    ]);
    if (statusRes.success) {
      updateDashboard(statusRes);
      if (!statusRes.active && statusRes.active === false && statusRes.starting === undefined) {
        sessionActive = false;
        document.getElementById("btnStartQueue").disabled = false;
        showQueueStatus("Sessao finalizada", "success");
        addLog("Sessao finalizada");
        if (logPollInterval) { clearInterval(logPollInterval); logPollInterval = null; }
      }
    }
    if (logsRes.success && logsRes.logs.length > lastLogCount) {
      for (let i = lastLogCount; i < logsRes.logs.length; i++) addLog(logsRes.logs[i]);
      lastLogCount = logsRes.logs.length;
    }
  }, 2000);
}

function startDashboardPoll() {
  setInterval(async () => {
    const [statusRes, plansRes, matchRes] = await Promise.all([
      api("/api/status"),
      api("/api/plans"),
      api("/api/matches"),
    ]);
    if (statusRes.success) updateDashboard(statusRes);
    if (plansRes.success) updatePlansDashboard(plansRes.plans);
    if (matchRes.success) updateMatchBadge(matchRes.matches || []);
  }, 5000);
}

function updateMatchBadge(matches) {
  const badge = document.getElementById("matchBadge");
  if (!badge) return;
  if (matches.length > 0) { badge.style.display = ""; badge.textContent = matches.length; }
  else { badge.style.display = "none"; }
}

let matchPollInterval = null;
function startMatchPoll() {
  if (matchPollInterval) clearInterval(matchPollInterval);
  matchPollInterval = setInterval(async () => {
    const res = await api("/api/matches");
    if (!res.success) return;
    updateMatchBadge(res.matches || []);
    // Auto-update match list if tab is visible
    const matchTab = document.getElementById("tab-matches");
    if (matchTab && matchTab.classList.contains("active")) {
      loadMatches();
    }
  }, 3000);
}

function updateDashboard(status) {
  const dot = document.getElementById("statusDot");
  const hdr = document.getElementById("headerStatus");

  if (status.starting) {
    document.getElementById("statStatus").textContent = "Iniciando...";
    document.getElementById("statStatus").style.color = "var(--accent)";
    document.getElementById("statUptime").textContent = "00:00";
    dot.className = "badge-dot starting";
    hdr.textContent = "Iniciando...";
  } else if (status.active) {
    document.getElementById("statStatus").textContent = "Ativo";
    document.getElementById("statStatus").style.color = "var(--success)";
    const mins = Math.floor(status.remainingSeconds / 60);
    const secs = status.remainingSeconds % 60;
    document.getElementById("statUptime").textContent = String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
    dot.className = "badge-dot active";
    hdr.textContent = "Ativo";
  } else {
    document.getElementById("statStatus").textContent = "Inativo";
    document.getElementById("statStatus").style.color = "var(--text-muted)";
    document.getElementById("statUptime").textContent = "--:--";
    dot.className = "badge-dot";
    hdr.textContent = "Inativo";
  }
}

function updatePlansDashboard(plans) {
  let activeCount = 0;
  if (plans) {
    for (const f of ["1v1", "2v2", "3v3", "4v4"]) {
      if (plans[f]?.active) activeCount++;
    }
  }
  document.getElementById("statPlans").textContent = activeCount;
}

// ─── Matches (Partidas) ─────────────────────────────────────────

function initMatches() {
  document.querySelector(".nav-btn[data-tab='matches']").addEventListener("click", loadMatches);
  document.getElementById("btnClearMatches").addEventListener("click", async () => {
    await api("/api/clear-matches", { method: "POST" });
    loadMatches();
  });
}

async function loadMatches() {
  const res = await api("/api/matches");
  if (!res.success) return;
  const box = document.getElementById("matchBox");
  const empty = document.getElementById("matchEmpty");
  const count = document.getElementById("matchCounter");
  const badge = document.getElementById("matchBadge");
  const matches = res.matches || [];

  count.textContent = matches.length + " partida" + (matches.length !== 1 ? "s" : "");

  if (badge) {
    if (matches.length > 0) { badge.style.display = ""; badge.textContent = matches.length; }
    else { badge.style.display = "none"; }
  }

  if (matches.length === 0) {
    box.innerHTML = empty.outerHTML;
    return;
  }

  box.innerHTML = "";
  // Mostrar da mais recente para a mais antiga
  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i];
    const entry = document.createElement("div");
    entry.className = "log-entry log-go";
    const time = new Date(m.time).toLocaleString("pt-BR");
    entry.innerHTML =
      '<span class="log-badge badge-go">&#9989; GO</span>' +
      '<span class="log-body">' +
      '<span class="log-time">' + time + '</span>' +
      '<span class="log-guild">' + (m.guild || "?") + '</span>' +
      ' <span class="log-chan">' + (m.channel || "?") + '</span>' +
      ' <span class="log-desc">' + (m.msg || "") + '</span>' +
      (m.url ? ' <span class="log-link" onclick="window.open(\'' + m.url + '\',\'discordWindow\')"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg> Abrir</span>' : "") +
      '</span>';
    box.appendChild(entry);
  }
}

// ─── Plans ──────────────────────────────────────────────────────

function initPlans() {
  document.querySelector(".nav-btn[data-tab='plans']").addEventListener("click", loadUserPlans);
}

async function loadUserPlans() {
  const res = await api("/api/plans");
  if (res.success) renderPlans(res.plans);
}

function renderPlans(plans) {
  const grid = document.getElementById("plansGrid");
  grid.querySelectorAll(".plan-card").forEach((card) => {
    const format = card.dataset.format;
    const plan = plans[format];
    const statusEl = card.querySelector(".plan-status");
    if (plan?.active) {
      const expireDate = new Date(plan.expiresAt);
      statusEl.innerHTML = '<div class="plan-status active">Ativo</div><div class="plan-expiry">Expira ' +
        expireDate.toLocaleDateString("pt-BR") + " " + expireDate.toLocaleTimeString("pt-BR") + "</div>";
    } else {
      statusEl.innerHTML = '<div class="plan-status inactive">Inativo</div>';
    }
  });
}

// ─── Keys ───────────────────────────────────────────────────────

function initKeys() {
  document.getElementById("btnRedeemKey").addEventListener("click", async () => {
    const key = document.getElementById("keyInput").value.trim();
    if (!key) return showKeyMsg("Insira uma key", "error");
    const res = await api("/api/redeem-key", {
      method: "POST",
      body: JSON.stringify({ key }),
    });
    if (res.success) {
      showKeyMsg("Key resgatada! " + res.dias + " dias adicionados ao formato " + res.formato, "success");
      document.getElementById("keyInput").value = "";
      loadUserPlans();
    } else {
      showKeyMsg(res.error || "Erro ao resgatar key", "error");
    }
  });
  document.getElementById("keyInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("btnRedeemKey").click();
  });
}

function showKeyMsg(msg, type) {
  const el = document.getElementById("keyMsg");
  el.textContent = msg;
  el.className = "msg " + type;
  setTimeout(() => { el.textContent = ""; el.className = "msg"; }, 5000);
}

// ─── Admin ──────────────────────────────────────────────────────

async function checkAdminStatus() {
  const res = await api("/api/check-admin");
  if (res.success && res.admin) {
    document.getElementById("navAdmin").style.display = "";
    document.getElementById("adminKeyGen").style.display = "";
  }
}

function initAdmin() {
  document.getElementById("btnSetAdmin").addEventListener("click", async () => {
    const password = document.getElementById("adminPassword").value.trim();
    if (!password) return showAdminMsg("Digite a senha de admin", "error");
    const res = await api("/api/set-admin", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    if (res.success) {
      showAdminMsg("Admin ativado!", "success");
      document.getElementById("adminPassword").value = "";
      checkAdminStatus();
    } else {
      showAdminMsg(res.error || "Erro", "error");
    }
  });

  document.getElementById("btnGenerateKeys").addEventListener("click", async () => {
    const formato = document.getElementById("genFormat").value;
    const tipo = document.getElementById("genType").value;
    const quantidade = parseInt(document.getElementById("genQtd").value) || 1;
    const quantidade_keys = parseInt(document.getElementById("genQtdKeys").value) || 1;

    const res = await api("/api/generate-keys", {
      method: "POST",
      body: JSON.stringify({ formato, tipo, quantidade, quantidade_keys }),
    });

    if (res.success) {
      const out = document.getElementById("genOutput");
      out.style.display = "";
      out.innerHTML = res.generated.map(k =>
        '<div class="log-entry"><strong>' + k.code + '</strong> | ' + k.formato + " | " + k.tipo + " | " + k.dias + " dias</div>"
      ).join("");
      showGenMsg(res.generated.length + " key(s) geradas!", "success");
    } else {
      showGenMsg(res.error || "Erro ao gerar keys", "error");
    }
  });
}

function showAdminMsg(msg, type) {
  const el = document.getElementById("adminMsg");
  el.textContent = msg;
  el.className = "msg " + type;
  setTimeout(() => { el.textContent = ""; el.className = "msg"; }, 5000);
}
function showGenMsg(msg, type) {
  const el = document.getElementById("genMsg");
  el.textContent = msg;
  el.className = "msg " + type;
  setTimeout(() => { el.textContent = ""; el.className = "msg"; }, 5000);
}
