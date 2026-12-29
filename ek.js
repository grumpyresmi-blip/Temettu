/* Temettü Portföy eklentisi: index.html içinde </body> etiketinden hemen önce yüklenir. */
(() => {
  const $ = id => document.getElementById(id);
  const find = id => state.assets.find(a => a.id === id);
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const field = (id, label, type = "text", hint = "") =>
    `<div class="field"><label>${label}</label><input id="${id}" type="${type}" ${type === "text" ? 'inputmode="decimal"' : ""}><small>${hint}</small></div>`;
  const parseMonths = s => /her/i.test(s) ? [1,2,3,4,5,6,7,8,9,10,11,12]
    : [...new Set(String(s || "").split(/[^0-9]+/).map(Number).filter(m => m >= 1 && m <= 12))];

  /* Ek form alanları */
  $("assetForm").querySelector(".form-grid").insertAdjacentHTML("beforeend",
    field("aCost", "Ortalama Maliyet", "text", "Yanlışsa buradan düzelt") +
    field("aFx", "Ortalama Alış Kuru", "text", "Sadece ABD hisseleri için") +
    `<div class="field"><label>Temettü Ayları</label><input id="aMonths" placeholder="3,6,9,12 veya her ay"></div>`);
  $("buyQty").closest(".form-grid").insertAdjacentHTML("beforeend",
    field("buyDate", "Tarih", "date") + field("buyFx", "O Günkü Dolar Kuru", "text", "Sadece ABD"));

  /* Yeni ekran parçaları */
  $("divSummaryCards").insertAdjacentHTML("afterend", `<div class="card" style="margin-top:12px">
    <div class="card-title">Aylık temettü hedefi (₺)</div>
    <input id="goalInput" inputmode="decimal" placeholder="Örn: 10000">
    <div class="bar-track" style="margin:10px 0 6px"><div class="bar-fill over" id="goalBar"></div></div>
    <div class="metric-sub" id="goalText"></div></div>`);
  $("tab-dividends").insertAdjacentHTML("afterbegin", `
    <div class="card" style="margin-bottom:12px"><div class="card-title">Son 12 ayda alınan (₺)</div><div class="chart-bars" id="monthChart"></div></div>
    <div class="card" style="margin-bottom:12px"><div class="card-title">Temettü takvimi (tahmini)</div><div class="table-wrap"><table id="calendar"></table></div></div>`);
  $("tab-dividends").insertAdjacentHTML("beforeend",
    `<div class="section-bar"><h2>Alım / Satış Geçmişi</h2></div><div class="card table-wrap"><table id="txTable"></table></div>`);
  $("goalInput").addEventListener("change", e => { state.goal = parseNum(e.target.value) || 0; saveState(); renderAll(); });

  /* Kur farkı dahil kâr / zarar */
  const oldTotals = getTotals;
  getTotals = () => {
    const t = oldTotals();
    t.totalCostTRY = state.assets.reduce((s, a) => s + a.qty * a.avgCost * (a.market === "US" ? a.avgFx || t.fx : 1), 0);
    t.totalPL_TRY = t.totalTRY - t.totalCostTRY;
    t.totalPL_Pct = t.totalCostTRY > 0 ? t.totalPL_TRY / t.totalCostTRY * 100 : 0;
    return t;
  };

  /* Hisse düzenleme */
  const oldOpenAsset = openAssetModal;
  openAssetModal = (market, id) => {
    oldOpenAsset(market, id);
    const a = id ? find(id) : null;
    $("aCost").value = a && a.qty > 0 ? a.avgCost : "";
    $("aFx").value = a?.avgFx || "";
    $("aMonths").value = a?.months || "";
  };
  const oldSaveAsset = saveAsset;
  saveAsset = e => {
    const id = $("editAssetId").value, cost = parseNum($("aCost").value),
      fx = parseNum($("aFx").value), months = $("aMonths").value.trim();
    oldSaveAsset(e);
    if ($("assetModal").classList.contains("open")) return;
    const a = id ? find(id) : state.assets[state.assets.length - 1];
    if (cost > 0 && a.qty > 0) a.avgCost = cost;
    if (a.market === "US" && a.qty > 0) a.avgFx = fx > 0 ? fx : a.avgFx || state.usdTry;
    a.months = months;
    saveState(); renderAll();
  };

  /* Alım ve satış */
  let selling = false;
  const oldOpenBuy = openBuyModal;
  const openTrade = (id, sell) => {
    selling = sell;
    oldOpenBuy(id);
    $("buyModalTitle").textContent = `${find(id).symbol} - ${sell ? "Satış" : "Alım"} Ekle`;
    $("buyDate").value = today();
    $("buyFx").value = state.usdTry;
    $("buyModal").querySelector('[type="submit"]').textContent = sell ? "Satışı Kaydet" : "Alımı Ekle";
  };
  openBuyModal = id => openTrade(id, false);
  window.openSell = id => openTrade(id, true);

  submitBuy = e => {
    e.preventDefault();
    const a = find($("buyAssetId").value), qty = parseNum($("buyQty").value), price = parseNum($("buyPrice").value);
    if (!a || !(qty > 0) || !(price > 0)) return toast("Adet ve fiyatı kontrol et");
    if (selling && qty > a.qty + 1e-9) return toast("Elindekinden fazlasını satamazsın");
    const fx = a.market === "US" ? parseNum($("buyFx").value) || state.usdTry : 1;
    const before = { qty: a.qty, avgCost: a.avgCost, avgFx: a.avgFx, cashDividends: a.cashDividends };
    const tx = { id: "t_" + Date.now(), date: $("buyDate").value || today(), assetId: a.id, symbol: a.symbol,
      market: a.market, type: selling ? "Satış" : "Alım", qty, price, before };
    if (selling) {
      tx.profit = (price - a.avgCost) * qty;
      a.qty = Math.max(0, a.qty - qty);
      if (a.qty < 1e-9) a.qty = 0;
      a.cashDividends = (a.cashDividends || 0) * (a.qty / before.qty);
    } else {
      const oldCost = a.qty * a.avgCost, total = oldCost + qty * price;
      if (a.market === "US") a.avgFx = (oldCost * (a.avgFx || fx) + qty * price * fx) / total;
      a.qty += qty;
      a.avgCost = total / a.qty;
    }
    a.price = price;
    tx.after = a.qty;
    (state.txs ||= []).push(tx);
    saveState(); closeModal("buyModal"); renderAll();
    toast(`${a.symbol} ${tx.type.toLowerCase()} kaydedildi`);
  };

  window.undoTx = id => askConfirm("Bu işlem geri alınsın mı?", () => {
    const tx = state.txs.find(t => t.id === id), a = find(tx.assetId);
    const last = state.txs.filter(t => t.assetId === tx.assetId).pop();
    if (!a || last.id !== id || Math.abs(a.qty - tx.after) > 1e-6) return toast("Önce bundan sonraki işlemleri sil");
    Object.assign(a, tx.before);
    state.txs = state.txs.filter(t => t.id !== id);
    saveState(); renderAll();
  });

  /* Temettü: DRIP verimi artık tek ödemeden tahmin edilmez */
  const oldOpenDiv = openDivModal;
  openDivModal = id => { oldOpenDiv(id); $("divDate").value = today(); };
  submitDividend = e => {
    e.preventDefault();
    const a = find($("divAssetId").value), amount = parseNum($("divAmount").value), type = $("divType").value;
    if (!a || !(amount > 0)) return toast("Geçerli bir tutar gir");
    const fx = a.market === "US" ? state.usdTry : 1;
    let sharesAdded = 0;
    if (type === "CASH") a.cashDividends = (a.cashDividends || 0) + amount;
    else {
      const price = parseNum($("dripPrice").value) || a.price;
      const oldCost = a.qty * a.avgCost;
      if (a.market === "US" && oldCost + amount > 0) a.avgFx = (oldCost * (a.avgFx || fx) + amount * fx) / (oldCost + amount);
      sharesAdded = amount / price;
      a.qty += sharesAdded;
      a.avgCost = (oldCost + amount) / a.qty;
      a.price = price;
    }
    state.dividends.push({ id: "d_" + Date.now(), date: $("divDate").value || today(), assetId: a.id,
      symbol: a.symbol, market: a.market, type, amount, sharesAdded, fx });
    saveState(); closeModal("divModal"); renderAll(); toast("Temettü kaydedildi");
  };
  deleteDividendConfirmed = id => {
    const d = state.dividends.find(x => x.id === id);
    if (!d) return;
    const a = find(d.assetId);
    if (a && d.type === "CASH") a.cashDividends = Math.max(0, (a.cashDividends || 0) - d.amount);
    else if (a && d.sharesAdded > 0) {
      const cost = a.qty * a.avgCost, qty = a.qty - d.sharesAdded;
      if (qty > 1e-9 && cost > d.amount) {
        if (a.avgFx) a.avgFx = (cost * a.avgFx - d.amount * (d.fx || a.avgFx)) / (cost - d.amount);
        a.avgCost = (cost - d.amount) / qty;
      }
      a.qty = Math.max(0, qty);
    }
    state.dividends = state.dividends.filter(x => x.id !== id);
    saveState(); renderAll(); toast("Temettü kaydı silindi");
  };

  /* Projeksiyon: verim sabit, portföy değeri artış oranı kadar büyür */
  renderProjection = () => {
    const t = getTotals();
    const add = Math.max(0, parseNum($("projMonthlyAdd").value) || 0) * 12;
    const growth = (parseNum($("projDivGrowth").value) || 0) / 100;
    const pct = parseNum($("projYield").value) || t.portfolioYieldPct || 5;
    const years = Number($("projYears").value);
    let p = t.totalTRY;
    const rows = [];
    for (let y = 1; y <= years; y++) {
      p = p * (1 + growth) + add + p * pct / 100;
      rows.push({ y, p, ann: p * pct / 100 });
    }
    const max = Math.max(...rows.map(r => r.ann), 1);
    $("projNote").textContent = `Başlangıç: ${fmt(t.totalTRY)} · Verim: %${pct.toFixed(2)} · Enflasyon düşülmemiştir`;
    $("projChart").innerHTML = rows.map(r => `<div class="chart-col"><div class="chart-bar" style="height:${r.ann / max * 140}px"></div><span class="chart-lbl">${r.y}Y</span></div>`).join("");
    $("projTableBody").innerHTML = rows.map(r => `<tr><td>${r.y}. Yıl</td><td class="num">${fmt(r.p)}</td><td class="num pos">${fmt(r.ann)}</td><td class="num pos">${fmt(r.ann / 12)}</td><td class="num">${fmt(r.ann / 12 / t.fx, "USD")}</td></tr>`).join("");
  };

  function renderExtras() {
    const t = getTotals(), monthly = t.totalAnnDivTRY / 12, goal = state.goal || 0;
    const pct = goal ? monthly / goal * 100 : 0;
    $("goalInput").value = goal || "";
    $("goalBar").style.width = Math.min(100, pct) + "%";
    $("goalText").textContent = goal ? `Tahmini aylık ${fmt(monthly)}, hedefin %${pct.toFixed(1)} kadarı` : "Hedefini yaz, ne kadar yaklaştığını gör.";

    const now = new Date();
    const months = [...Array(12)].map((_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const sum = state.dividends.filter(x => x.date.startsWith(key))
        .reduce((s, x) => s + x.amount * (x.market === "US" ? x.fx || t.fx : 1), 0);
      return { sum, label: d.toLocaleDateString("tr-TR", { month: "short" }) };
    });
    const max = Math.max(...months.map(m => m.sum), 1);
    $("monthChart").innerHTML = months.map(m => `<div class="chart-col" onclick="toast('${m.label}: ${fmt(m.sum)}')"><div class="chart-bar" style="height:${m.sum / max * 120}px"></div><span class="chart-lbl">${m.label}</span></div>`).join("");

    $("calendar").innerHTML = [...Array(12)].map((_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      let total = 0;
      const names = state.assets.filter(a => a.qty > 0 && parseMonths(a.months).includes(d.getMonth() + 1)).map(a => {
        total += calcAnnualDiv(a) / parseMonths(a.months).length * (a.market === "US" ? t.fx : 1);
        return a.symbol;
      });
      return `<tr><td>${d.toLocaleDateString("tr-TR", { month: "long", year: "numeric" })}</td><td style="white-space:normal">${names.join(", ") || "-"}</td><td class="num">${total ? fmt(total) : ""}</td></tr>`;
    }).join("");

    $("txTable").innerHTML = [...(state.txs || [])].reverse().map(x => {
      const cur = x.market === "US" ? "USD" : "TRY";
      return `<tr><td>${x.date}</td><td>${x.symbol}</td><td>${x.type}</td><td class="num">${fmtNum(x.qty)} × ${fmt(x.price, cur)}</td><td class="num">${x.profit === undefined ? "" : "K/Z " + fmt(x.profit, cur)}</td><td><button class="btn-sm btn-danger" onclick="undoTx('${x.id}')">Geri al</button></td></tr>`;
    }).join("") || `<tr><td class="empty">Yeni alım ve satışların burada görünecek.</td></tr>`;

    document.querySelectorAll(".asset-actions").forEach(box => {
      const id = box.innerHTML.match(/openBuyModal\('([^']+)'\)/)?.[1];
      if (find(id)?.qty > 0) box.insertAdjacentHTML("beforeend", `<button class="btn-sm" onclick="openSell('${id}')">Satış</button>`);
    });
  }

  const oldRender = renderAll;
  renderAll = () => { oldRender(); renderExtras(); };
  renderAll();
})();
