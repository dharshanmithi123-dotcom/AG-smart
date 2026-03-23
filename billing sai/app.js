/**
 * Edit merchant UPI for QR payments (VPA and display name).
 */
const CONFIG = {
  restaurantName: "Billing Sai",
  upiVpa: "merchant@upi",
  upiPayeeName: "Billing Sai",
};

const LS_MENU = "menu_items";
const LS_ORDERS = "orders_history";

const PLACEHOLDER_IMAGE =
  "https://placehold.co/280x210/243044/8b9cb3?text=No+image";

const SEED_MENU = [
  { id: "m1", name: "Idly", price: 40, image: "images/idly.jpg" },
  { id: "m2", name: "Masala dosa", price: 90, image: "images/masala-dosa.jpg" },
  { id: "m3", name: "Plain dosa", price: 60, image: "images/plain-dosa.jpg" },
  { id: "m4", name: "Vada", price: 15, image: "images/vada.jpg" },
  { id: "m5", name: "Pongal", price: 55, image: "images/pongal.jpg" },
  { id: "m6", name: "Uttapam", price: 70, image: "images/uttapam.jpg" },
  { id: "m7", name: "Poori", price: 55, image: "images/poori.jpg" },
  { id: "m8", name: "Chapati (2)", price: 40, image: "images/chapati.jpg" },
  { id: "m9", name: "Parotta", price: 35, image: "images/parotta.jpg" },
  { id: "m10", name: "Veg meals", price: 120, image: "images/veg-meals.jpg" },
  { id: "m11", name: "Sevai", price: 45, image: "images/sevai.jpg" },
  { id: "m12", name: "Half boil", price: 25, image: "images/half-boil.jpg" },
  { id: "m13", name: "Coffee", price: 15, image: "images/coffee.jpg" },
  { id: "m14", name: "Tea", price: 10, image: "images/tea.jpg" },
];

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

let menuItems = [];
/** @type {{ menuId: string, name: string, price: number, qty: number }[]} */
let cart = [];
let editingId = null;
let payQrInstance = null;

function loadMenu() {
  const raw = localStorage.getItem(LS_MENU);
  if (!raw) {
    menuItems = SEED_MENU.map((x) => ({ ...x }));
    saveMenu();
    return;
  }
  try {
    const parsed = JSON.parse(raw);
    menuItems = Array.isArray(parsed) && parsed.length ? parsed : SEED_MENU.map((x) => ({ ...x }));
  } catch {
    menuItems = SEED_MENU.map((x) => ({ ...x }));
  }
}

function saveMenu() {
  localStorage.setItem(LS_MENU, JSON.stringify(menuItems));
}

function loadOrders() {
  const raw = localStorage.getItem(LS_ORDERS);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOrders(orders) {
  localStorage.setItem(LS_ORDERS, JSON.stringify(orders));
}

function getMenuItem(id) {
  return menuItems.find((m) => m.id === id);
}

function cartTotal() {
  const raw = cart.reduce((s, line) => s + line.price * line.qty, 0);
  return Math.round(raw * 100) / 100;
}

function renderMenuGrid() {
  const grid = document.getElementById("menu-grid");
  grid.innerHTML = "";
  menuItems.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "menu-card";
    btn.dataset.id = item.id;
    const img = document.createElement("img");
    img.src = item.image || PLACEHOLDER_IMAGE;
    img.alt = "";
    img.loading = "lazy";
    img.onerror = () => {
      img.onerror = null;
      img.src = PLACEHOLDER_IMAGE;
    };
    const meta = document.createElement("div");
    meta.className = "meta";
    const name = document.createElement("p");
    name.className = "name";
    name.textContent = item.name;
    const price = document.createElement("p");
    price.className = "price";
    price.textContent = inr.format(item.price);
    meta.append(name, price);
    btn.append(img, meta);
    btn.addEventListener("click", () => addToCart(item.id));
    grid.appendChild(btn);
  });
}

function addToCart(menuId) {
  const item = getMenuItem(menuId);
  if (!item) return;
  const existing = cart.find((l) => l.menuId === menuId);
  if (existing) existing.qty += 1;
  else
    cart.push({
      menuId: item.id,
      name: item.name,
      price: item.price,
      qty: 1,
    });
  renderCart();
}

function setQty(menuId, delta) {
  const line = cart.find((l) => l.menuId === menuId);
  if (!line) return;
  line.qty += delta;
  if (line.qty <= 0) cart = cart.filter((l) => l.menuId !== menuId);
  renderCart();
}

function renderCart() {
  const list = document.getElementById("cart-lines");
  const empty = document.getElementById("cart-empty");
  list.innerHTML = "";
  const hasItems = cart.length > 0;
  empty.classList.toggle("hidden", hasItems);

  cart.forEach((line) => {
    const li = document.createElement("li");
    const left = document.createElement("span");
    left.textContent = `${line.name} × ${line.qty}`;
    const right = document.createElement("div");
    right.className = "qty-controls";
    const minus = document.createElement("button");
    minus.type = "button";
    minus.className = "icon";
    minus.textContent = "−";
    minus.addEventListener("click", () => setQty(line.menuId, -1));
    const plus = document.createElement("button");
    plus.type = "button";
    plus.className = "icon";
    plus.textContent = "+";
    plus.addEventListener("click", () => setQty(line.menuId, 1));
    const lineTotal = document.createElement("span");
    lineTotal.textContent = inr.format(line.price * line.qty);
    right.append(minus, plus, lineTotal);
    li.append(left, right);
    list.appendChild(li);
  });

  const total = cartTotal();
  document.getElementById("grand-total").textContent = inr.format(total);

  const disabled = !hasItems;
  document.getElementById("btn-pay").disabled = disabled;
  document.getElementById("btn-print").disabled = disabled;
}

function buildUpiUrl(amount) {
  const am = amount.toFixed(2);
  const pa = encodeURIComponent(CONFIG.upiVpa);
  const pn = encodeURIComponent(CONFIG.upiPayeeName);
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR`;
}

function openPayModal() {
  if (!cart.length) return;
  const total = cartTotal();
  document.getElementById("pay-total-display").textContent = inr.format(total);
  const wrap = document.getElementById("qrcode");
  wrap.innerHTML = "";
  const url = buildUpiUrl(total);
  if (typeof QRCode !== "undefined") {
    payQrInstance = new QRCode(wrap, {
      text: url,
      width: 200,
      height: 200,
      colorDark: "#000000",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.M,
    });
  } else {
    wrap.textContent = "QR library failed to load. Pay using UPI apps manually.";
  }
  const modal = document.getElementById("pay-modal");
  modal.hidden = false;
}

function closePayModal() {
  document.getElementById("pay-modal").hidden = true;
  document.getElementById("qrcode").innerHTML = "";
  payQrInstance = null;
}

function recordSale() {
  if (!cart.length) return;
  const orders = loadOrders();
  const lines = cart.map((l) => ({
    menuId: l.menuId,
    name: l.name,
    price: l.price,
    qty: l.qty,
  }));
  const order = {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    lines,
    total: cartTotal(),
  };
  orders.push(order);
  saveOrders(orders);
  cart = [];
  renderCart();
  closePayModal();
  renderReport();
}

function buildBillHtml() {
  const total = cartTotal();
  const now = new Date();
  const rows = cart
    .map(
      (l) =>
        `<tr><td>${escapeHtml(l.name)}</td><td>${l.qty}</td><td>${inr.format(l.price * l.qty)}</td></tr>`
    )
    .join("");
  return `
    <h1>${escapeHtml(CONFIG.restaurantName)}</h1>
    <div class="bill-meta">${now.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</div>
    <table>
      <thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="bill-totals">
      <div class="grand">Total: ${inr.format(total)}</div>
    </div>
    <p class="bill-meta">Thank you.</p>
  `;
}

function escapeHtml(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}

function escapeAttr(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function printBill() {
  if (!cart.length) return;
  const el = document.getElementById("bill-print");
  el.innerHTML = buildBillHtml();
  el.setAttribute("aria-hidden", "false");
  window.print();
  el.setAttribute("aria-hidden", "true");
}

function renderAdminTable() {
  const tbody = document.getElementById("admin-menu-body");
  tbody.innerHTML = "";
  menuItems.forEach((item) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(item.name)}</td>
      <td>${inr.format(item.price)}</td>
      <td class="cell-image" title="${escapeAttr(item.image || "")}">${escapeHtml(item.image || "—")}</td>
      <td class="actions"></td>
    `;
    const actions = tr.querySelector(".actions");
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn secondary";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => startEdit(item.id));
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn danger";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => deleteMenuItem(item.id));
    actions.append(editBtn, delBtn);
    tbody.appendChild(tr);
  });
}

function resetMenuForm() {
  editingId = null;
  document.getElementById("edit-id").value = "";
  document.getElementById("field-name").value = "";
  document.getElementById("field-price").value = "";
  document.getElementById("field-image").value = "";
  document.getElementById("btn-save-item").textContent = "Add item";
  document.getElementById("btn-cancel-edit").classList.add("hidden");
}

function startEdit(id) {
  const item = getMenuItem(id);
  if (!item) return;
  editingId = id;
  document.getElementById("edit-id").value = id;
  document.getElementById("field-name").value = item.name;
  document.getElementById("field-price").value = String(item.price);
  document.getElementById("field-image").value = item.image || "";
  document.getElementById("btn-save-item").textContent = "Save changes";
  document.getElementById("btn-cancel-edit").classList.remove("hidden");
}

function deleteMenuItem(id) {
  if (!confirm("Delete this menu item?")) return;
  menuItems = menuItems.filter((m) => m.id !== id);
  cart = cart.filter((l) => l.menuId !== id);
  saveMenu();
  renderMenuGrid();
  renderCart();
  renderAdminTable();
  if (editingId === id) resetMenuForm();
}

function submitMenuForm(e) {
  e.preventDefault();
  const name = document.getElementById("field-name").value.trim();
  const price = parseFloat(document.getElementById("field-price").value);
  const image = document.getElementById("field-image").value.trim();
  if (!name || !Number.isFinite(price) || price < 0) return;

  if (editingId) {
    const item = getMenuItem(editingId);
    if (item) {
      item.name = name;
      item.price = price;
      item.image = image || PLACEHOLDER_IMAGE;
      cart.forEach((l) => {
        if (l.menuId === editingId) {
          l.name = name;
          l.price = price;
        }
      });
    }
  } else {
    menuItems.push({
      id: crypto.randomUUID(),
      name,
      price,
      image: image || PLACEHOLDER_IMAGE,
    });
  }
  saveMenu();
  renderMenuGrid();
  renderCart();
  renderAdminTable();
  resetMenuForm();
}

function getOrderDateParts(iso) {
  const d = new Date(iso);
  return {
    y: d.getFullYear(),
    m: d.getMonth() + 1,
    day: d.getDate(),
  };
}

function renderReport() {
  const orders = loadOrders();
  const monthSel = document.getElementById("report-month");
  const yearSel = document.getElementById("report-year");
  const now = new Date();
  const years = new Set([now.getFullYear(), now.getFullYear() - 1]);
  orders.forEach((o) => years.add(getOrderDateParts(o.date).y));
  const yearList = [...years].sort((a, b) => b - a);
  const prevY = yearSel.value;
  yearSel.innerHTML = "";
  yearList.forEach((y) => {
    const opt = document.createElement("option");
    opt.value = String(y);
    opt.textContent = String(y);
    yearSel.appendChild(opt);
  });
  if (yearList.includes(Number(prevY))) yearSel.value = prevY;
  else yearSel.value = String(now.getFullYear());

  const m = Number(monthSel.value) || now.getMonth() + 1;
  monthSel.innerHTML = "";
  for (let i = 1; i <= 12; i++) {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = new Date(2000, i - 1, 1).toLocaleString("en-IN", { month: "long" });
    monthSel.appendChild(opt);
  }
  monthSel.value = String(m);

  const selYear = Number(yearSel.value);
  const selMonth = Number(monthSel.value);
  const inMonth = orders.filter((o) => {
    const p = getOrderDateParts(o.date);
    return p.y === selYear && p.m === selMonth;
  });
  const total = inMonth.reduce((s, o) => s + o.total, 0);
  document.getElementById("report-total").textContent = inr.format(total);
  document.getElementById("report-count").textContent = String(inMonth.length);

  const byDay = new Map();
  inMonth.forEach((o) => {
    const { day } = getOrderDateParts(o.date);
    const cur = byDay.get(day) || { count: 0, sum: 0 };
    cur.count += 1;
    cur.sum += o.total;
    byDay.set(day, cur);
  });
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const tbody = document.getElementById("report-daily-body");
  tbody.innerHTML = "";
  if (!days.length) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td colspan="3">No orders in this month.</td>`;
    tbody.appendChild(tr);
    return;
  }
  days.forEach((day) => {
    const { count, sum } = byDay.get(day);
    const tr = document.createElement("tr");
    const label = new Date(selYear, selMonth - 1, day).toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    tr.innerHTML = `<td>${escapeHtml(label)}</td><td>${count}</td><td>${inr.format(sum)}</td>`;
    tbody.appendChild(tr);
  });
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach((t) => {
    const on = t.dataset.tab === name;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
  document.querySelectorAll(".panel").forEach((p) => {
    const on = p.dataset.panel === name;
    p.hidden = !on;
    p.classList.toggle("active", on);
  });
  if (name === "report") renderReport();
}

function initTabs() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
}

function init() {
  loadMenu();
  renderMenuGrid();
  renderCart();
  renderAdminTable();
  initTabs();

  document.getElementById("btn-clear-cart").addEventListener("click", () => {
    cart = [];
    renderCart();
  });
  document.getElementById("btn-pay").addEventListener("click", openPayModal);
  document.getElementById("btn-print").addEventListener("click", printBill);
  document.getElementById("btn-record-sale").addEventListener("click", recordSale);

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closePayModal);
  });

  document.getElementById("menu-form").addEventListener("submit", submitMenuForm);
  document.getElementById("btn-cancel-edit").addEventListener("click", resetMenuForm);

  document.getElementById("report-month").addEventListener("change", renderReport);
  document.getElementById("report-year").addEventListener("change", renderReport);

  renderReport();
}

document.addEventListener("DOMContentLoaded", init);
