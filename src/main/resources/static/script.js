/* =========================================================
   ExpenseFlow – front-end logic
   Sections:
     1. Config & state          6. Add / edit / delete
     2. Helpers                 7. Transactions table
     3. Routing (Home/Add/...)  8. Reports (Chart.js)
     4. Data loading (REST)     9. Modal, toast, theme, sample data
     5. Home page
   ========================================================= */

// ---------------------------------------------------------
// 1. CONFIG & STATE
// ---------------------------------------------------------
const API_URL = "/api/expenses";

const DEFAULT_CATEGORIES = [
    "Food & Dining", "Groceries", "Transport", "Shopping", "Bills & Utilities",
    "Rent", "Health", "Entertainment", "Education", "Travel", "Other"
];

// Icon is picked from keywords in the category name
const ICON_RULES = [
    [/food|dining|restaurant|lunch|dinner|snack|coffee/i, "🍔"],
    [/grocer|vegetable|market/i, "🛒"],
    [/transport|fuel|petrol|taxi|cab|bus|metro|travel commute/i, "🚌"],
    [/shop|cloth|fashion|gadget/i, "🛍️"],
    [/bill|utilit|electric|water|internet|recharge|phone/i, "💡"],
    [/rent|home|house/i, "🏠"],
    [/health|medic|doctor|gym|pharma/i, "💊"],
    [/entertain|movie|game|music|fun/i, "🎬"],
    [/educat|book|course|school|college|fee/i, "📚"],
    [/travel|trip|hotel|flight|holiday/i, "✈️"],
    [/gift|donat|charity/i, "🎁"]
];

const PALETTE = ["#10b981", "#3b82f6", "#f59e0b", "#f43f5e", "#8b5cf6", "#f97316",
                 "#06b6d4", "#84cc16", "#ec4899", "#64748b", "#6366f1", "#a16207"];

const MONTHS = ["January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT = MONTHS.map(m => m.slice(0, 3));
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const VIEWS = {
    home:         { title: "Home",         sub: "Your spending at a glance", period: true },
    add:          { title: "Add Expense",  sub: "Record a new expense in seconds", period: false },
    transactions: { title: "Transactions", sub: "Search, edit and manage all your expenses", period: true },
    reports:      { title: "Reports",      sub: "Charts and insights about your spending", period: true }
};

const state = {
    expenses: [],
    year: "",
    month: "",
    editingId: null,
    selectedCategory: "",
    view: "home",
    user: null,                 // the logged-in user {id, name, email}
    reportTypes: { share: "doughnut", trend: "bar" }
};

const charts = {};          // Chart.js instances, keyed by canvas id
const $ = id => document.getElementById(id);

// ---------------------------------------------------------
// 2. HELPERS
// ---------------------------------------------------------
const money = new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2
});
const fmt = n => money.format(Number(n) || 0);

function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// "2026-11-25" -> "25 Nov 2026"  (parsed manually to avoid timezone shifts)
function prettyDate(iso) {
    if (!iso) return "";
    const [y, m, d] = iso.split("-");
    return `${Number(d)} ${MONTHS_SHORT[Number(m) - 1]} ${y}`;
}

function iconFor(category) {
    const rule = ICON_RULES.find(([re]) => re.test(category));
    return rule ? rule[1] : "🏷️";
}

// Every category gets a stable colour based on its position in the sorted list
function colorFor(category) {
    const list = allCategories();
    const i = list.findIndex(c => c.toLowerCase() === String(category).toLowerCase());
    return PALETTE[(i < 0 ? 0 : i) % PALETTE.length];
}

function tint(hex, alpha = 0.16) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
}

const sum = list => list.reduce((s, e) => s + Number(e.amount), 0);

function groupBy(list, keyFn) {
    const out = {};
    list.forEach(e => { const k = keyFn(e); out[k] = (out[k] || 0) + Number(e.amount); });
    return out;
}

// Custom categories live in the browser, separately for each user
function catKey() { return "expenseCustomCategories_" + (state.user ? state.user.id : "guest"); }

// (the database only stores expenses)
function getCustomCategories() {
    try {
        const saved = JSON.parse(localStorage.getItem(catKey()) || "[]");
        return Array.isArray(saved) ? saved.filter(c => typeof c === "string" && c.trim()) : [];
    } catch { return []; }
}
function saveCustomCategory(name) {
    const list = getCustomCategories();
    if (!list.some(c => c.toLowerCase() === name.toLowerCase())) {
        list.push(name);
        try { localStorage.setItem(catKey(), JSON.stringify(list)); } catch { /* ignore */ }
    }
}

// Default + custom + whatever is already in the database (case-insensitive unique)
function allCategories() {
    const names = [
        ...DEFAULT_CATEGORIES,
        ...getCustomCategories(),
        ...state.expenses.map(e => String(e.category || "").trim())
    ].filter(Boolean);
    const map = new Map(names.map(n => [n.toLowerCase(), n]));
    return [...map.values()].sort((a, b) => a.localeCompare(b));
}

// ---------------------------------------------------------
// 3. ROUTING  (#home  #add  #transactions  #reports)
// ---------------------------------------------------------
function currentRoute() {
    const hash = location.hash.replace("#", "");
    return VIEWS[hash] ? hash : "home";
}

function showView(name) {
    state.view = name;
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === `view-${name}`));
    document.querySelectorAll(".nav-link").forEach(a => a.classList.toggle("active", a.dataset.nav === name));
    $("pageTitle").textContent = VIEWS[name].title;
    $("pageSubtitle").textContent = VIEWS[name].sub;
    $("periodBar").hidden = !VIEWS[name].period;
    document.title = `ExpenseFlow | ${VIEWS[name].title}`;
    window.scrollTo({ top: 0 });
    renderCurrentView();
}

function renderCurrentView() {
    // Only the visible page is drawn (charts need a visible canvas to size correctly)
    ({ home: renderHome, add: renderForm, transactions: renderTransactions, reports: renderReports })[state.view]();
}

window.addEventListener("hashchange", () => showView(currentRoute()));

// ---------------------------------------------------------
// 3b. LOGIN SESSION HELPERS
// ---------------------------------------------------------
// Every API call goes through apiFetch: if the server says "401 not logged in"
// (session expired or user logged out) we send the user to the login page.
async function apiFetch(url, options) {
    const res = await fetch(url, options);
    if (res.status === 401) {
        location.replace("/login.html");
        throw new Error("Please log in.");
    }
    return res;
}

// Reads {"message": "..."} from an error response
async function errorText(res, fallback) {
    try { return (await res.json()).message || fallback; } catch { return fallback; }
}

function renderUser() {
    const u = state.user;
    $("userName").textContent = u.name;
    $("userEmail").textContent = u.email;
    $("userAvatar").textContent = (u.name.trim()[0] || "U").toUpperCase();
}

$("logoutBtn").onclick = async () => {
    const ok = await openModal({ title: "Log out?", text: "You will need to sign in again to see your expenses.", okLabel: "Log out" });
    if (!ok) return;
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch { /* ignore */ }
    location.replace("/login.html");
};

// ---------------------------------------------------------
// 4. DATA LOADING  (talks to the Spring Boot REST API)
// ---------------------------------------------------------
async function loadExpenses() {
    try {
        const res = await apiFetch(API_URL);
        if (!res.ok) throw new Error("Server returned " + res.status);
        state.expenses = await res.json();
    } catch (err) {
        console.error(err);
        toast("Could not load expenses. Is the backend running?", true);
        state.expenses = [];
    }
    fillPeriodFilters();
    fillCategoryFilter();
    renderCurrentView();
}

// Expenses inside the selected year / month
function periodExpenses() {
    return state.expenses.filter(e => {
        if (!e.expenseDate) return false;
        const [y, m] = e.expenseDate.split("-");
        return (!state.year || y === state.year) && (!state.month || m === state.month);
    });
}

function periodLabel() {
    if (state.month && state.year) return `${MONTHS[Number(state.month) - 1]} ${state.year}`;
    if (state.month) return `${MONTHS[Number(state.month) - 1]} (all years)`;
    if (state.year) return `Year ${state.year}`;
    return "All time";
}

function fillPeriodFilters() {
    const years = [...new Set(state.expenses.map(e => (e.expenseDate || "").slice(0, 4)).filter(Boolean))]
        .sort().reverse();
    const ySel = $("yearFilter"), mSel = $("monthFilter");

    ySel.innerHTML = "";
    ySel.add(new Option("All years", ""));
    years.forEach(y => ySel.add(new Option(y, y)));
    ySel.value = years.includes(state.year) ? state.year : "";
    state.year = ySel.value;

    mSel.innerHTML = "";
    mSel.add(new Option("All months", ""));
    MONTHS.forEach((m, i) => mSel.add(new Option(m, String(i + 1).padStart(2, "0"))));
    mSel.value = state.month;
}

function fillCategoryFilter() {
    const sel = $("categoryFilter");
    const prev = sel.value;
    sel.innerHTML = "";
    sel.add(new Option("All categories", ""));
    allCategories().forEach(c => sel.add(new Option(c, c)));
    sel.value = [...sel.options].some(o => o.value === prev) ? prev : "";
}

// ---------------------------------------------------------
// 5. HOME
// ---------------------------------------------------------
function greeting() {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function getUserName() {
    return state.user ? state.user.name.trim().split(" ")[0] : "there";
}

function renderHome() {
    $("greeting").textContent = greeting();
    $("nameBtn").textContent = getUserName();
    $("heroPeriod").textContent = state.year || state.month
        ? `Your spending in ${periodLabel()}`
        : "Here is your spending summary";

    const list = periodExpenses();
    const total = sum(list);
    const byCat = groupBy(list, e => e.category || "Other");
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];

    $("kpiTotal").textContent = fmt(total);
    $("kpiTotalNote").textContent = periodLabel().toLowerCase();
    $("kpiCount").textContent = list.length;
    $("kpiAvg").textContent = fmt(list.length ? total / list.length : 0);
    $("kpiTop").textContent = top ? top[0] : "—";
    $("kpiTopNote").textContent = top ? `${fmt(top[1])} · ${Math.round(top[1] / total * 100)}% of spending` : "no data yet";

    // Welcome empty-state only when the database is completely empty
    $("welcomeEmpty").hidden = state.expenses.length > 0;

    // Donut chart
    const names = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
    $("homeDonutEmpty").hidden = names.length > 0;
    $("homeDonut").parentElement.hidden = names.length === 0;
    if (names.length) {
        drawChart("homeDonut", {
            type: "doughnut",
            data: {
                labels: names,
                datasets: [{ data: names.map(n => byCat[n]), backgroundColor: names.map(colorFor), borderWidth: 3, borderColor: cssVar("--surface") }]
            },
            options: { cutout: "62%", plugins: { legend: { position: "right", labels: { usePointStyle: true, boxWidth: 8 } }, tooltip: moneyTooltip() } }
        });
    } else destroyChart("homeDonut");

    // Recent 5
    const ul = $("recentList");
    ul.innerHTML = "";
    const recent = [...list].sort(byNewest).slice(0, 5);
    if (!recent.length) ul.appendChild(el("li", "muted", "Nothing here yet. Add an expense to get started."));
    recent.forEach(e => {
        const li = el("li");
        const ico = el("span", "cat-ico", iconFor(e.category));
        ico.style.background = tint(colorFor(e.category));
        const info = el("div", "info");
        info.append(el("strong", "", e.name), el("span", "", `${e.category} · ${prettyDate(e.expenseDate)}`));
        li.append(ico, info, el("span", "amt", fmt(e.amount)));
        ul.appendChild(li);
    });
}

const byNewest = (a, b) => (b.expenseDate || "").localeCompare(a.expenseDate || "") || b.id - a.id;

// ---------------------------------------------------------
// 6. ADD / EDIT / DELETE
// ---------------------------------------------------------
function renderForm() {
    renderCategoryChips();
    $("formTitle").textContent = state.editingId ? "Update expense" : "Add a new expense";
    $("formHint").textContent = state.editingId ? "Change what you need and press update." : "Fill in the details below and press save.";
    $("saveBtn").textContent = state.editingId ? "💾 Update expense" : "💾 Save expense";
    $("cancelEditBtn").hidden = !state.editingId;
    if (!$("expenseDate").value) $("expenseDate").value = todayISO();
}

function renderCategoryChips() {
    const box = $("categoryChips");
    box.innerHTML = "";
    allCategories().forEach(c => {
        const b = el("button", "chip" + (c.toLowerCase() === state.selectedCategory.toLowerCase() ? " selected" : ""), `${iconFor(c)} ${c}`);
        b.type = "button";
        b.onclick = () => { state.selectedCategory = c; renderCategoryChips(); };
        box.appendChild(b);
    });
    const add = el("button", "chip new", "＋ New category");
    add.type = "button";
    add.onclick = async () => {
        const name = await openModal({ title: "New category", text: "Give your category a short name.", input: true, placeholder: "e.g. Pets", okLabel: "Add" });
        if (!name || !name.trim()) return;
        const clean = name.trim();
        const existing = allCategories().find(c => c.toLowerCase() === clean.toLowerCase());
        saveCustomCategory(existing || clean);
        state.selectedCategory = existing || clean;
        fillCategoryFilter();
        renderCategoryChips();
    };
    box.appendChild(add);
}

function resetForm() {
    state.editingId = null;
    state.selectedCategory = "";
    $("expenseForm").reset();
    $("expenseDate").value = todayISO();
    $("formError").hidden = true;
}

function showFormError(msg) {
    $("formError").textContent = msg;
    $("formError").hidden = false;
}

$("expenseForm").addEventListener("submit", async ev => {
    ev.preventDefault();

    const expense = {
        name: $("name").value.trim(),
        category: state.selectedCategory.trim(),
        amount: Number($("amount").value),
        expenseDate: $("expenseDate").value
    };

    if (!expense.name) return showFormError("Please enter what you spent on.");
    if (!(expense.amount > 0)) return showFormError("Amount must be greater than zero.");
    if (!expense.expenseDate) return showFormError("Please choose a date.");
    if (!expense.category) return showFormError("Please pick a category (or create a new one).");
    $("formError").hidden = true;

    const editing = state.editingId;
    try {
        const res = await apiFetch(editing ? `${API_URL}/${editing}` : API_URL, {
            method: editing ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(expense)
        });
        if (!res.ok) throw new Error(await errorText(res, "Save failed"));
        toast(editing ? "Expense updated ✔" : "Expense added ✔");
        resetForm();
        await loadExpenses();
        location.hash = editing ? "#transactions" : "#home";
    } catch (err) {
        console.error(err);
        showFormError(err.message);
    }
});

$("cancelEditBtn").onclick = () => { resetForm(); location.hash = "#transactions"; };

function startEdit(e) {
    state.editingId = e.id;
    state.selectedCategory = e.category;
    $("name").value = e.name;
    $("amount").value = e.amount;
    $("expenseDate").value = e.expenseDate || todayISO();
    if (location.hash === "#add") renderForm(); else location.hash = "#add";
}

async function removeExpense(e) {
    const ok = await openModal({
        title: "Delete this expense?",
        text: `“${e.name}” (${fmt(e.amount)}) will be removed permanently.`,
        okLabel: "Delete", danger: true
    });
    if (!ok) return;
    try {
        const res = await apiFetch(`${API_URL}/${e.id}`, { method: "DELETE" });
        if (!res.ok) throw new Error(await errorText(res, "Could not delete"));
        toast("Expense deleted");
        await loadExpenses();
    } catch (err) { toast(err.message, true); }
}

// ---------------------------------------------------------
// 7. TRANSACTIONS TABLE
// ---------------------------------------------------------
function filteredTransactions() {
    const q = $("searchBox").value.trim().toLowerCase();
    const cat = $("categoryFilter").value.toLowerCase();
    const sort = $("sortBy").value;

    const list = periodExpenses().filter(e => {
        const c = String(e.category || "").toLowerCase();
        return (!cat || c === cat) && (!q || c.includes(q) || String(e.name || "").toLowerCase().includes(q));
    });

    const sorters = {
        newest: byNewest,
        oldest: (a, b) => -byNewest(a, b),
        high: (a, b) => b.amount - a.amount,
        low: (a, b) => a.amount - b.amount
    };
    return list.sort(sorters[sort]);
}

function renderTransactions() {
    const list = filteredTransactions();
    const body = $("expenseTable");
    body.innerHTML = "";

    if (!list.length) {
        const tr = el("tr"), td = el("td", "empty-row", state.expenses.length ? "No expenses match these filters." : "No expenses yet. Add your first one!");
        td.colSpan = 5;
        tr.appendChild(td);
        body.appendChild(tr);
    }

    list.forEach(e => {
        const tr = el("tr");

        tr.appendChild(el("td", "", prettyDate(e.expenseDate)));

        const nameTd = el("td");
        const wrap = el("div", "name-cell");
        const ico = el("span", "cat-ico", iconFor(e.category));
        ico.style.background = tint(colorFor(e.category));
        wrap.append(ico, el("span", "", e.name));
        nameTd.appendChild(wrap);
        tr.appendChild(nameTd);

        const catTd = el("td");
        const pill = el("span", "pill", e.category);
        pill.style.background = tint(colorFor(e.category), 0.18);
        pill.style.color = colorFor(e.category);
        catTd.appendChild(pill);
        tr.appendChild(catTd);

        tr.appendChild(el("td", "num", fmt(e.amount)));

        const act = el("td", "act");
        const edit = el("button", "row-btn", "✏️"); edit.title = "Edit"; edit.onclick = () => startEdit(e);
        const del = el("button", "row-btn del", "🗑️"); del.title = "Delete"; del.style.marginLeft = "6px"; del.onclick = () => removeExpense(e);
        act.append(edit, del);
        tr.appendChild(act);

        body.appendChild(tr);
    });

    $("tableCount").textContent = `${list.length} expense${list.length === 1 ? "" : "s"}`;
    $("tableTotal").textContent = `Total: ${fmt(sum(list))}`;
}

["searchBox", "categoryFilter", "sortBy"].forEach(id => {
    $(id).addEventListener(id === "searchBox" ? "input" : "change", renderTransactions);
});

$("resetBtn").onclick = () => {
    $("searchBox").value = ""; $("categoryFilter").value = ""; $("sortBy").value = "newest";
    state.year = ""; state.month = "";
    fillPeriodFilters();
    renderTransactions();
};

$("exportBtn").onclick = () => {
    const rows = filteredTransactions();
    if (!rows.length) return toast("Nothing to export", true);
    const q = v => `"${String(v).replace(/"/g, '""')}"`;
    const csv = ["Date,Name,Category,Amount", ...rows.map(e => [e.expenseDate, q(e.name), q(e.category), e.amount].join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "expenses.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("CSV downloaded");
};

// Period filter (shared by Home, Transactions, Reports)
$("yearFilter").onchange = e => { state.year = e.target.value; renderCurrentView(); };
$("monthFilter").onchange = e => { state.month = e.target.value; renderCurrentView(); };

// ---------------------------------------------------------
// 8. REPORTS  (Chart.js)
// ---------------------------------------------------------
function cssVar(name) { return getComputedStyle(document.body).getPropertyValue(name).trim(); }

function moneyTooltip() {
    return { callbacks: { label: ctx => ` ${ctx.label || ctx.dataset.label}: ${fmt(ctx.raw)}` } };
}

// 15000 -> ₹15k  (keeps axis labels short)
function rupeeTick(v) { return "₹" + (v >= 1000 ? v / 1000 + "k" : v); }

function destroyChart(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }

function drawChart(id, config) {
    destroyChart(id);
    Chart.defaults.font.family = '"Plus Jakarta Sans", "Segoe UI", sans-serif';
    Chart.defaults.color = cssVar("--muted");
    Chart.defaults.borderColor = cssVar("--border");
    config.options = Object.assign({ responsive: true, maintainAspectRatio: false }, config.options);
    charts[id] = new Chart($(id), config);
}

function renderReports() {
    const list = periodExpenses();
    $("reportPeriodNote").textContent = `Report period: ${periodLabel()} · ${list.length} expense${list.length === 1 ? "" : "s"}`;

    const total = sum(list);
    const byCat = groupBy(list, e => e.category || "Other");
    const names = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);

    // ---- Insight cards ----
    const biggest = [...list].sort((a, b) => b.amount - a.amount)[0];
    const dates = list.map(e => e.expenseDate).sort();
    const days = dates.length ? Math.max(1, Math.round((new Date(dates[dates.length - 1]) - new Date(dates[0])) / 864e5) + 1) : 1;
    const insights = [
        ["Total spent", fmt(total), `${list.length} transactions`],
        ["Top category", names[0] || "—", names[0] ? `${Math.round(byCat[names[0]] / total * 100)}% of total` : "no data"],
        ["Biggest expense", biggest ? fmt(biggest.amount) : "—", biggest ? biggest.name : "no data"],
        ["Daily average", fmt(total / days), `over ${days} day${days === 1 ? "" : "s"}`]
    ];
    const box = $("insights");
    box.innerHTML = "";
    insights.forEach(([l, v, s]) => {
        const d = el("div", "insight");
        d.append(el("span", "lbl", l), el("strong", "", v), el("small", "", s));
        box.appendChild(d);
    });

    // ---- 1. Category share (doughnut / pie) ----
    drawChart("chartShare", {
        type: state.reportTypes.share,
        data: { labels: names, datasets: [{ data: names.map(n => byCat[n]), backgroundColor: names.map(colorFor), borderWidth: 3, borderColor: cssVar("--surface") }] },
        options: { plugins: { legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 8 } }, tooltip: moneyTooltip() } }
    });

    // ---- 2. Category bars ----
    drawChart("chartBars", {
        type: "bar",
        data: { labels: names, datasets: [{ label: "Spent", data: names.map(n => byCat[n]), backgroundColor: names.map(colorFor), borderRadius: 8 }] },
        options: { indexAxis: "y", plugins: { legend: { display: false }, tooltip: moneyTooltip() }, scales: { x: { ticks: { callback: rupeeTick } }, y: { grid: { display: false } } } }
    });

    // ---- 3. Monthly trend (respects the year filter, ignores the month filter) ----
    const yearOnly = state.expenses.filter(e => e.expenseDate && (!state.year || e.expenseDate.startsWith(state.year)));
    const byMonth = groupBy(yearOnly, e => e.expenseDate.slice(0, 7));
    let keys = Object.keys(byMonth).sort();
    if (state.year) {                                  // full Jan–Dec for a chosen year
        keys = MONTHS.map((_, i) => `${state.year}-${String(i + 1).padStart(2, "0")}`);
    } else keys = keys.slice(-12);                     // last 12 months with data
    $("trendNote").textContent = state.year ? `Total spent each month of ${state.year}` : "Total spent each month (last 12 months with data)";
    const trendType = state.reportTypes.trend;
    drawChart("chartTrend", {
        type: trendType,
        data: {
            labels: keys.map(k => `${MONTHS_SHORT[Number(k.slice(5)) - 1]} '${k.slice(2, 4)}`),
            datasets: [{
                label: "Spent", data: keys.map(k => byMonth[k] || 0),
                backgroundColor: trendType === "bar" ? "#10b981" : "rgba(16,185,129,.15)",
                borderColor: "#10b981", borderRadius: 8, fill: true, tension: .35, pointRadius: 4, pointBackgroundColor: "#10b981"
            }]
        },
        options: { plugins: { legend: { display: false }, tooltip: moneyTooltip() }, scales: { y: { beginAtZero: true, ticks: { callback: rupeeTick } }, x: { grid: { display: false } } } }
    });

    // ---- 4. Weekday ----
    const byDay = [0, 0, 0, 0, 0, 0, 0];
    list.forEach(e => { const [y, m, d] = e.expenseDate.split("-").map(Number); byDay[new Date(y, m - 1, d).getDay()] += Number(e.amount); });
    drawChart("chartWeekday", {
        type: "bar",
        data: { labels: WEEKDAYS, datasets: [{ label: "Spent", data: byDay, backgroundColor: byDay.map(v => v === Math.max(...byDay) && v > 0 ? "#f43f5e" : "#3b82f6"), borderRadius: 8 }] },
        options: { plugins: { legend: { display: false }, tooltip: moneyTooltip() }, scales: { y: { beginAtZero: true, ticks: { callback: rupeeTick } }, x: { grid: { display: false } } } }
    });

    // ---- 5. Top 5 ----
    const ol = $("top5List");
    ol.innerHTML = "";
    const top5 = [...list].sort((a, b) => b.amount - a.amount).slice(0, 5);
    if (!top5.length) ol.appendChild(el("p", "muted", "No expenses in this period."));
    top5.forEach(e => {
        const li = el("li");
        const info = el("div", "info");
        info.append(el("strong", "", e.name), el("span", "", `${e.category} · ${prettyDate(e.expenseDate)}`));
        li.append(info, el("span", "amt", fmt(e.amount)));
        ol.appendChild(li);
    });
}

// Chart-type toggles (doughnut↔pie, bar↔line)
document.querySelectorAll(".seg").forEach(seg => {
    seg.addEventListener("click", ev => {
        const btn = ev.target.closest("button");
        if (!btn) return;
        seg.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === btn));
        state.reportTypes[seg.dataset.target] = btn.dataset.type;
        renderReports();
    });
});

$("printBtn").onclick = () => window.print();

// ---------------------------------------------------------
// 9. MODAL, TOAST, THEME, SAMPLE DATA
// ---------------------------------------------------------
function openModal({ title, text = "", input = false, placeholder = "", okLabel = "OK", danger = false }) {
    return new Promise(resolve => {
        const modal = $("modal"), field = $("modalInput"), ok = $("modalOk"), cancel = $("modalCancel");
        $("modalTitle").textContent = title;
        $("modalText").textContent = text;
        field.hidden = !input;
        field.value = "";
        field.placeholder = placeholder;
        ok.textContent = okLabel;
        ok.className = "btn " + (danger ? "btn-danger" : "btn-primary");
        modal.hidden = false;
        (input ? field : ok).focus();

        const close = value => {
            modal.hidden = true;
            ok.onclick = cancel.onclick = modal.onclick = field.onkeydown = null;
            document.removeEventListener("keydown", onEsc);
            resolve(value);
        };
        const onEsc = e => { if (e.key === "Escape") close(null); };
        document.addEventListener("keydown", onEsc);
        ok.onclick = () => close(input ? field.value : true);
        cancel.onclick = () => close(input ? null : false);
        modal.onclick = e => { if (e.target === modal) close(input ? null : false); };
        field.onkeydown = e => { if (e.key === "Enter") close(field.value); };
    });
}

function toast(message, isError = false) {
    const t = el("div", "toast" + (isError ? " error" : ""), message);
    $("toasts").appendChild(t);
    setTimeout(() => t.remove(), 3200);
}

// Theme (light by default, dark optional)
function applyTheme(dark) {
    document.body.classList.toggle("dark", dark);
    $("themeToggle").textContent = dark ? "☀️" : "🌙";
}
$("themeToggle").onclick = () => {
    const dark = !document.body.classList.contains("dark");
    applyTheme(dark);
    try { localStorage.setItem("expenseTheme2", dark ? "dark" : "light"); } catch { /* ignore */ }
    renderCurrentView();
};

// Sample data – handy for demos: 6 months of realistic expenses
$("loadSampleBtn").onclick = async () => {
    const templates = [
        ["Monthly rent", "Rent", 8000, 1], ["Electricity bill", "Bills & Utilities", 1450, 6], ["Internet recharge", "Bills & Utilities", 699, 8],
        ["Supermarket", "Groceries", 2100, 4], ["Vegetables", "Groceries", 650, 15], ["Lunch with team", "Food & Dining", 480, 10],
        ["Pizza night", "Food & Dining", 820, 20], ["Coffee", "Food & Dining", 220, 13], ["Metro card", "Transport", 500, 3],
        ["Fuel", "Transport", 1500, 17], ["New shoes", "Shopping", 2499, 12], ["Movie tickets", "Entertainment", 700, 22],
        ["Pharmacy", "Health", 540, 18], ["Online course", "Education", 1999, 9]
    ];
    const now = new Date();
    const payloads = [];
    for (let back = 5; back >= 0; back--) {
        templates.forEach(([name, category, base, day], i) => {
            if (back === 0 && day > now.getDate()) return;              // no future dates
            const wobble = 0.85 + ((i * 7 + back * 3) % 10) / 33;       // deterministic variation
            const d = new Date(now.getFullYear(), now.getMonth() - back, day);
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            payloads.push({ name, category, amount: Math.round(base * wobble), expenseDate: iso });
        });
    }
    $("loadSampleBtn").disabled = true;
    try {
        await Promise.all(payloads.map(p => apiFetch(API_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) })));
        toast(`Added ${payloads.length} sample expenses ✨`);
    } catch { toast("Could not add sample data", true); }
    $("loadSampleBtn").disabled = false;
    await loadExpenses();
};

// ---------------------------------------------------------
// START
// ---------------------------------------------------------
(async function init() {
    let dark = false;
    try { dark = localStorage.getItem("expenseTheme2") === "dark"; } catch { /* ignore */ }
    applyTheme(dark);

    // 1. Who is logged in? (no session -> login page)
    try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) return location.replace("/login.html");
        state.user = await res.json();
    } catch {
        return location.replace("/login.html");
    }
    renderUser();
    document.body.classList.remove("booting");

    // 2. Show the app and load this user's expenses
    $("expenseDate").value = todayISO();
    fillPeriodFilters();
    fillCategoryFilter();
    showView(currentRoute());
    loadExpenses();
})();
