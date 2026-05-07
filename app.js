const state = {
  data: null,
  chartMode: "six",
  activeSection: "overview",
  sceneStarted: false,
  landingSceneStarted: false,
  scene: null
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const monthFormatter = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric" });
$("#monthLabel").textContent = monthFormatter.format(new Date());

const savedTheme = localStorage.getItem("nexo-theme");
if (savedTheme === "dark") {
  document.body.classList.add("dark");
}

window.addEventListener("load", () => {
  window.setTimeout(() => {
    $("#preloader")?.classList.add("done");
  }, 760);
});

function currency() {
  return state.data?.user?.profile?.currency || "USD";
}

function money(value) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: currency(),
    maximumFractionDigits: currency() === "COP" ? 0 : 2
  }).format(Number(value || 0));
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "No se pudo completar la solicitud");
  }
  return payload;
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function setAuthTab(mode) {
  const isLogin = mode === "login";
  $("#loginTab").classList.toggle("active", isLogin);
  $("#registerTab").classList.toggle("active", !isLogin);
  $("#loginForm").classList.toggle("active", isLogin);
  $("#registerForm").classList.toggle("active", !isLogin);
}

function showLanding() {
  $("#landingView").classList.remove("hidden");
  $("#authView").classList.add("hidden");
  $("#dashboardView").classList.add("hidden");
  window.requestAnimationFrame(initLandingScene);
}

function showAuth() {
  $("#landingView").classList.add("hidden");
  $("#authView").classList.remove("hidden");
  $("#dashboardView").classList.add("hidden");
}

function showDashboard() {
  $("#landingView").classList.add("hidden");
  $("#authView").classList.add("hidden");
  $("#dashboardView").classList.remove("hidden");
  renderDashboard();
  window.requestAnimationFrame(initWealthScene);
}

function setSection(section) {
  state.activeSection = section;
  $$(".side-nav a").forEach((item) => item.classList.toggle("active", item.dataset.section === section));
  $$(".content-section").forEach((item) => item.classList.toggle("active", item.id === section));
  $(".sidebar").classList.remove("open");
}

function requireProfileFlow() {
  const completed = Boolean(state.data?.user?.profile_completed);
  $("#setupBanner").classList.toggle("hidden", completed);
  if (!completed) {
    setSection("profile");
  }
}

function renderDashboard() {
  if (!state.data) return;
  const { user, summary, transactions, subscriptions, assets, budgets } = state.data;
  const profile = user.profile || {};

  $("#userEmail").textContent = user.email;
  $("#welcomeTitle").textContent = `Hola, ${user.name}, vamos a ordenar tu dinero`;
  $("#totalBalance").textContent = money(summary.total_balance);
  $("#monthlySummary").textContent = `${money(summary.available)} disponibles despues de gastos, pagos e ingresos extra.`;
  $("#incomeMetric").textContent = money(summary.income);
  $("#spendingMetric").textContent = money(summary.spending);
  $("#subscriptionMetric").textContent = money(summary.subscription_total);
  $("#subscriptionCount").textContent = `${subscriptions.length} registradas`;
  $("#assetMetric").textContent = money(summary.asset_total);
  $("#savingsRate").textContent = `${summary.savings_rate}%`;
  $(".balance-ring").style.setProperty("--rate", `${summary.savings_rate}%`);

  fillProfileForm(profile);
  renderCashflow(summary.cashflow || []);
  renderCategories(summary.categories || {});
  renderTransactions(transactions || []);
  renderBudgets(budgets || []);
  renderSubscriptions(subscriptions || []);
  renderAssets(assets || []);
  renderInsights(summary, profile);
  renderAssetRadar(assets || []);
  seedChats();
  requireProfileFlow();
}

function fillProfileForm(profile) {
  const form = $("#profileForm");
  if (!form || form.dataset.filled === "true") return;
  Object.entries(profile || {}).forEach(([key, value]) => {
    const field = form.elements[key];
    if (field) field.value = value ?? "";
  });
  form.dataset.filled = "true";
}

function renderCashflow(cashflow) {
  const data = state.chartMode === "three" ? cashflow.slice(-3) : cashflow;
  const max = Math.max(1, ...data.flatMap((item) => [item.income, item.expense]));
  $("#cashflowChart").style.gridTemplateColumns = `repeat(${Math.max(data.length, 1)}, 1fr)`;
  $("#cashflowChart").innerHTML = data.map((item) => {
    const incomeHeight = Math.round((item.income / max) * 210);
    const expenseHeight = Math.round((item.expense / max) * 210);
    return `
      <div class="bar-group" title="${item.month}">
        <span class="bar" style="height:${incomeHeight}px"></span>
        <span class="bar expense" style="height:${expenseHeight}px"></span>
        <span class="bar-label">${item.month}</span>
      </div>
    `;
  }).join("");
}

function renderCategories(categories) {
  const entries = Object.entries(categories).filter(([, value]) => Number(value) > 0);
  const palette = ["#1f8a5b", "#ec715d", "#d6a441", "#7562d6", "#1f8a83", "#577c8d"];
  const total = entries.reduce((sum, [, value]) => sum + Number(value), 0);

  if (!entries.length) {
    $("#categoryDonut").style.background = "conic-gradient(#dce3d4 0 100%)";
    $("#categoryLegend").innerHTML = `<li><span>Sin gastos registrados</span><strong>0%</strong></li>`;
    return;
  }

  let cursor = 0;
  const stops = entries.map(([name, value], index) => {
    const percent = (Number(value) / total) * 100;
    const start = cursor;
    cursor += percent;
    return `${palette[index % palette.length]} ${start}% ${cursor}%`;
  }).join(", ");

  $("#categoryDonut").style.background = `conic-gradient(${stops})`;
  $("#categoryLegend").innerHTML = entries.map(([name, value], index) => {
    const percent = Math.round((Number(value) / total) * 100);
    return `
      <li>
        <span><i class="legend-key" style="background:${palette[index % palette.length]}"></i>${name}</span>
        <strong>${percent}%</strong>
      </li>
    `;
  }).join("");
}

function renderTransactions(transactions) {
  if (!transactions.length) {
    $("#transactionList").innerHTML = `<div class="transaction-item"><span>No hay movimientos todavia.</span></div>`;
    return;
  }
  $("#transactionList").innerHTML = transactions.slice(0, 8).map((item) => {
    const positive = item.kind === "income";
    return `
      <div class="transaction-item">
        <div>
          <strong>${item.title}</strong>
          <span>${item.category} · ${item.date}</span>
        </div>
        <strong class="amount ${positive ? "positive" : "negative"}">${positive ? "+" : "-"}${money(item.amount)}</strong>
        <button class="row-action" type="button" data-delete="transactions" data-id="${item.id}">Eliminar</button>
      </div>
    `;
  }).join("");
}

function renderBudgets(budgets) {
  if (!budgets.length) {
    $("#budgetList").innerHTML = `<div class="budget-row"><strong>Sin presupuesto</strong><span>Agrega una categoria para empezar.</span><span>${money(0)}</span></div>`;
    return;
  }
  $("#budgetList").innerHTML = budgets.map((item) => {
    const progress = Math.round((Number(item.spent) / Math.max(Number(item.planned), 1)) * 100);
    const visible = Math.min(100, progress);
    const statusClass = progress > 100 ? "danger" : progress > 82 ? "warning" : "";
    return `
      <div class="budget-row">
        <strong>${item.category}</strong>
        <div class="progress-track ${statusClass}">
          <span style="width:${visible}%"></span>
        </div>
        <span>${money(item.spent)} / ${money(item.planned)}</span>
        <button class="row-action" type="button" data-delete="budgets" data-id="${item.id}">Eliminar</button>
      </div>
    `;
  }).join("");
}

function renderSubscriptions(subscriptions) {
  if (!subscriptions.length) {
    $("#subscriptionBoard").innerHTML = `<article class="subscription-card"><strong>Sin suscripciones</strong><span>Agrega pagos recurrentes para no perderlos de vista.</span></article>`;
    return;
  }
  $("#subscriptionBoard").innerHTML = subscriptions.map((item) => `
    <article class="subscription-card">
      <div class="subscription-top">
        <span class="service-icon">${item.name.slice(0, 1).toUpperCase()}</span>
        <strong>${money(item.amount)}</strong>
      </div>
      <div>
        <strong>${item.name}</strong>
        <span>Pago: dia ${item.billing_day}</span>
        <span>Estado: ${item.status}</span>
      </div>
      <div class="card-actions">
        <button type="button" data-subscription="${item.name}">Analizar gasto</button>
        <button class="row-action" type="button" data-delete="subscriptions" data-id="${item.id}">Eliminar</button>
      </div>
    </article>
  `).join("");
}

function renderAssets(assets) {
  if (!assets.length) {
    $("#assetTable").innerHTML = `<div class="asset-row"><strong>Sin activos</strong><span>Registra efectivo, inversiones o propiedades.</span><span>${money(0)}</span></div>`;
    return;
  }
  $("#assetTable").innerHTML = assets.map((item) => `
    <div class="asset-row">
      <div>
        <strong>${item.name}</strong>
        <span>${item.asset_type}</span>
      </div>
      <strong>${money(item.value)}</strong>
      <span class="amount ${item.change_percent >= 0 ? "positive" : "negative"}">${item.change_percent >= 0 ? "+" : ""}${item.change_percent}%</span>
      <button class="row-action" type="button" data-delete="assets" data-id="${item.id}">Eliminar</button>
    </div>
  `).join("");
}

function renderAssetRadar(assets) {
  const positions = [
    ["47%", "16%"],
    ["75%", "36%"],
    ["64%", "72%"],
    ["25%", "66%"],
    ["22%", "31%"],
    ["48%", "50%"]
  ];
  $("#assetRadar").innerHTML = assets.slice(0, 6).map((item, index) => {
    const [x, y] = positions[index];
    return `<span style="--x:${x}; --y:${y}" title="${item.name}">${item.asset_type.slice(0, 8)}</span>`;
  }).join("");
}

function renderInsights(summary, profile) {
  const goal = Number(profile.monthly_goal || 0);
  const income = Math.max(Number(summary.income || 0), 1);
  const goalProgress = goal ? Math.min(100, Math.round((Math.max(summary.available, 0) / goal) * 100)) : 0;
  const cashProgress = Math.min(100, Math.round((Number(summary.cash || 0) / Math.max(Number(summary.spending || 1), 1)) * 33));
  const spendingPressure = Math.min(100, Math.round((Number(summary.spending || 0) / income) * 100));

  $("#goalProgress").style.width = `${goalProgress}%`;
  $("#cashProgress").style.width = `${cashProgress}%`;
  $("#spendingProgress").style.width = `${spendingPressure}%`;
  $("#goalInsight").textContent = goal ? `Vas en ${goalProgress}% de tu meta mensual de ${money(goal)}.` : "Define una meta mensual para medir avance.";
  $("#cashInsight").textContent = `Tu efectivo actual es ${money(summary.cash)} frente a gastos de ${money(summary.spending)}.`;
  $("#spendingInsight").textContent = `Tus gastos consumen ${spendingPressure}% del ingreso registrado.`;
}

function seedChats() {
  if (!$("#mainChatStream").children.length) {
    addMessage("#mainChatStream", "Hola. Ya puedo leer tu perfil, movimientos, activos y suscripciones para darte recomendaciones.", "bot");
  }
  if (!$("#floatingChatStream").children.length) {
    addMessage("#floatingChatStream", "¿Qué decisión de dinero quieres revisar hoy?", "bot");
  }
}

function addMessage(streamSelector, text, role) {
  const message = document.createElement("div");
  message.className = `message ${role === "user" ? "user" : "bot"}`;
  message.textContent = text;
  $(streamSelector).appendChild(message);
  $(streamSelector).scrollTop = $(streamSelector).scrollHeight;
}

async function handleChat(formId, inputId, streamSelector) {
  $(formId).addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = $(inputId);
    const text = input.value.trim();
    if (!text) return;
    addMessage(streamSelector, text, "user");
    input.value = "";
    try {
      const payload = await api("/api/chat", {
        method: "POST",
        body: JSON.stringify({ message: text })
      });
      addMessage(streamSelector, payload.answer, "bot");
    } catch (error) {
      addMessage(streamSelector, "No pude consultar el servidor. Revisa que Flask este activo.", "bot");
    }
  });
}

async function submitAndRefresh(form, path, messageSelector) {
  const payload = formData(form);
  try {
    state.data = await api(path, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    form.reset();
    renderDashboard();
    if (messageSelector) $(messageSelector).textContent = "Guardado correctamente.";
  } catch (error) {
    if (messageSelector) $(messageSelector).textContent = error.message;
  }
}

async function deleteAndRefresh(resource, id) {
  state.data = await api(`/api/${resource}/${id}`, { method: "DELETE" });
  renderDashboard();
}

function initLandingScene() {
  const canvas = $("#landingScene");
  if (!canvas || state.landingSceneStarted || !window.THREE) return;
  state.landingSceneStarted = true;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0.7, 8.8);

  const group = new THREE.Group();
  scene.add(group);
  scene.add(new THREE.AmbientLight(0xffffff, 0.9));

  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(4, 6, 5);
  scene.add(key);

  const green = new THREE.MeshStandardMaterial({ color: 0x86d9a7, metalness: 0.22, roughness: 0.34 });
  const deep = new THREE.MeshStandardMaterial({ color: 0x163b2b, metalness: 0.15, roughness: 0.42 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf3c85e, metalness: 0.72, roughness: 0.22 });
  const coral = new THREE.MeshStandardMaterial({ color: 0xec715d, metalness: 0.2, roughness: 0.38 });
  const violet = new THREE.MeshStandardMaterial({ color: 0x7562d6, metalness: 0.18, roughness: 0.36 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.9, 0.36, 80), deep);
  base.position.y = -1.35;
  group.add(base);

  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2), green);
  core.position.set(0, 0.15, 0);
  group.add(core);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.035, 18, 140), gold);
  ringA.rotation.x = 1.22;
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.028, 18, 140), green);
  ringB.rotation.x = 1.52;
  ringB.rotation.y = 0.5;
  group.add(ringA, ringB);

  const materials = [gold, green, coral, violet];
  for (let index = 0; index < 12; index += 1) {
    const angle = (index / 12) * Math.PI * 2;
    const radius = 2.35 + (index % 3) * 0.25;
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.07, 36), materials[index % materials.length]);
    coin.position.set(Math.cos(angle) * radius, Math.sin(angle * 1.7) * 0.52, Math.sin(angle) * radius);
    coin.rotation.x = 1.25;
    group.add(coin);
  }

  const pointer = { x: 0, y: 0 };
  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width - 0.5) * 0.55;
    pointer.y = ((event.clientY - rect.top) / rect.height - 0.5) * 0.35;
  });

  function resize() {
    const width = Math.max(280, canvas.clientWidth);
    const height = Math.max(360, canvas.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function animate(time) {
    resize();
    group.rotation.y = time * 0.00045 + pointer.x;
    group.rotation.x = -0.06 + pointer.y;
    ringA.rotation.z = time * 0.0008;
    ringB.rotation.z = -time * 0.00055;
    core.rotation.y = time * 0.0009;
    renderer.render(scene, camera);
    window.requestAnimationFrame(animate);
  }

  window.requestAnimationFrame(animate);
}

function initWealthScene() {
  const canvas = $("#wealthScene");
  if (!canvas || state.sceneStarted || !window.THREE) return;
  state.sceneStarted = true;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0.8, 7);

  const group = new THREE.Group();
  scene.add(group);

  const ambient = new THREE.AmbientLight(0xffffff, 0.8);
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(4, 5, 5);
  scene.add(ambient, key);

  const green = new THREE.MeshStandardMaterial({ color: 0x86d9a7, metalness: 0.28, roughness: 0.35 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf3c85e, metalness: 0.7, roughness: 0.22 });
  const coral = new THREE.MeshStandardMaterial({ color: 0xec715d, metalness: 0.2, roughness: 0.45 });
  const ink = new THREE.MeshStandardMaterial({ color: 0x173427, metalness: 0.15, roughness: 0.4 });

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 24, 100), green);
  ring.rotation.x = 1.2;
  group.add(ring);

  const coinGeometry = new THREE.CylinderGeometry(0.46, 0.46, 0.12, 48);
  const coinA = new THREE.Mesh(coinGeometry, gold);
  coinA.position.set(-1.15, 0.5, 0.2);
  coinA.rotation.x = 1.35;
  const coinB = new THREE.Mesh(coinGeometry, green);
  coinB.position.set(1.1, -0.12, -0.2);
  coinB.rotation.x = 1.35;
  group.add(coinA, coinB);

  [0.45, 0.82, 1.2, 0.62].forEach((height, index) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, height, 0.28), index === 2 ? coral : ink);
    bar.position.set(-0.55 + index * 0.36, -0.8 + height / 2, 0.45);
    group.add(bar);
  });

  const pointer = { x: 0, y: 0 };
  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width - 0.5) * 0.5;
    pointer.y = ((event.clientY - rect.top) / rect.height - 0.5) * 0.5;
  });

  function resize() {
    const width = Math.max(220, canvas.clientWidth);
    const height = Math.max(180, canvas.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function animate(time) {
    resize();
    group.rotation.y = time * 0.0006 + pointer.x;
    group.rotation.x = pointer.y;
    coinA.rotation.z = time * 0.001;
    coinB.rotation.z = -time * 0.0012;
    renderer.render(scene, camera);
    window.requestAnimationFrame(animate);
  }

  window.requestAnimationFrame(animate);
}

$$(".open-login").forEach((button) => {
  button.addEventListener("click", () => {
    setAuthTab("login");
    showAuth();
  });
});

$$(".open-register").forEach((button) => {
  button.addEventListener("click", () => {
    setAuthTab("register");
    showAuth();
  });
});

$("#loginTab").addEventListener("click", () => setAuthTab("login"));
$("#registerTab").addEventListener("click", () => setAuthTab("register"));

$("#demoAccess").addEventListener("click", async () => {
  try {
    state.data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "demo@nexo.app", password: "demo123" })
    });
    showDashboard();
  } catch (error) {
    $("#loginMessage").textContent = error.message;
  }
});

$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    state.data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("#loginEmail").value.trim().toLowerCase(),
        password: $("#loginPassword").value
      })
    });
    $("#loginMessage").textContent = "";
    showDashboard();
  } catch (error) {
    $("#loginMessage").textContent = error.message;
  }
});

$("#registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    state.data = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: $("#registerName").value.trim(),
        email: $("#registerEmail").value.trim().toLowerCase(),
        password: $("#registerPassword").value
      })
    });
    $("#registerMessage").textContent = "";
    showDashboard();
  } catch (error) {
    $("#registerMessage").textContent = error.message;
  }
});

$("#profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    state.data = await api("/api/profile", {
      method: "PUT",
      body: JSON.stringify(formData(form))
    });
    form.dataset.filled = "false";
    $("#profileMessage").textContent = "Perfil guardado. El panel ya esta personalizado.";
    renderDashboard();
    setSection("overview");
  } catch (error) {
    $("#profileMessage").textContent = error.message;
  }
});

$("#transactionForm").addEventListener("submit", (event) => {
  event.preventDefault();
  submitAndRefresh(event.currentTarget, "/api/transactions");
});

$("#subscriptionForm").addEventListener("submit", (event) => {
  event.preventDefault();
  submitAndRefresh(event.currentTarget, "/api/subscriptions");
});

$("#assetForm").addEventListener("submit", (event) => {
  event.preventDefault();
  submitAndRefresh(event.currentTarget, "/api/assets");
});

$("#budgetForm").addEventListener("submit", (event) => {
  event.preventDefault();
  submitAndRefresh(event.currentTarget, "/api/budgets");
});

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  try {
    await deleteAndRefresh(button.dataset.delete, button.dataset.id);
  } catch (error) {
    $("#profileMessage").textContent = error.message;
  }
});

$("#logoutButton").addEventListener("click", async () => {
  await api("/api/auth/logout", { method: "POST" }).catch(() => null);
  state.data = null;
  showLanding();
});

$("#toggleTheme").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("nexo-theme", document.body.classList.contains("dark") ? "dark" : "light");
});

$("#mobileMenu").addEventListener("click", () => {
  $(".sidebar").classList.toggle("open");
});

$$(".side-nav a").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setSection(link.dataset.section);
  });
});

$("#chartMode").addEventListener("change", (event) => {
  state.chartMode = event.target.value;
  renderCashflow(state.data?.summary?.cashflow || []);
});

$("#subscriptionBoard").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-subscription]");
  if (!button) return;
  setSection("advisor");
  const text = `Analiza mi suscripcion de ${button.dataset.subscription}`;
  addMessage("#mainChatStream", text, "user");
  try {
    const payload = await api("/api/chat", {
      method: "POST",
      body: JSON.stringify({ message: text })
    });
    addMessage("#mainChatStream", payload.answer, "bot");
  } catch (error) {
    addMessage("#mainChatStream", "No pude consultar el servidor.", "bot");
  }
});

$("#floatingChatButton").addEventListener("click", () => {
  $("#floatingChat").classList.toggle("hidden");
});

$("#closeFloatingChat").addEventListener("click", () => {
  $("#floatingChat").classList.add("hidden");
});

handleChat("#mainChatForm", "#mainChatInput", "#mainChatStream");
handleChat("#floatingChatForm", "#floatingChatInput", "#floatingChatStream");

(async function boot() {
  try {
    state.data = await api("/api/me");
    showDashboard();
  } catch (error) {
    showLanding();
  }
})();
