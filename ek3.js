/* Yeni görünüm ve temettü karnesi: ek2.js'ten sonra yüklenir. */
(() => {
  const $ = id => document.getElementById(id);
  document.head.insertAdjacentHTML("beforeend", `<style>
    :root{color-scheme:light dark;--bg:#f2f4f3;--surface:#fff;--surface-2:#edf1ef;--border:#e1e6e3;--text:#14201b;--text-muted:#66756e;--accent:#0b7a53;--accent-hover:#086341;--green:#0b8a5c;--red:#c93c3c;--amber:#a86b00;--radius:22px}
    @media(prefers-color-scheme:dark){:root{--bg:#0b100e;--surface:#151c19;--surface-2:#1f2925;--border:#27332e;--text:#eaf1ed;--text-muted:#8fa098;--accent:#1d9e6e;--green:#3ccf94;--red:#ff6b6b;--amber:#f5b942}}
    .card,.asset-card{border:0;box-shadow:0 1px 3px rgba(0,30,20,.08);padding:18px}
    .card-accent{background:var(--surface)}
    .card-title{text-transform:none;letter-spacing:0;font-size:.9rem}
    header{border:0;margin-bottom:8px}
    button{border:0;border-radius:99px;min-height:36px}
    button:hover{background:var(--surface-2)}
    .btn-primary,.btn-primary:hover,.tab-btn.active{background:var(--accent);color:#fff}
    .tab-btn{border-radius:14px;background:transparent}
    .inline-price-input{background:var(--surface);color:var(--text);border-color:var(--border)}
    .note-pill,.badge-bist{color:var(--accent);background:var(--surface-2)}
    .asset-list{gap:14px}
    .ticker{font-size:1.25rem}
    #hero{background:linear-gradient(145deg,#0b6b49,#0a3d2c);color:#fff;border-radius:28px;padding:24px 20px;margin-bottom:14px}
    #hero b{display:block;font-size:2.6rem;letter-spacing:-.03em;line-height:1.2;font-variant-numeric:tabular-nums}
    #hero .three{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:18px;font-size:.75rem}
    #hero .three strong{display:block;font-size:.95rem}
    #divSummaryCards,.section-bar:has(+ #divSummaryCards){display:none}
  </style>`);
  document.querySelector(".brand h1").textContent = "Temettü Defterim";
  $("tab-overview").insertAdjacentHTML("afterbegin", `<div id="hero"></div>`);
  $("tab-dividends").insertAdjacentHTML("afterbegin", `<div class="card" style="margin-bottom:12px"><div class="card-title">Temettü karnesi</div><div id="report"></div></div>`);

  function extras() {
    const t = getTotals(), y = new Date().getFullYear();
    const tl = d => d.amount * (d.market === "US" ? d.fx || t.fx : 1);
    const sum = list => list.reduce((s, d) => s + tl(d), 0);
    const all = state.dividends, thisYear = sum(all.filter(d => d.date.startsWith(y))),
      lastYear = sum(all.filter(d => d.date.startsWith(y - 1)));
    $("hero").innerHTML = `Aylık ortalama temettü (tahmini)<b>${fmt(t.totalAnnDivTRY / 12)}</b>
      <div class="three"><div>Yıllık<strong>${fmt(t.totalAnnDivTRY)}</strong></div><div>Günlük<strong>${fmt(t.totalAnnDivTRY / 365)}</strong></div><div>Verim<strong>%${t.portfolioYieldPct.toFixed(2)}</strong></div></div>`;

    const rows = state.assets.map(a => {
      const got = all.filter(d => d.assetId === a.id).reduce((s, d) => s + d.amount, 0), cost = a.qty * a.avgCost;
      return { a, got, back: cost > 0 ? got / cost * 100 : 0, cur: a.market === "US" ? "USD" : "TRY" };
    }).filter(r => r.got > 0 || r.a.qty > 0).sort((p, q) => q.back - p.back);
    $("report").innerHTML = `
      <div class="row"><span>Bugüne kadar alınan</span><b class="pos">${fmt(sum(all))}</b></div>
      <div class="row"><span>${y} yılında</span><b>${fmt(thisYear)}</b></div>
      <div class="row"><span>${y - 1} yılında</span><b>${fmt(lastYear)}</b></div>
      <div class="table-wrap" style="margin-top:12px"><table><tr><th>Hisse</th><th class="num">Alınan</th><th class="num">Maliyetin geri dönen kısmı</th></tr>
      ${rows.map(r => `<tr><td><b>${r.a.symbol}</b></td><td class="num">${fmt(r.got, r.cur)}</td><td class="num">%${r.back.toFixed(1)}</td></tr>`).join("")}</table></div>`;
  }
  const old = renderAll;
  renderAll = () => { old(); extras(); };
  renderAll();
})();
