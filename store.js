// store.js - everything is saved on this phone (localStorage). No internet needed.
// Bills and quotations are kept completely separate, each with its own list and its own numbering.
const DEFAULT_SETTINGS = {
   companyName: "Yash Enterprises",
   brandName: "YASH BEVERAGES",
   address: "Opposite ZP school, At post Ratnara, Gondia, Gondia, Maharashtra, 441614",
   mobile: "7744057626",
   terms: "1. Goods once sold will not be taken back or exchanged.\n2. Transportation charges from customer.",
   quoteTerms: "1. This quotation is valid until the date shown.\n2. Prices are as per the quantity mentioned.",
   logo: "",
   signature: "",
   nextInvoiceNumber: 1,
   nextQuoteNumber: 1,
   pin: "",
   themeColor: "#0b2a5b", // bill color, chosen in Settings
   upiId: "", upiName: "", // UPI payment (QR + pay link on bills)
   personalUpi: "", personalName: "",
 bankHolder: "", bankName: "", bankAcc: "", bankIfsc: "" // bank details shown on bills
};
const KEY = { bill: "yb_bills", quote: "yb_quotes" };
const COUNTER = { bill: "nextInvoiceNumber", quote: "nextQuoteNumber" };
const Store = {
  getSettings() {
     const s = JSON.parse(localStorage.getItem("yb_settings") || "null");
     return Object.assign({}, DEFAULT_SETTINGS, s || {});
  },
  saveSettings(s) { localStorage.setItem("yb_settings", JSON.stringify(s)); },
  // kind is "bill" or "quote"
  getDocs(kind) { return JSON.parse(localStorage.getItem(KEY[kind]) || "[]"); },
  getDoc(kind, id) { return this.getDocs(kind).find(d => d.id === id) || null; },
  // Saves a new document or updates an old one. The number counter moves up automatically.
  saveDoc(kind, doc) {
    doc.kind = kind;
     if (kind === "bill") { const old = this.getDoc("bill", doc.id); if (old) applyStock(old.items, 1); applyStock(doc.items, -1); }
     const list = this.getDocs(kind);
     const i = list.findIndex(d => d.id === doc.id);
     if (i >= 0) list[i] = doc; else list.push(doc);
     localStorage.setItem(KEY[kind], JSON.stringify(list));
     const s = this.getSettings();
     if (doc.no >= s[COUNTER[kind]]) {
       s[COUNTER[kind]] = doc.no + 1;
       this.saveSettings(s);
     }
  },
  deleteDoc(kind, id) {
     if (kind === "bill") { const old = this.getDoc("bill", id); if (old) applyStock(old.items, 1); }
     localStorage.setItem(KEY[kind], JSON.stringify(this.getDocs(kind).filter(d => d.id !== id)));
  },
  exportAll() {
     const data = { settings: this.getSettings(), bills: this.getDocs("bill"), quotes: this.getDocs("quote"),
       customers: Lists.get("customers"), products: Lists.get("products"), expenses: Lists.get("expenses"), caps: Lists.get("caps"), investments: Lists.get("investments") };
     download(new Blob([JSON.stringify(data)], { type: "application/json" }),
       "yash-billing-backup-" + new Date().toISOString().slice(0, 10) + ".json");
  },
  importAll(text) {
     const data = JSON.parse(text);
     if (data.settings) this.saveSettings(data.settings);
     if (data.bills) localStorage.setItem(KEY.bill, JSON.stringify(data.bills));
     if (data.quotes) localStorage.setItem(KEY.quote, JSON.stringify(data.quotes));
     ["customers", "products", "expenses", "caps", "investments"].forEach(k => { if (data[k]) Lists.set(k, data[k]); });
  }
};
function esc(t) {
  return String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
const r2 = n => Math.round(n * 100) / 100;
// Subtotal -> discount -> GST -> previous balance (old "bal" lines are counted as previous balance)
// A line is packages x rate of one package; qty (pieces) and the rate per piece are worked out from it
function itemAmt(it) { return it.pk != null ? r2((Number(it.pk) || 0) * (Number(it.prate) || 0)) : r2((Number(it.qty) || 0) * (Number(it.rate) || 0)); }
function normItem(it) { if (it.pk == null) { it.pk = it.qty; it.per = 1; it.prate = it.rate; } return it; }
function syncItem(it) { const pk = Number(it.pk) || 0, per = Number(it.per) || 1; it.qty = pk * per; it.rate = (Number(it.prate) || 0) / per; }
function calc(doc) {
 const amt = itemAmt;
 const subtotal = r2(doc.items.reduce((a, it) => it.bal ? a : a + amt(it), 0));
 const prev = r2(doc.items.reduce((a, it) => it.bal ? a + amt(it) : a, Number(doc.prev) || 0));
 const d = Number(doc.disc) || 0;
 const disc = r2(Math.min(subtotal, doc.discType === "%" ? subtotal * d / 100 : d));
 const gst = r2((subtotal - disc) * (Number(doc.gst) || 0) / 100);
 const sale = r2(subtotal - disc + gst);
 return { subtotal, disc, gst, prev, sale, total: r2(sale + prev) };
}
function docTotal(doc) { return calc(doc).total; }
// Sales amount of a bill: previous balance is not a new sale
function docSale(doc) { return calc(doc).sale; }
function money(n) {
  n = Number(n) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
function todayStr(addDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
}
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
// Picked image -> small PNG data that fits in phone storage
function fileToDataUrl(file, max = 400) {
  return new Promise(resolve => {
    const r = new FileReader();
    r.onload = () => {
       const img = new Image();
       img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = img.width * k; c.height = img.height * k;
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/png"));
       };
       img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
// ---- Customers, products and expenses: simple saved lists ----
const Lists = {
   get(k) { return JSON.parse(localStorage.getItem("yb_" + k) || "[]"); },
   set(k, v) { localStorage.setItem("yb_" + k, JSON.stringify(v)); },
   save(k, item) { const l = this.get(k); const i = l.findIndex(x => x.id === item.id); if (i >= 0) l[i] = item; else l.push(item); this.set(k, l); },
   del(k, id) { this.set(k, this.get(k).filter(x => x.id !== id)); },
   find(k, id) { return this.get(k).find(x => x.id === id) || null; }
};
// B-1, B-2 for bills and C-1, C-2 for quotations
function docLabel(d) { return (d.kind === "quote" ? "C-" : "B-") + d.no; }
// Bills take items out of stock (only items picked from the product list have a pid)
function applyStock(items, sign) {
  const list = Lists.get("products");
  (items || []).forEach(it => {
    const p = list.find(x => x.id === it.pid);
    if (p) {
 p.stock = (+p.stock || 0) + sign * (+it.qty || 0);
 if (p.type === "Bottle") useCaps(sign * (+it.qty || 0)); // each bottle uses one cap, whatever its size
 }
  });
  Lists.set("products", list);
}
// Caps are one shared stock for all bottle sizes
function getCap() { const c = Lists.get("caps")[0] || {}; return Object.assign({ id: "cap", name: "Caps", stock: 0, low: 500, buys: [] }, c); }
function saveCap(c) { Lists.set("caps", [c]); }
function useCaps(n) { const c = getCap(); if (!c.buys.length) return; c.stock = (+c.stock || 0) + n; saveCap(c); }
function lowStock() {
 const l = Lists.get("products").filter(p => (+p.low || 0) > 0 && (+p.stock || 0) <= +p.low), c = getCap();
 if (c.buys.length && (+c.low || 0) > 0 && (+c.stock || 0) <= +c.low) l.push({ name: "Caps", stock: c.stock });
 return l;
}
// Customer account: total sold, money received, balance due (quotations are not counted)
function custStats(c) {
  const bills = Store.getDocs("bill").filter(b => b.customerId === c.id);
  const total = bills.reduce((a, b) => a + docSale(b), 0);
  const paid = bills.reduce((a, b) => a + (+b.received || 0), 0) + (c.payments || []).reduce((a, p) => a + (+p.amount || 0), 0);
  return { bills, total, paid, due: total - paid };
}
// Bill colour: you can type 0B2A5B or 11,42,91. Empty = a dark colour picked automatically.
const AUTO = ["#0b2a5b", "#14532d", "#7f1d1d", "#4c1d95", "#134e4a", "#9a3412", "#1e3a8a", "#831843"];
function parseColor(t) {
  t = String(t || "").trim();
  let m = t.match(/^#?([0-9a-f]{6})$/i);
  if (m) return "#" + m[1];
  m = t.match(/^(\d{1,3})\D+(\d{1,3})\D+(\d{1,3})$/);
  if (m && [m[1], m[2], m[3]].every(v => +v <= 255)) return "#" + [m[1], m[2], m[3]].map(v => (+v).toString(16).padStart(2, "0")).join("");
  return "";
}
function custColor(c) {
  const n = c && c.name || "";
  return parseColor(c && c.color) || AUTO[[...n].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AUTO.length];
}
function todayISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function isoOf(dmy) { const p = String(dmy).split("/"); return p.length === 3 ? p[2] + "-" + p[1] + "-" + p[0] : ""; }
// PIN lock: asks for the 4-digit PIN each time the app is opened
(function () {
  const s = Store.getSettings();
  if (!s.pin || sessionStorage.getItem("yb_ok") === "1") return;
  document.addEventListener("DOMContentLoaded", () => {
    const o = document.createElement("div");
    o.style.cssText = "position:fixed;inset:0;background:#0b2a5b;z-index:99;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#fff";
    o.innerHTML = '<h2>Enter PIN</h2><input type="password" inputmode="numeric" maxlength="4" style="width:150px;text-align:center;font-size:26px">';
    document.body.appendChild(o);
    const i = o.querySelector("input");
    i.oninput = () => { if (i.value === s.pin) { sessionStorage.setItem("yb_ok", "1"); o.remove(); } };
    i.focus();
  });
})();
// Older versions kept the cap as a separate item: merge it into its bottle, purchase by purchase
function migrateStock() {
 const l = Lists.get("products");
 if (!l.some(p => p.capId)) return;
 l.filter(p => p.capId).forEach(p => {
 const c = l.find(x => x.id === p.capId);
 p.capStock = c ? +c.stock || 0 : 0; p.capCost = c ? +c.cost || 0 : 0;
 p.buys = p.buys || [];
 ((c && c.buys) || []).forEach(cb => {
 const m = p.buys.find(b => b.date === cb.date && b.capQty == null);
 if (m) m.capQty = cb.qty; else p.buys.push({ date: cb.date, qty: 0, capQty: cb.qty, supplier: cb.supplier });
 });
 p.buys.forEach((b, i) => { b.id = b.id || "u" + Date.now() + i; if (b.capQty == null) b.capQty = 0; });
 delete p.capId;
 if (c) l.splice(l.indexOf(c), 1);
 });
 Lists.set("products", l);
}
migrateStock();
// Caps that were kept inside each bottle move into the one shared Caps stock
function migrateCaps() {
 const l = Lists.get("products"), cap = getCap(), ex = Lists.get("expenses");
 let changed = false;
 l.forEach(p => {
 if (!(p.capStock != null || p.capCost != null || (p.buys || []).some(b => b.capQty != null))) return;
 changed = true;
 cap.stock = (+cap.stock || 0) + (+p.capStock || 0);
 (p.buys || []).forEach((b, i) => {
 if (+b.capQty > 0) {
 const k = { id: "k" + Date.now() + i + p.id, date: b.date, qty: +b.capQty, cost: +p.capCost || 0, supplier: b.supplier, expIds: [] };
 const e = ex.find(x => x.note === "Added from Stock" && x.date === b.date && x.what === p.name + " cap x " + b.capQty);
 if (e) { k.expIds.push(e.id); b.expIds = (b.expIds || []).filter(j => j !== e.id); }
 cap.buys.push(k); b.capBuyId = k.id;
 }
 delete b.capQty;
 });
 delete p.capStock; delete p.capCost;
 });
 if (changed) { Lists.set("products", l); saveCap(cap); }
}
migrateCaps();
// Makes the app installable and usable with no internet
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
