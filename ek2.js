/* İkinci eklenti: ek.js'ten sonra yüklenir. */
(() => {
  const $ = id => document.getElementById(id);
  const COLORS = ["#3b82f6","#10b981","#f59e0b","#a855f7","#ef4444","#06b6d4","#ec4899","#84cc16","#f97316","#64748b"];
  let feed = null;

  document.head.insertAdjacentHTML("beforeend", `<style>
    :root{--radius:18px;--radius-sm:12px}
    body{padding-bottom:calc(90px + env(safe-area-inset-bottom))}
    .container{padding-top:calc(14px + env(safe-area-inset-top))}
    .tabs{position:fixed;left:0;right:0;bottom:0;margin:0;z-index:900;gap:2px;background:var(--surface);border-top:1px solid var(--border);padding:8px 6px calc(8px + env(safe-area-inset-bottom))}
    .tab-btn{flex:1;white-space:normal;justify-content:center;text-align:center;font-size:.7rem;padding:8px 2px;border:0}
    .toast{bottom:100px}
    .donut{width:170px;height:170px;border-radius:50%;margin:8px auto 14px;-webkit-mask:radial-gradient(circle,transparent 52px,#000 53px);mask:radial-gradient(circle,transparent 52px,#000 53px)}
    .row{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);font-size:.84rem}
  </style>`);

  $("summaryCards").insertAdjacentHTML("afterend", `
    <div class="grid grid-2" style="margin-top:12px">
      <div class="card"><div class="card-title">Portföy dağılımı</div><div class="donut" id="donut"></div><div id="legend"></div></div>
      <div class="card"><div class="card-title">Portföy değeri (₺)</div><div id="valueChart"></div></div>
      <div class="card"><div class="card-title">Yaklaşan temettüler (90 gün, tahmini)</div><div id="upcoming"></div></div>
      <div class="card"><div class="card-title">Otomatik veri</div><div class="metric-sub" id="feedInfo"></div>
        <button class="btn-sm" id="copySyms" style="margin-top:10px">Sembol listemi kopyala</button></div>
    </div>`);

  $("copySyms").onclick = () => navigator.clipboard.writeText(state.assets.map(a => `${a.symbol} ${a.market}`).join("\n"))
    .then(() => toast("Liste kopyalandı"), () => toast("Kopyalanamadı"));

  function applyFeed() {
    if (!feed) return;
    if (feed.usdTry > 0) state.usdTry = Math.round(feed.usdTry * 100) / 100;
    state.assets.forEach(a => {
      const f = feed.data[`${a.symbol}:${a.market}`];
      if (!f || !(f.price > 0)) return;
      a.price = f.price;
      const sum = f.divs.reduce((s, d) => s + d[1], 0);
      if (sum > 0) {
        a.divMode = "yield";
        a.divVal = Number((sum / f.price * 100).toFixed(2));
        a.months = [...new Set(f.divs.map(d => Number(d[0].slice(5, 7))))].join(",");
      }
    });
    state.lastPriceUpdate = feed.updated;
    saveState();
  }

  function extras() {
    const fx = state.usdTry;
    const items = state.assets.filter(a => a.qty > 0)
      .map(a => ({ a, v: a.qty * a.price * (a.market === "US" ? fx : 1) })).sort((x, y) => y.v - x.v);
    const total = items.reduce((s, i) => s + i.v, 0);
    let acc = 0;
    const parts = items.map((i, n) => {
      const from = acc; acc += i.v / total * 100;
      return `${COLORS[n % 10]} ${from}% ${acc}%`;
    });
    $("donut").style.background = parts.length ? `conic-gradient(${parts})` : "var(--surface-2)";
    $("legend").innerHTML = items.map((i, n) => `<div class="row"><span style="color:${COLORS[n % 10]}">● ${i.a.symbol}</span><span>%${(i.v / total * 100).toFixed(1)}</span></div>`).join("");

    const day = new Date().toLocaleDateString("sv-SE");
    if (total > 0) {
      state.hist = (state.hist || []).filter(h => h[0] !== day).concat([[day, Math.round(total)]]).slice(-730);
      saveState();
    }
    const h = state.hist || [];
    if (h.length > 1) {
      const vals = h.map(x => x[1]), min = Math.min(...vals), span = Math.max(...vals) - min || 1;
      const pts = vals.map((v, i) => `${i / (vals.length - 1) * 300},${110 - (v - min) / span * 100}`).join(" ");
      $("valueChart").innerHTML = `<svg viewBox="0 0 300 120" width="100%"><polyline points="${pts}" fill="none" stroke="#10b981" stroke-width="3"/></svg><div class="row"><span>${h[0][0]}: ${fmt(vals[0])}</span><span>Bugün: ${fmt(total)}</span></div>`;
    } else $("valueChart").innerHTML = `<div class="empty">Grafik yarından itibaren oluşmaya başlar.</div>`;

    const limit = new Date(Date.now() + 90 * 864e5).toLocaleDateString("sv-SE");
    const next = [];
    items.forEach(({ a }) => (feed?.data[`${a.symbol}:${a.market}`]?.divs || []).forEach(([date, dps]) => {
      const d = (Number(date.slice(0, 4)) + 1) + date.slice(4);
      if (d >= day && d <= limit) next.push({ d, s: a.symbol, amt: fmt(dps * a.qty, a.market === "US" ? "USD" : "TRY") });
    }));
    $("upcoming").innerHTML = next.sort((x, y) => x.d.localeCompare(y.d))
      .map(n => `<div class="row"><span>${n.d} <b>${n.s}</b></span><span class="pos">≈ ${n.amt} brüt</span></div>`).join("")
      || `<div class="empty">Veri gelince burada görünür.</div>`;

    const missing = feed ? state.assets.filter(a => !feed.data[`${a.symbol}:${a.market}`]).map(a => a.symbol) : [];
    $("feedInfo").textContent = feed
      ? `Son veri: ${new Date(feed.updated).toLocaleString("tr-TR")}${missing.length ? ". Listede eksik: " + missing.join(", ") : ""}`
      : "Henüz otomatik veri yok.";
  }

  const old = renderAll;
  renderAll = () => { old(); extras(); };
  const load = () => fetch("prices.json?t=" + Date.now()).then(r => r.ok ? r.json() : null)
    .then(j => { feed = j; applyFeed(); renderAll(); }).catch(() => renderAll());
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
  load();
})();
