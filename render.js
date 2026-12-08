<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b2a5b">
<title>Pay Bill</title>
<style>
body{margin:0;font-family:Arial,Helvetica,sans-serif;background:#f4f6fa;color:#1b2433;text-align:center}
header{background:#0b2a5b;color:#fff;padding:14px;border-bottom:3px solid #c9a227;font-size:18px;font-weight:bold}
main{max-width:420px;margin:0 auto;padding:14px}
.card{background:#fff;border-radius:12px;padding:16px;margin:10px 0;box-shadow:0 1px 3px rgba(0,0,0,.1)}
.amt{font-size:34px;font-weight:bold;color:#0b2a5b;margin:6px 0}
.btn{display:block;padding:14px;border-radius:10px;background:#0b2a5b;color:#fff;font-size:17px;font-weight:bold;text-decoration:none;margin:12px 0 4px}
.small{font-size:13px;color:#55627a}
table{width:100%;text-align:left;font-size:15px}td{padding:5px 0}td:first-child{color:#55627a;width:38%}
</style>
</head>
<body>
<header id="co">Pay Bill</header>
<main>
  <div class="card">
    <div class="small" id="info"></div>
    <div class="amt" id="amt"></div>
    <div id="upibox" style="display:none">
      <a class="btn" id="pay" href="#">Pay Now (GPay / PhonePe / Paytm)</a>
      <div class="small">Or scan this QR from another phone</div>
      <canvas id="qr" width="240" height="240" style="max-width:100%;margin-top:8px"></canvas>
    </div>
  </div>
  <div class="card" id="bankbox" style="display:none">
    <b>Bank transfer (NEFT / IMPS)</b>
    <table id="bank"></table>
  </div>
</main>
<script src="pay-details.js"></script>
<script>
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
const q = new URLSearchParams(location.search), $ = x => document.getElementById(x);
const P = typeof PAY === "undefined" ? {} : PAY;
const amount = parseFloat(q.get("a")) || 0, bill = (q.get("b") || "").replace(/[^\w-]/g, "");
$("co").textContent = P.company || "Pay Bill";
$("info").textContent = bill ? "Bill B-" + bill : "";
$("amt").textContent = amount > 0 ? "\u20B9 " + (Number.isInteger(amount) ? amount : amount.toFixed(2)) : "Invalid link";
// UPI (Pay Now + QR) only up to 1999. Above that, pay to the bank account.
if (/^[\w.\-]+@[\w.\-]+$/.test(P.upiId || "") && amount > 0 && amount <= 1999) {
  const link = "upi://pay?pa=" + P.upiId + "&pn=" + encodeURIComponent(P.upiName || P.company || "") + "&am=" + amount.toFixed(2) + "&cu=INR&tn=" + encodeURIComponent("Bill B-" + bill);
  $("pay").href = link; $("upibox").style.display = "block";
  try { QR.draw($("qr").getContext("2d"), link, 0, 0, 240); } catch (e) { $("qr").style.display = "none"; }
}
if (P.bankAcc && amount > 0) {
  $("bankbox").style.display = "block";
  [["A/c Name", "bankHolder"], ["Bank", "bankName"], ["A/c No.", "bankAcc"], ["IFSC", "bankIfsc"]].forEach(([l, k]) => {
    if (!P[k]) return;
    const tr = document.createElement("tr"), a = document.createElement("td"), b = document.createElement("td");
    a.textContent = l; b.textContent = P[k]; b.style.fontWeight = "bold"; tr.append(a, b); $("bank").appendChild(tr);
  });
}
</script>
</body>
</html>
