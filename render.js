// render.js - draws a bill or a quotation, makes PDF / image, shares, opens WhatsApp
function loadImg(src) {
  return new Promise(res => {
    if (!src) return res(null);
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}
function fit(g, img, x, y, w, h) {
  if (!img) return;
  const r = Math.min(w / img.width, h / img.height);
  const dw = img.width * r, dh = img.height * r;
  g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
 
 
// Light version of the chosen color, for the table header and total strips
function tint(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = v => Math.round(v + (255 - v) * amount);
  return "rgb(" + mix(n >> 16) + "," + mix((n >> 8) & 255) + "," + mix(n & 255) + ")";
}
 
async function drawDoc(doc, s) {
  const Q = doc.kind === "quote";          // true = quotation, false = bill
  const S = 2.5, W = 595, H = 842, L = 30, R = 565;
  const c = document.createElement("canvas");
  c.width = W * S; c.height = H * S;
  const g = c.getContext("2d");
  g.scale(S, S);
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "#000"; g.lineWidth = 0.8;
  const T = (t, x, y, size, bold, align, color) => {
    g.fillStyle = color || "#000";
    g.font = (bold ? "bold " : "") + (size || 8.5) + "px Arial, Roboto, sans-serif";
    g.textAlign = align || "left";
    g.fillText(String(t), x, y);
  };
  const Ln = (a, b, c2, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke(); };
  const logo = await loadImg(s.logo), sign = await loadImg(s.signature);
  const cu = doc.customerId ? Lists.find("customers", doc.customerId) : null;
  const COL = cu ? custColor(cu) : (parseColor(s.themeColor) || "#0b2a5b");
  const SOFT = tint(COL, 0.85);
 
  g.fillStyle = COL; g.fillRect(L, 14, R - L, 4);
  T(Q ? "QUOTATION" : "BILL OF SUPPLY", L, 40, 9, true, "left", COL);
  fit(g, logo, R - 110, 14, 110, 52);
 
  // Company box
  const top = 75;
  let y = top;
  T(s.companyName, W / 2, y + 20, 15, true, "center", COL);
  T(s.address, W / 2, y + 34, 8, false, "center");
  T("Mobile: " + s.mobile, W / 2, y + 46, 8, false, "center");
  y += 56; Ln(L, y, R, y);
 
  // Customer + number and dates
  T(Q ? "QUOTATION FOR" : "BILL TO", L + 5, y + 13, 8);
  T(doc.customerName.toUpperCase(), L + 5, y + 26, 9, true);
  T("Mobile: " + doc.customerMobile, L + 5, y + 39, 8);
  Ln(340, y, 340, y + 48);
  T(Q ? "Quotation No." : "Invoice No.", 350, y + 14, 8, true);  T(docLabel(doc), 350, y + 28);
  T(Q ? "Date" : "Invoice Date", 415, y + 14, 8, true);          T(doc.date, 415, y + 28);
  T(Q ? "Valid Until" : "Due Date", 492, y + 14, 8, true);       T(doc.due, 492, y + 28);
  y += 48; Ln(L, y, R, y);
 
  // Items table
  const tableTop = y;
  g.fillStyle = COL; g.fillRect(L, y, R - L, 16);
  T("S.NO.", 50, y + 11, 8, true, "center", "#fff"); T("ITEMS", 75, y + 11, 8, true, "left", "#fff");
  T("QTY.", 335, y + 11, 8, true, "left", "#fff"); T("RATE", 405, y + 11, 8, true, "left", "#fff"); T("AMOUNT", 475, y + 11, 8, true, "left", "#fff");
  y += 16; Ln(L, y, R, y);
  let ry = y;
  doc.items.forEach((it, i) => {
    ry += 15;
    T(i + 1, 50, ry, 8.5, false, "center");
    T(it.name, 75, ry);
    T(money(it.qty) + " " + (it.unit || ""), 395, ry, 8.5, false, "right");
    T(money(it.rate), 465, ry, 8.5, false, "right");
    T(money((+it.qty || 0) * (+it.rate || 0)), 560, ry, 8.5, false, "right");
  });
  y = Math.max(y + 230, ry + 12); Ln(L, y, R, y);
 
  // Total row
  g.fillStyle = SOFT; g.fillRect(L, y, R - L, 18);
  T("TOTAL", 325, y + 13, 9, true, "right");
  T(money(doc.items.reduce((a, it) => a + (+it.qty || 0), 0)), 395, y + 13, 9, true, "right");
  T("\u20B9 " + money(docTotal(doc)), 560, y + 13, 9, true, "right", COL);
  y += 18; Ln(L, y, R, y);
  [70, 330, 400, 470].forEach(x => Ln(x, tableTop, x, y));
 
  // Received + balance: bills only (optional)
  if (!Q && doc.showReceived) {
    T("Received Amount: \u20B9 " + money(doc.received), L + 5, y + 13, 8.5);
    T("Balance: \u20B9 " + money(docTotal(doc) - (+doc.received || 0)), 560, y + 13, 9, true, "right");
    y += 18; Ln(L, y, R, y);
  }
 
  // Terms + signature
  const bt = y, bb = y + 135;
  T("Terms and Conditions", L + 5, bt + 13, 8.5, true);
  String(Q ? s.quoteTerms : s.terms).split("\n").forEach((t, i) => T(t, L + 5, bt + 27 + i * 12, 8));
  Ln(340, bt, 340, bb);
  if (Q) {
    fit(g, sign, 380, bt + 25, 140, 50);
    T("Authorised Signatory For", 452, bt + 92, 8, false, "center");
    T(s.companyName, 452, bt + 103, 8, false, "center");
  } else {
    fit(g, sign, 380, bt + 6, 140, 50);
    T("Authorised Signatory For", 452, bt + 66, 8, false, "center");
    T(s.companyName, 452, bt + 77, 8, false, "center");
    Ln(340, bt + 84, R, bt + 84);
    T("Receiver's Signature", 452, bb - 8, 8, false, "center");
  }
 
  g.strokeStyle = COL; g.lineWidth = 1.4;
  g.strokeRect(L, top, R - L, bb - top);
  return c;
}
 
// Smallest possible PDF: one A4 page holding the picture
async function canvasToPdf(canvas) {
  const jpgBlob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.92));
  const jpg = new Uint8Array(await jpgBlob.arrayBuffer());
  const enc = new TextEncoder();
  const parts = [], offs = [];
  let len = 0;
  const add = d => { const b = typeof d === "string" ? enc.encode(d) : d; parts.push(b); len += b.length; };
  add("%PDF-1.4\n");
  offs[1] = len; add("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offs[2] = len; add("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  offs[3] = len; add("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n");
  offs[4] = len;
  add("4 0 obj\n<< /Type /XObject /Subtype /Image /Width " + canvas.width + " /Height " + canvas.height +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpg.length + " >>\nstream\n");
  add(jpg); add("\nendstream\nendobj\n");
  const content = "q 595 0 0 842 0 0 cm /Im0 Do Q";
  offs[5] = len; add("5 0 obj\n<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream\nendobj\n");
  const xref = len;
  let x = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) x += String(offs[i]).padStart(10, "0") + " 00000 n \n";
  add(x + "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF");
  return new Blob(parts, { type: "application/pdf" });
}
 
async function docBlob(doc, type) {
  const c = await drawDoc(doc, Store.getSettings());
  if (type === "image") return new Promise(r => c.toBlob(r, "image/png"));
  return canvasToPdf(c);
}
function docFileName(doc, type) {
  return (doc.kind === "quote" ? "Quotation_" : "Invoice_") + docLabel(doc) + (type === "image" ? ".png" : ".pdf");
}
 
// Opens the phone share sheet (pick WhatsApp). On a computer it downloads the file.
async function shareDoc(doc, type) {
  const blob = await docBlob(doc, type);
  const name = docFileName(doc, type);
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], title: name }); } catch (e) {}
  } else {
    download(blob, name);
  }
}
 
function waNumber(m) {
  const d = String(m || "").replace(/\D/g, "");
  if (d.length === 10) return "91" + d;
  if (d.length === 11 && d[0] === "0") return "91" + d.slice(1);
  return d;
}
 
// Downloads the PDF, then opens that customer's WhatsApp chat with a message.
// A browser cannot attach the file by itself: tap the clip icon and pick the PDF.
async function sendWhatsApp(doc, mobile) {
  const num = waNumber(mobile);
  if (num.length < 11) { alert("Please enter a valid mobile number"); return; }
  const s = Store.getSettings();
  download(await docBlob(doc, "pdf"), docFileName(doc, "pdf"));
  const what = doc.kind === "quote" ? "quotation" : "bill";
  const text = "Hello " + doc.customerName + ", here is your " + what + " " + docLabel(doc) +
    " for \u20B9" + money(docTotal(doc)) + " from " + s.companyName + ". Thank you!";
  setTimeout(() => { location.href = "https://wa.me/" + num + "?text=" + encodeURIComponent(text); }, 800);
}
