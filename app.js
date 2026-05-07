const money = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0
});

const demoData = {
  name: "Valeria",
  email: "demo@nexo.app",
  password: "demo123",
  income: 6420,
  spending: 3910,
  cash: 5280,
  cashflow: [
    { month: "Dic", income: 5200, expense: 4100 },
    { month: "Ene", income: 5800, expense: 4360 },
    { month: "Feb", income: 6100, expense: 3980 },
    { month: "Mar", income: 5900, expense: 4020 },
    { month: "Abr", income: 6300, expense: 3880 },
    { month: "May", income: 6420, expense: 3910 }
  ],
  categories: [
    { name: "Hogar", value: 30, color: "#1f8a5b" },
    { name: "Comida", value: 22, color: "#ec715d" },
    { name: "Transporte", value: 21, color: "#d6a441" },
    { name: "Ocio", value: 15, color: "#7562d6" },
    { name: "Salud", value: 12, color: "#1f8a83" }
  ],
  transactions: [
    { name: "Salario", category: "Ingreso mensual", amount: 4200 },
    { name: "Mercado", category: "Comida", amount: -184 },
    { name: "ETF global", category: "Inversión", amount: -650 },
    { name: "Freelance", category: "Ingreso extra", amount: 920 },
    { name: "Gimnasio", category: "Salud", amount: -35 }
  ],
  budgets: [
    { name: "Hogar", spent: 980, limit: 1200 },
    { name: "Comida", spent: 760, limit: 850 },
    { name: "Transporte", spent: 310, limit: 420 },
    { name: "Ocio", spent: 540, limit: 500 },
    { name: "Inversión", spent: 1120, limit: 1400 }
  ],
  subscriptions: [
    { name: "Netflix", icon: "N", amount: 17, due: "12 May", status: "Activo" },
    { name: "Spotify", icon: "S", amount: 11, due: "16 May", status: "Activo" },
    { name: "Notion AI", icon: "A", amount: 10, due: "21 May", status: "Revisar" },
    { name: "iCloud", icon: "I", amount: 3, due: "28 May", status: "Activo" },
    { name: "Canva Pro", icon: "C", amount: 13, due: "02 Jun", status: "Pausable" },
    { name: "Coursera", icon: "E", amount: 39, due: "08 Jun", status: "Revisar" }
  ],
  assets: [
    { name: "ETF S&P 500", type: "Renta variable", value: 8240, change: 8.6 },
    { name: "Fondo emergencia", type: "Efectivo", value: 5280, change: 0.8 },
    { name: "Bitcoin", type: "Cripto", value: 1840, change: -3.2 },
    { name: "Acciones tech", type: "Acciones", value: 3060, change: 5.1 }
  ]
};

const state = {
  user: null,
  chartMode: "six"
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const savedTheme = localStorage.getItem("nexo-theme");
if (savedTheme === "dark") {
  document.body.classList.add("dark");
}

function getUsers() {
  const users = localStorage.getItem("nexo-users");
  return users ? JSON.parse(users) : [demoData];
}

function saveUsers(users) {
  localStorage.setItem("nexo-users", JSON.stringify(users));
}

function setSession(user) {
  state.user = { ...demoData, ...user };
  localStorage.setItem("nexo-session", JSON.stringify({ email: state.user.email }));
  showDashboard();
}

function formatMoney(value) {
  return money.format(value);
}

function sum(list, key) {
  return list.reduce((total, item) => total + item[key], 0);
}

function showAuth() {
  $("#authView").classList.remove("hidden");
  $("#dashboardView").classList.add("hidden");
}

function showDashboard() {
  $("#authView").classList.add("hidden");
  $("#dashboardView").classList.remove("hidden");
  renderDashboard();
}

function setAuthTab(mode) {
  const isLogin = mode === "login";
  $("#loginTab").classList.toggle("active", isLogin);
  $("#registerTab").classList.toggle("active", !isLogin);
  $("#loginForm").classList.toggle("active", isLogin);
  $("#registerForm").classList.toggle("active", !isLogin);
}

function renderDashboard() {
  const user = state.user || demoData;
  const subscriptionTotal = sum(user.subscriptions, "amount");
  const assetTotal = sum(user.assets, "value");
  const totalBalance = user.cash + assetTotal;
  const saved = user.income - user.spending - subscriptionTotal;
  const savingsRate = Math.max(0, Math.round((saved / user.income) * 100));

  $("#userEmail").textContent = user.email;
  $("#welcomeTitle").textContent = `Hola, ${user.name || "bienvenido"}, vamos a ordenar tu dinero`;
  $("#totalBalance").textContent = formatMoney(totalBalance);
  $("#monthlySummary").textContent = `${formatMoney(saved)} disponibles este mes después de gastos y suscripciones.`;
  $("#incomeMetric").textContent = formatMoney(user.income);
  $("#spendingMetric").textContent = formatMoney(user.spending);
  $("#subscriptionMetric").textContent = formatMoney(subscriptionTotal);
  $("#subscriptionCount").textContent = `${user.subscriptions.length} activas`;
  $("#assetMetric").textContent = formatMoney(assetTotal);
  $("#savingsRate").textContent = `${savingsRate}%`;
  $(".balance-ring").style.setProperty("--rate", `${savingsRate}%`);

  renderCashflow();
  renderCategories(user.categories);
  renderTransactions(user.transactions);
  renderBudgets(user.budgets);
  renderSubscriptions(user.subscriptions);
  renderAssets(user.assets);
  seedChats();
}

function renderCashflow() {
  const user = state.user || demoData;
  const data = state.chartMode === "three" ? user.cashflow.slice(-3) : user.cashflow;
  const max = Math.max(...data.flatMap((item) => [item.income, item.expense]));

  $("#cashflowChart").style.gridTemplateColumns = `repeat(${data.length}, 1fr)`;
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
  let cursor = 0;
  const stops = categories.map((item) => {
    const start = cursor;
    cursor += item.value;
    return `${item.color} ${start}% ${cursor}%`;
  }).join(", ");

  $("#categoryDonut").style.background = `conic-gradient(${stops})`;
  $("#categoryLegend").innerHTML = categories.map((item) => `
    <li>
      <span><i class="legend-key" style="background:${item.color}"></i>${item.name}</span>
      <strong>${item.value}%</strong>
    </li>
  `).join("");
}

function renderTransactions(transactions) {
  $("#transactionList").innerHTML = transactions.map((item) => {
    const positive = item.amount > 0;
    return `
      <div class="transaction-item">
        <div>
          <strong>${item.name}</strong>
          <span>${item.category}</span>
        </div>
        <strong class="amount ${positive ? "positive" : "negative"}">${positive ? "+" : ""}${formatMoney(item.amount)}</strong>
      </div>
    `;
  }).join("");
}

function renderBudgets(budgets) {
  $("#budgetList").innerHTML = budgets.map((item) => {
    const progress = Math.min(100, Math.round((item.spent / item.limit) * 100));
    const statusClass = progress > 100 ? "danger" : progress > 82 ? "warning" : "";
    return `
      <div class="budget-row">
        <strong>${item.name}</strong>
        <div class="progress-track ${statusClass}">
          <span style="width:${progress}%"></span>
        </div>
        <span>${formatMoney(item.spent)} / ${formatMoney(item.limit)}</span>
      </div>
    `;
  }).join("");
}

function renderSubscriptions(subscriptions) {
  $("#subscriptionBoard").innerHTML = subscriptions.map((item) => `
    <article class="subscription-card">
      <div class="subscription-top">
        <span class="service-icon">${item.icon}</span>
        <strong>${formatMoney(item.amount)}</strong>
      </div>
      <div>
        <strong>${item.name}</strong>
        <span>Próximo pago: ${item.due}</span>
        <span>Estado: ${item.status}</span>
      </div>
      <button type="button" data-subscription="${item.name}">Analizar gasto</button>
    </article>
  `).join("");
}

function renderAssets(assets) {
  $("#assetTable").innerHTML = assets.map((item) => `
    <div class="asset-row">
      <div>
        <strong>${item.name}</strong>
        <span>${item.type}</span>
      </div>
      <strong>${formatMoney(item.value)}</strong>
      <span class="amount ${item.change >= 0 ? "positive" : "negative"}">${item.change >= 0 ? "+" : ""}${item.change}%</span>
    </div>
  `).join("");
}

function seedChats() {
  const initial = "Hola. Puedo ayudarte a revisar presupuestos, suscripciones, deudas, ahorro e inversión con tus datos actuales.";
  if (!$("#mainChatStream").children.length) {
    addMessage("#mainChatStream", initial, "bot");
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

function answerFinancialQuestion(question) {
  const q = question.toLowerCase();
  const user = state.user || demoData;
  const subscriptionTotal = sum(user.subscriptions, "amount");
  const assetTotal = sum(user.assets, "value");
  const available = user.income - user.spending - subscriptionTotal;

  if (q.includes("suscrip")) {
    const review = user.subscriptions.filter((item) => item.status !== "Activo").map((item) => item.name).join(", ");
    return `Pagas ${formatMoney(subscriptionTotal)} al mes en suscripciones. Revisaría primero ${review || "las de menor uso"} para liberar flujo sin tocar tus metas.`;
  }
  if (q.includes("ahorr") || q.includes("meta")) {
    return `Este mes te quedan cerca de ${formatMoney(available)}. Una regla cómoda sería apartar ${formatMoney(Math.max(0, available * 0.5))} para ahorro y dejar el resto como colchón flexible.`;
  }
  if (q.includes("inver") || q.includes("activo") || q.includes("portafolio")) {
    return `Tu portafolio suma ${formatMoney(assetTotal)}. Está bien diversificado, pero evita aumentar cripto hasta que tu fondo de emergencia cubra al menos tres meses de gastos.`;
  }
  if (q.includes("deuda") || q.includes("tarjeta")) {
    return "Prioriza deudas con mayor tasa, paga más que el mínimo y congela compras nuevas en esa tarjeta hasta bajar del 30% de uso.";
  }
  if (q.includes("presupuesto") || q.includes("gasto")) {
    return "Tu señal principal está en ocio y comida. Define un límite semanal visible y mueve el dinero sobrante a ahorro el mismo día que recibes ingresos.";
  }
  return "Mi recomendación: separa tu dinero en tres bolsas, gastos fijos, metas y libertad. Después revisa una sola categoría por semana para no convertir tus finanzas en una tarea pesada.";
}

function handleChat(formId, inputId, streamSelector) {
  $(formId).addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $(inputId);
    const text = input.value.trim();
    if (!text) return;
    addMessage(streamSelector, text, "user");
    input.value = "";
    window.setTimeout(() => {
      addMessage(streamSelector, answerFinancialQuestion(text), "bot");
    }, 320);
  });
}

$("#loginTab").addEventListener("click", () => setAuthTab("login"));
$("#registerTab").addEventListener("click", () => setAuthTab("register"));

$("#demoAccess").addEventListener("click", () => {
  const users = getUsers();
  if (!users.some((user) => user.email === demoData.email)) {
    users.push(demoData);
    saveUsers(users);
  }
  setSession(demoData);
});

$("#loginForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const email = $("#loginEmail").value.trim().toLowerCase();
  const password = $("#loginPassword").value;
  const user = getUsers().find((item) => item.email.toLowerCase() === email && item.password === password);
  if (!user) {
    $("#loginMessage").textContent = "Correo o contraseña incorrectos. Puedes usar la cuenta demo.";
    return;
  }
  $("#loginMessage").textContent = "";
  setSession(user);
});

$("#registerForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("#registerName").value.trim();
  const email = $("#registerEmail").value.trim().toLowerCase();
  const password = $("#registerPassword").value;
  const users = getUsers();

  if (users.some((user) => user.email.toLowerCase() === email)) {
    $("#registerMessage").textContent = "Ese correo ya está registrado.";
    return;
  }

  const newUser = { ...demoData, name, email, password };
  users.push(newUser);
  saveUsers(users);
  $("#registerMessage").textContent = "";
  setSession(newUser);
});

$("#logoutButton").addEventListener("click", () => {
  localStorage.removeItem("nexo-session");
  state.user = null;
  showAuth();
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
    const section = link.dataset.section;
    $$(".side-nav a").forEach((item) => item.classList.toggle("active", item === link));
    $$(".content-section").forEach((item) => item.classList.toggle("active", item.id === section));
    $(".sidebar").classList.remove("open");
  });
});

$("#chartMode").addEventListener("change", (event) => {
  state.chartMode = event.target.value;
  renderCashflow();
});

$("#subscriptionBoard").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-subscription]");
  if (!button) return;
  const name = button.dataset.subscription;
  $$(".side-nav a").forEach((item) => item.classList.toggle("active", item.dataset.section === "advisor"));
  $$(".content-section").forEach((item) => item.classList.toggle("active", item.id === "advisor"));
  addMessage("#mainChatStream", `Analiza mi suscripción de ${name}`, "user");
  addMessage("#mainChatStream", answerFinancialQuestion("suscripciones"), "bot");
});

$("#floatingChatButton").addEventListener("click", () => {
  $("#floatingChat").classList.toggle("hidden");
});

$("#closeFloatingChat").addEventListener("click", () => {
  $("#floatingChat").classList.add("hidden");
});

handleChat("#mainChatForm", "#mainChatInput", "#mainChatStream");
handleChat("#floatingChatForm", "#floatingChatInput", "#floatingChatStream");

const session = localStorage.getItem("nexo-session");
if (session) {
  const { email } = JSON.parse(session);
  const user = getUsers().find((item) => item.email === email);
  if (user) {
    setSession(user);
  } else {
    showAuth();
  }
} else {
  showAuth();
}
