// render.js - draws a bill or a quotation, makes PDF / image, shares, opens WhatsApp
// ---- QR code maker (works offline). Byte mode, error level M, up to version 10 ----
const QR = (function () {
  const ECC = [10,16,26,18,24,16,18,22,22,26], BLK = [1,1,1,2,2,4,4,4,5,5];
  const raw = v => { let r = (16*v+128)*v+64; if (v>=2) { const n = (v/7|0)+2; r -= (25*n-10)*n-55; if (v>=7) r -= 36; } return r; };
  const gf = (x,y) => { let z = 0; for (let i=7;i>=0;i--) { z = (z<<1)^((z>>>7)*0x11D); z ^= ((y>>>i)&1)*x; } return z; };
  function rs(data, deg) {
    const d = Array(deg).fill(0); d[deg-1] = 1; let root = 1;
    for (let i=0;i<deg;i++) { for (let j=0;j<deg;j++) { d[j] = gf(d[j],root); if (j+1<deg) d[j]^=d[j+1]; } root = gf(root,2); }
    const r = Array(deg).fill(0);
    for (const b of data) { const f = b^r.shift(); r.push(0); d.forEach((c,i)=>{ r[i]^=gf(c,f); }); }
    return r;
  }
  function make(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    const dataCw = v => (raw(v)>>3) - ECC[v-1]*BLK[v-1];
    let v = 1;
    while (v<=10 && 4+(v<10?8:16)+8*bytes.length > dataCw(v)*8) v++;
    if (v>10) throw new Error("QR text too long");
    const bits = [], put = (val,n) => { for (let i=n-1;i>=0;i--) bits.push((val>>>i)&1); };
    put(4,4); put(bytes.length, v<10?8:16); bytes.forEach(b=>put(b,8));
    const cap = dataCw(v)*8;
    put(0, Math.min(4, cap-bits.length));
    while (bits.length%8) bits.push(0);
    for (let p=0xEC; bits.length<cap; p^=0xEC^0x11) put(p,8);
    const cw = []; for (let i=0;i<bits.length;i+=8) cw.push(parseInt(bits.slice(i,i+8).join(""),2));
    const nb = BLK[v-1], el = ECC[v-1], rc = raw(v)>>3, ns = nb - rc%nb, sl = (rc/nb|0);
    const blocks = []; let k = 0;
    for (let i=0;i<nb;i++) { const dl = sl-el+(i<ns?0:1), dat = cw.slice(k,k+dl); k += dl; const e = rs(dat, el); if (i<ns) dat.push(0); blocks.push(dat.concat(e)); }
    const all = [];
    for (let i=0;i<blocks[0].length;i++) blocks.forEach((b,j)=>{ if (i!=sl-el || j>=ns) all.push(b[i]); });
    const n = v*4+17, m = Array.from({length:n},()=>Array(n).fill(false)), fn = Array.from({length:n},()=>Array(n).fill(false));
    const set = (x,y,d) => { m[y][x]=d; fn[y][x]=true; }, bit = (x,i) => ((x>>>i)&1)!=0, ab = Math.abs;
    for (let i=0;i<n;i++) { set(6,i,i%2==0); set(i,6,i%2==0); }
    const finder = (cx,cy) => { for (let dy=-4;dy<=4;dy++) for (let dx=-4;dx<=4;dx++) { const x=cx+dx, y=cy+dy, d=Math.max(ab(dx),ab(dy)); if (x>=0&&x<n&&y>=0&&y<n) set(x,y,d!=2&&d!=4); } };
    finder(3,3); finder(n-4,3); finder(3,n-4);
    const ap = [];
    if (v>1) { const na=(v/7|0)+2, st=Math.ceil((v*4+4)/(na*2-2))*2; ap.push(6); for (let p=n-7;ap.length<na;p-=st) ap.splice(1,0,p); }
    ap.forEach((a,i)=>ap.forEach((b,j)=>{
      if ((i==0&&j==0)||(i==0&&j==ap.length-1)||(i==ap.length-1&&j==0)) return;
      for (let dy=-2;dy<=2;dy++) for (let dx=-2;dx<=2;dx++) set(a+dx,b+dy,Math.max(ab(dx),ab(dy))!=1);
    }));
    const fmt = mask => {
      let r = mask; for (let i=0;i<10;i++) r = (r<<1)^((r>>>9)*0x537);
      const b = ((mask<<10)|r)^0x5412;
      for (let i=0;i<=5;i++) set(8,i,bit(b,i)); set(8,7,bit(b,6)); set(8,8,bit(b,7)); set(7,8,bit(b,8));
      for (let i=9;i<15;i++) set(14-i,8,bit(b,i));
      for (let i=0;i<8;i++) set(n-1-i,8,bit(b,i)); for (let i=8;i<15;i++) set(8,n-15+i,bit(b,i));
      set(8,n-8,true);
    };
    if (v>=7) { let r=v; for (let i=0;i<12;i++) r=(r<<1)^((r>>>11)*0x1F25); const b=(v<<12)|r; for (let i=0;i<18;i++) { const c=bit(b,i), a=n-11+i%3, d=(i/3|0); set(a,d,c); set(d,a,c); } }
    fmt(0);
    let bi = 0;
    for (let right=n-1; right>=1; right-=2) { if (right==6) right=5;
      for (let vert=0; vert<n; vert++) for (let j=0;j<2;j++) {
        const x=right-j, up=((right+1)&2)==0, y=up?n-1-vert:vert;
        if (!fn[y][x] && bi<all.length*8) { m[y][x]=bit(all[bi>>>3],7-(bi&7)); bi++; }
      } }
    const mk = (q,x,y) => [(x+y)%2==0,y%2==0,x%3==0,(x+y)%3==0,((x/3|0)+(y/2|0))%2==0,x*y%2+x*y%3==0,(x*y%2+x*y%3)%2==0,((x+y)%2+x*y%3)%2==0][q];
    const mask = q => { for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (!fn[y][x] && mk(q,x,y)) m[y][x]=!m[y][x]; };
    const pen = () => {
      let p = 0;
      const line = a => {
        let run = 1; for (let i=1;i<=n;i++) { if (i<n && a[i]==a[i-1]) run++; else { if (run>=5) p += run-2; run = 1; } }
        const s = a.map(c=>c?1:0).join("");
        for (const pat of ["10111010000","00001011101"]) { let f = s.indexOf(pat); while (f>=0) { p += 40; f = s.indexOf(pat,f+1); } }
      };
      for (let y=0;y<n;y++) line(m[y]); for (let x=0;x<n;x++) line(m.map(r=>r[x]));
      for (let y=0;y<n-1;y++) for (let x=0;x<n-1;x++) if (m[y][x]==m[y][x+1]&&m[y][x]==m[y+1][x]&&m[y][x]==m[y+1][x+1]) p += 3;
      const dark = m.flat().filter(Boolean).length, tot = n*n;
      return p + (Math.ceil(Math.abs(dark*20-tot*10)/tot)-1)*10;
    };
    let best = 0, bp = 1e9;
    for (let q=0;q<8;q++) { mask(q); fmt(q); const p = pen(); if (p<bp) { bp = p; best = q; } mask(q); }
    mask(best); fmt(best);
    return m;
  }
  // Draws the QR on a canvas, with a white margin around it
  function draw(g, text, x, y, size) {
    const m = make(text), c = size/(m.length+8);
    g.fillStyle = "#fff"; g.fillRect(x,y,size,size); g.fillStyle = "#000";
    m.forEach((row,j)=>row.forEach((d,i)=>{ if (d) g.fillRect(x+(i+4)*c, y+(j+4)*c, c+0.4, c+0.4); }));
  }
  return { make, draw };
})();


// ---- Online payment: amount still to be paid, UPI link, and the page link sent on WhatsApp ----
function payAmount(doc) { return doc.kind === "quote" ? 0 : Math.max(0, docTotal(doc) - (+doc.received || 0)); }
function upiLink(id, name, amount, note) {
  return "upi://pay?pa=" + id + "&pn=" + encodeURIComponent(name) + "&am=" + Number(amount).toFixed(2) + "&cu=INR&tn=" + encodeURIComponent(note);
}
// UPI QR / Pay Now only for amounts up to 1999. Above that, the customer pays to the bank account.
const UPI_MAX = 1999;
function upiOk(s, amt) { return !!s.upiId && amt > 0 && amt <= UPI_MAX; }
function hasPay(s, amt) { return upiOk(s, amt) || !!s.bankAcc; }
function payPageLink(doc, s) {
  const p = new URLSearchParams({ a: Number(payAmount(doc)).toFixed(2), b: docLabel(doc), c: doc.customerName, co: s.companyName });
  if (upiOk(s, payAmount(doc))) { p.set("u", s.upiId); p.set("pn", s.upiName || s.companyName); }
  if (s.bankAcc) { p.set("bh", s.bankHolder || s.companyName); p.set("bn", s.bankName); p.set("ba", s.bankAcc); p.set("bi", s.bankIfsc); }
  return new URL("pay.html", location.href).href.split("?")[0] + "?" + p.toString();
}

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

  // Payment box: bank details + UPI QR for the amount still to be paid (bills only)
  const amt = payAmount(doc);
  if (!Q && amt > 0 && hasPay(s, amt)) {
    const py = bb + 12, ph = 118;
    g.lineWidth = 0.8; g.strokeRect(L, py, R - L, ph);
    T("PAY ONLINE", L + 8, py + 16, 9, true, "left", COL);
    let ly = py + 32;
    const line = (a, b) => { T(a, L + 8, ly, 8, true); T(b, L + 75, ly, 8.5); ly += 14; };
    if (upiOk(s, amt)) line("UPI ID", s.upiId);
    if (s.bankAcc) {
      line("A/c Name", s.bankHolder || s.companyName); if (s.bankName) line("Bank", s.bankName);
      line("A/c No.", s.bankAcc); if (s.bankIfsc) line("IFSC", s.bankIfsc);
    }
    if (upiOk(s, amt)) {
      try { QR.draw(g, upiLink(s.upiId, s.upiName || s.companyName, amt, "Bill " + docLabel(doc)), R - 104, py + 4, 96); } catch (e) {}
      T("Scan to pay \u20B9" + money(amt), R - 56, py + ph - 6, 8, true, "center", COL);
    }
  }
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
    " for \u20B9" + money(docTotal(doc)) + " from " + s.companyName + ". Thank you!" +
    (doc.kind !== "quote" && payAmount(doc) > 0 && hasPay(s, payAmount(doc)) ? "\n\nPay online (\u20B9" + money(payAmount(doc)) + "): " + payPageLink(doc, s) : "");
  setTimeout(() => { location.href = "https://wa.me/" + num + "?text=" + encodeURIComponent(text); }, 800);
}
