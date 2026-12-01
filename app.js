/* =========================================================
   app.js — Lógica da aplicação (Vanilla JS)
   ========================================================= */
(function () {
  'use strict';
  const { ENGINEERING: E, buildStadium, seatPrice, computeEvacuation } = window.StadiumData;
  const S3D = window.Stadium3D;
  const STORAGE_KEY = 'arenaTech.v1';
  const $ = sel => document.querySelector(sel);
  const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  /* ---------------- Estado ---------------- */
  const state = {
    stadium: [],
    cart: [],            // { seatId, sectorId, type: 'inteira' | 'meia' | 'pcd' }
    purchased: [],       // ids comprados (persistidos)
    current: null,       // id do setor aberto
    xray: false,
    viewMode: '3d'       // '3d' | '2d'
  };

  function load() {
    state.stadium = buildStadium(2026);
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      state.purchased = Array.isArray(saved.purchased) ? saved.purchased : [];
    } catch (_) { state.purchased = []; }
    state.purchased.forEach(id => { const s = findSeat(id); if (s) s.seat.status = 'occupied'; });
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ purchased: state.purchased })); } catch (_) { /* modo privado */ }
  }

  const sectorById = id => state.stadium.find(s => s.id === id);
  function findSeat(seatId) {
    for (const sector of state.stadium) {
      const seat = sector.seats.find(x => x.id === seatId);
      if (seat) return { sector, seat };
    }
    return null;
  }
  const inCart = id => state.cart.some(c => c.seatId === id);
  const occupiedCount = sector => sector.seats.filter(s => s.status === 'occupied').length;

  function icons() { if (window.lucide) window.lucide.createIcons(); }

  /* ---------------- Nível 1: planta SVG ---------------- */
  const SHAPES = {
    // campo vertical: x 285–515, y 100–460
    norte: { pts: '285,88 515,88 560,20 240,20', lx: 400, ly: 52 },
    sul:   { pts: '285,472 515,472 560,540 240,540', lx: 400, ly: 506 },
    leste: { pts: '527,100 527,460 700,515 700,45', lx: 614, ly: 280 },
    oeste: { pts: '273,100 273,460 100,515 100,45', lx: 186, ly: 280 }
  };

  function fieldSvg() {
    const stripes = Array.from({ length: 8 }, (_, i) =>
      `<rect x="285" y="${100 + i * 45}" width="230" height="45" fill="${i % 2 ? '#15803d' : '#16a34a'}" opacity="${i % 2 ? 1 : .85}"/>`).join('');
    const line = 'stroke="rgba(255,255,255,.75)" stroke-width="2" fill="none"';
    return `
      <rect x="40" y="8" width="720" height="544" rx="80" fill="#0f172a" stroke="rgba(148,163,184,.2)"/>
      ${stripes}
      <rect x="295" y="110" width="210" height="340" ${line}/>
      <line x1="295" y1="280" x2="505" y2="280" ${line}/>
      <circle cx="400" cy="280" r="34" ${line}/>
      <circle cx="400" cy="280" r="3" fill="#fff"/>
      <rect x="345" y="110" width="110" height="50" ${line}/>
      <rect x="345" y="400" width="110" height="50" ${line}/>
      <rect x="375" y="110" width="50" height="18" ${line}/>
      <rect x="375" y="432" width="50" height="18" ${line}/>
      <rect x="380" y="103" width="40" height="7" fill="#fff" opacity=".8"/>
      <rect x="380" y="450" width="40" height="7" fill="#fff" opacity=".8"/>`;
  }

  function renderOverview() {
    const svg = $('#stadiumSvg');
    let html = fieldSvg();
    state.stadium.forEach(sec => {
      const sh = SHAPES[sec.id];
      const occ = occupiedCount(sec) / sec.capacity;
      const alert = occ >= E.densityAlert;
      html += `<polygon class="sector-shape" data-id="${sec.id}" tabindex="0" role="button"
        aria-label="${sec.name}, ${Math.round(occ * 100)}% ocupado" points="${sh.pts}" fill="${sec.color}"/>
        <text class="sector-label" x="${sh.lx}" y="${sh.ly - 6}" text-anchor="middle">${sec.short}</text>
        <text class="sector-sub" x="${sh.lx}" y="${sh.ly + 10}" text-anchor="middle">${brl(sec.basePrice)}+ · ${Math.round(occ * 100)}%</text>`;
      if (alert) html += `<circle class="svg-alert" cx="${sh.lx}" cy="${sh.ly + 26}" r="6"/>`;
      if (state.xray) {
        const ev = computeEvacuation(sec, occupiedCount(sec));
        html += `<text x="${sh.lx}" y="${sh.ly + 44}" text-anchor="middle" fill="#22d3ee" font-size="12" font-weight="800">⏱ ${ev.total.toFixed(1)} min</text>`;
      }
    });
    svg.innerHTML = html;
    svg.querySelectorAll('.sector-shape').forEach(p => {
      p.addEventListener('click', () => openSector(p.dataset.id));
      p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSector(p.dataset.id); } });
    });

    $('#sectorCards').innerHTML = state.stadium.map(sec => {
      const occ = occupiedCount(sec);
      const pct = occ / sec.capacity;
      const free = sec.capacity - occ;
      return `<div class="sector-card" style="--c:${sec.color}" data-id="${sec.id}" tabindex="0" role="button">
        <h3>${sec.name}</h3>
        <div class="row"><span>A partir de</span><strong style="color:var(--text)">${brl(Math.round(sec.basePrice * .8))}</strong></div>
        <div class="row"><span>Livres</span><span>${free} / ${sec.capacity}</span></div>
        <div class="bar ${pct >= E.densityAlert ? 'alert' : ''}"><span style="width:${(pct * 100).toFixed(1)}%"></span></div>
      </div>`;
    }).join('');
    document.querySelectorAll('.sector-card').forEach(c => {
      c.addEventListener('click', () => openSector(c.dataset.id));
      c.addEventListener('keydown', e => { if (e.key === 'Enter') openSector(c.dataset.id); });
    });
  }

  /* ---------------- Nível 2: mapa de assentos ---------------- */
  function setViewMode(mode) {
    if (mode === '3d' && (!S3D || !S3D.ready)) mode = '2d';
    state.viewMode = mode;
    $('#stage3dWrap').classList.toggle('hidden', mode !== '3d');
    $('#stadiumSvg').classList.toggle('hidden', mode !== '2d');
    $('#btnMode3d').classList.toggle('active', mode === '3d');
    $('#btnMode2d').classList.toggle('active', mode === '2d');
    $('#mapSubtitle').textContent = mode === '3d'
      ? 'Arraste para rotacionar, use o scroll para zoom e clique em um setor ou assento.'
      : 'Clique em um setor para ver o mapa de assentos.';
    if (mode === '3d' && S3D) { S3D.resize(); S3D.syncState(state.stadium, state.cart, E); }
  }

  function openSector(id) {
    state.current = id;
    const sec = sectorById(id);
    $('#overview').classList.add('hidden');
    $('#seatView').classList.remove('hidden');
    $('#viewSwitch').classList.add('hidden');
    $('#btnBack').classList.remove('hidden');
    $('#mapTitle').innerHTML = `<span style="color:${sec.color}">●</span> ${sec.name}`;
    $('#mapSubtitle').textContent = `${sec.gate} · ${sec.rows} fileiras × ${sec.seatsPerRow} assentos · degrau ${sec.riser.toFixed(2)} m × ${sec.tread.toFixed(2)} m`;
    renderSeats();
    resetIso();
    renderXray();
  }

  function backToOverview() {
    state.current = null;
    $('#overview').classList.remove('hidden');
    $('#seatView').classList.add('hidden');
    $('#viewSwitch').classList.remove('hidden');
    $('#btnBack').classList.add('hidden');
    $('#mapTitle').textContent = 'Visão geral do estádio';
    setViewMode(state.viewMode);
    renderOverview();
    renderXray();
    if (state.viewMode === '3d' && S3D) S3D.focusPreset('overview');
  }

  function renderSeats() {
    const sec = sectorById(state.current);
    if (!sec) return;
    const block = Math.ceil(sec.seatsPerRow / sec.vomitories.count);
    let html = '';
    // fileira A (mais próxima do campo) no topo, logo abaixo da faixa do campo
    for (let r = 0; r < sec.rows; r++) {
      const rowSeats = sec.seats.filter(s => s.row === r);
      html += `<div class="seat-row"><span class="row-tag">${rowSeats[0].rowLabel}</span>`;
      rowSeats.forEach(s => {
        const cls = ['seat'];
        if (s.status === 'occupied') cls.push('occupied');
        else if (inCart(s.id)) cls.push('selected');
        if (s.pcd) cls.push('pcd');
        if (s.iso.pillar) cls.push('pillar');
        if (s.col > 0 && s.col % block === 0) cls.push('aisle');
        const label = `Fileira ${s.rowLabel}, assento ${s.number}${s.pcd ? ', PCD' : ''}${s.status === 'occupied' ? ', ocupado' : ''}`;
        html += `<button class="${cls.join(' ')}" data-id="${s.id}" aria-label="${label}" title="${label}"
          ${s.status === 'occupied' ? 'disabled' : ''}>${s.pcd ? '♿' : s.number}</button>`;
      });
      html += `<span class="row-tag">${rowSeats[0].rowLabel}</span></div>`;
    }
    const grid = $('#seatGrid');
    grid.innerHTML = html;
  }

  function onSeatGridClick(e) {
    const btn = e.target.closest('.seat');
    if (!btn || btn.disabled) return;
    toggleSeat(btn.dataset.id);
  }
  function onSeatGridHover(e) {
    const btn = e.target.closest('.seat');
    if (btn) showIso(btn.dataset.id);
  }

  function toggleSeat(id) {
    const found = findSeat(id);
    if (!found || found.seat.status === 'occupied') return;
    const idx = state.cart.findIndex(c => c.seatId === id);
    if (idx >= 0) state.cart.splice(idx, 1);
    else state.cart.push({ seatId: id, sectorId: found.sector.id, type: found.seat.pcd ? 'pcd' : 'inteira' });
    if (state.current) renderSeats();
    showIso(id);
    renderCart();
    renderXray();
    if (S3D && S3D.ready) S3D.syncState(state.stadium, state.cart, E);
  }

  /* ---------------- Isóptica ---------------- */
  function resetIso() {
    $('#isoPanel').innerHTML = `<div class="iso-empty muted"><i data-lucide="eye"></i> Passe o mouse sobre um assento para ver a isóptica.</div>`;
    icons();
  }
  function ratingBadge(r) {
    return r === 'Ótima' ? 'ok' : r === 'Boa' ? 'amber' : 'warn';
  }
  function showIso(id) {
    const f = findSeat(id);
    if (!f) return;
    const { sector: sec, seat } = f;
    const i = seat.iso;
    const evac = computeEvacuation(sec, occupiedCount(sec));
    $('#isoPanel').innerHTML = `
      <div class="iso-head">
        <strong>Isóptica · ${sec.short} · Fileira ${seat.rowLabel} · Assento ${seat.number} ${seat.pcd ? '<span class="badge">PCD</span>' : ''}</strong>
        <div style="display:flex;gap:8px;align-items:center">
          <button class="btn btn-sm" id="btnSeatPov" type="button" title="Ver o campo exatamente deste assento em 3D"><i data-lucide="eye"></i> POV 3D</button>
          <span class="badge ${ratingBadge(i.rating)}">${i.rating}${i.pillar ? ' · pilar de cobertura' : ''}</span>
        </div>
      </div>
      <div class="iso-grid">
        <div><div class="k">Dist. centro do campo</div><div class="v">${i.distCenter} m</div></div>
        <div><div class="k">Inclinação arquibancada</div><div class="v">${i.rake}°</div></div>
        <div><div class="k">Ângulo de visão</div><div class="v">${i.sightAngle}°</div></div>
        <div><div class="k">C-value</div><div class="v">${i.cValue} mm</div></div>
        <div><div class="k">Preço inteira</div><div class="v">${brl(seatPrice(sec, seat))}</div></div>
      </div>
      ${sectionSvg(sec, seat)}
      <div class="xray-note">C-value = D(N+R)/(D+T) − N · Ótima ≥ ${E.cValue.great} mm · Boa ≥ ${E.cValue.good} mm · Evacuação atual do setor: <strong>${evac.total.toFixed(1)} min</strong></div>`;
    const povBtn = $('#btnSeatPov');
    if (povBtn) {
      povBtn.addEventListener('click', () => {
        if (!S3D || !S3D.ready) { toast('Modo 3D indisponível.'); return; }
        backToOverview();
        setViewMode('3d');
        S3D.focusPreset('seat', seat.id);
        toast(`Visão do assento ${seat.label} (${sec.short}) · Isóptica: ${i.rating}`);
      });
    }
    icons();
  }

  // Corte transversal simplificado da arquibancada com a linha de visada
  function sectionSvg(sec, seat) {
    const W = 600, H = 70, scale = 4.2;
    const ox = 30, oy = H - 8;
    let steps = `M${ox},${oy} `;
    let x = ox + sec.firstRowDist * scale * 0.5, y = oy - sec.firstRowHeight * scale * 2;
    steps += `L${x},${oy} L${x},${y} `;
    const pts = [];
    for (let r = 0; r < sec.rows; r++) {
      pts.push([x + sec.tread * scale * 0.5, y]);
      x += sec.tread * scale * 2.2; steps += `L${x},${y} `;
      if (r < sec.rows - 1) { y -= sec.riser * scale * 2; steps += `L${x},${y} `; }
    }
    const p = pts[seat.row];
    const eyeY = p[1] - E.eyeHeight * scale * 2;
    return `<svg class="iso-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMid meet">
      <rect x="0" y="${oy}" width="${ox + 10}" height="4" fill="#15803d"/>
      <path d="${steps}" fill="none" stroke="#64748b" stroke-width="2"/>
      <line x1="${ox}" y1="${oy}" x2="${p[0]}" y2="${eyeY}" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="4 3"/>
      <circle cx="${p[0]}" cy="${eyeY}" r="4" fill="#f59e0b"/>
      <circle cx="${ox}" cy="${oy}" r="3" fill="#fff"/>
      <text x="${ox}" y="12" fill="#94a3b8" font-size="10">corte da arquibancada · linha de visada até o ponto focal</text>
    </svg>`;
  }

  /* ---------------- Carrinho ---------------- */
  function unitPrice(item) {
    const f = findSeat(item.seatId);
    const full = seatPrice(f.sector, f.seat);
    return item.type === 'inteira' ? full : full * 0.5;
  }
  function totals() {
    const subtotal = state.cart.reduce((a, it) => a + unitPrice(it), 0);
    const fee = subtotal * E.convenienceFee;
    return { subtotal, fee, total: subtotal + fee };
  }

  function renderCart() {
    const list = $('#cartList');
    $('#cartCount').textContent = state.cart.length;
    if (!state.cart.length) {
      list.innerHTML = `<li class="cart-empty"><i data-lucide="armchair"></i><br/>Nenhum assento selecionado.<br/>Escolha um setor no mapa.</li>`;
    } else {
      list.innerHTML = state.cart.map(it => {
        const { sector, seat } = findSeat(it.seatId);
        return `<li class="cart-item" style="--c:${sector.color}">
          <div class="top"><span class="title">${sector.name}</span>
            <button class="remove" data-remove="${it.seatId}" aria-label="Remover assento ${seat.label}"><i data-lucide="trash-2"></i></button></div>
          <div class="meta">Fileira ${seat.rowLabel} · Assento ${seat.number} · Visibilidade ${seat.iso.rating}</div>
          <div class="bottom">
            <select data-type="${it.seatId}" aria-label="Tipo de ingresso">
              <option value="inteira" ${it.type === 'inteira' ? 'selected' : ''}>Inteira</option>
              <option value="meia" ${it.type === 'meia' ? 'selected' : ''}>Meia-entrada (50%)</option>
              <option value="pcd" ${it.type === 'pcd' ? 'selected' : ''}>PCD (50%)</option>
            </select>
            <span class="price">${brl(unitPrice(it))}</span>
          </div></li>`;
      }).join('');
    }
    const t = totals();
    $('#subtotal').textContent = brl(t.subtotal);
    $('#fee').textContent = brl(t.fee);
    $('#total').textContent = brl(t.total);
    $('#btnCheckout').disabled = !state.cart.length;
    icons();
  }

  function onCartClick(e) {
    const rm = e.target.closest('[data-remove]');
    if (rm) toggleSeat(rm.dataset.remove);
  }
  function onCartChange(e) {
    const sel = e.target.closest('select[data-type]');
    if (!sel) return;
    const it = state.cart.find(c => c.seatId === sel.dataset.type);
    if (it) { it.type = sel.value; renderCart(); }
  }

  /* ---------------- Raio-X ---------------- */
  function renderXray() {
    const panel = $('#xrayPanel');
    document.body.classList.toggle('xray-on', state.xray);
    $('#btnXray').setAttribute('aria-pressed', String(state.xray));
    if (!state.xray) { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    const rows = state.stadium.map(sec => {
      const occ = occupiedCount(sec);
      const pending = state.cart.filter(c => c.sectorId === sec.id).length;
      const pct = occ / sec.capacity;
      const ev = computeEvacuation(sec, occ);
      const evPend = computeEvacuation(sec, occ + pending);
      const alert = pct >= E.densityAlert;
      const evClass = ev.total > E.targetEvacuation ? 'warn' : ev.total > E.targetEvacuation * 0.75 ? 'amber' : 'ok';
      return `<tr class="${alert ? 'alert' : ''} ${sec.id === state.current ? 'current' : ''}">
        <td><span style="color:${sec.color}">●</span> ${sec.name}</td>
        <td>${occ} / ${sec.capacity}
          <div class="bar ${alert ? 'alert' : ''}" style="--c:${sec.color}"><span style="width:${(pct * 100).toFixed(1)}%"></span></div></td>
        <td><strong>${(pct * 100).toFixed(1)}%</strong></td>
        <td>${sec.vomitories.count} × ${sec.vomitories.width.toFixed(1)} m = ${ev.totalWidth} m</td>
        <td><span class="badge ${evClass}">${ev.total.toFixed(2)} min</span>
          ${pending ? `<div class="muted" style="font-size:11px;margin-top:3px">c/ carrinho: ${evPend.total.toFixed(2)} min</div>` : ''}</td>
        <td>${alert ? '<span class="badge warn">⚠ Alta densidade</span>' : '<span class="badge ok">Normal</span>'}</td>
      </tr>`;
    }).join('');
    const totalCap = state.stadium.reduce((a, s) => a + s.capacity, 0);
    const totalOcc = state.stadium.reduce((a, s) => a + occupiedCount(s), 0);
    panel.innerHTML = `
      <h3><i data-lucide="scan-line"></i> Raio-X Estrutural e Fluxo</h3>
      <p class="muted">Lotação total: <strong style="color:var(--text)">${totalOcc} / ${totalCap}</strong> (${(totalOcc / totalCap * 100).toFixed(1)}%)</p>
      <table class="xray-table">
        <thead><tr><th>Setor</th><th>Ocupação</th><th>%</th><th>Vomitórios (largura útil)</th><th>Evacuação</th><th>Status</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="xray-note">Tempo de evacuação = N / (L × ${E.flowRateStairs} pess/m/min) + tempo de percurso (${E.walkingSpeed} m/min),
        onde N = torcedores alocados e L = largura total dos vomitórios/escadas. Referência de escoamento: ${E.targetEvacuation} min.
        Alerta de alta densidade a partir de ${E.densityAlert * 100}% da capacidade.</p>`;
    icons();
  }

  /* ---------------- Checkout ---------------- */
  function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function qrSvg(text) {
    const n = 21; let h = hash(text); const cells = [];
    const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
    const finder = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (finder(x, y)) continue;
      if (rnd() > 0.52) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    }
    const fp = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
    return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-label="QR Code simulado"><g fill="#0b1120">${fp(0, 0)}${fp(n - 7, 0)}${fp(0, n - 7)}${cells.join('')}</g></svg>`;
  }

  function openCheckout() {
    if (!state.cart.length) return;
    const order = 'AT-' + Date.now().toString(36).toUpperCase();
    const typeLabel = { inteira: 'Inteira', meia: 'Meia-entrada', pcd: 'PCD' };
    const tickets = state.cart.map((it, i) => {
      const { sector, seat } = findSeat(it.seatId);
      return `<div class="ticket" style="--c:${sector.color}">
        <div>
          <h4>${sector.name}</h4>
          <dl>
            <div><dt>Fileira</dt><dd>${seat.rowLabel}</dd></div>
            <div><dt>Assento</dt><dd>${seat.number}</dd></div>
            <div><dt>Tipo</dt><dd>${typeLabel[it.type]}</dd></div>
            <div><dt>Portão recomendado</dt><dd>${sector.gate}</dd></div>
            <div><dt>Visibilidade</dt><dd>${seat.iso.rating}</dd></div>
            <div><dt>Valor</dt><dd>${brl(unitPrice(it))}</dd></div>
            <div><dt>Distância ao centro</dt><dd>${seat.iso.distCenter} m</dd></div>
            <div><dt>Pedido</dt><dd>${order}-${i + 1}</dd></div>
            <div><dt>Abertura portões</dt><dd>14h00</dd></div>
          </dl>
        </div>
        ${qrSvg(order + it.seatId)}
      </div>`;
    }).join('');
    const t = totals();
    $('#ticketBody').innerHTML = tickets +
      `<div class="ticket-summary"><span>Subtotal ${brl(t.subtotal)} + taxa ${brl(t.fee)}</span><strong>Total ${brl(t.total)}</strong></div>`;
    $('#modal').classList.remove('hidden');
    $('#btnConfirm').focus();
  }
  function closeModal() { $('#modal').classList.add('hidden'); }

  function confirmPurchase() {
    const n = state.cart.length;
    state.cart.forEach(it => {
      const f = findSeat(it.seatId);
      if (f) { f.seat.status = 'occupied'; state.purchased.push(it.seatId); }
    });
    state.cart = [];
    save();
    closeModal();
    refreshAll();
    toast(`✔ Compra confirmada! ${n} ingresso(s) emitido(s). Assentos marcados como ocupados.`);
  }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 3500);
  }

  function refreshAll() {
    if (state.current) { renderSeats(); resetIso(); } else renderOverview();
    renderCart();
    renderXray();
    if (S3D && S3D.ready) {
      S3D.setXrayMode(state.xray);
      S3D.syncState(state.stadium, state.cart, E);
    }
  }

  /* ---------------- Init ---------------- */
  function init3D() {
    if (!S3D) return setViewMode('2d');
    const ok = S3D.init({
      canvas: $('#stadium3dCanvas'),
      tooltip: $('#tooltip3d'),
      stadium: state.stadium,
      cart: state.cart,
      engineering: E,
      callbacks: {
        onSeatClick: id => toggleSeat(id),
        onSectorClick: id => openSector(id),
        onSectorHover: id => {
          const sec = sectorById(id);
          if (!sec) return '';
          const occ = occupiedCount(sec);
          const pct = Math.round((occ / sec.capacity) * 100);
          const ev = computeEvacuation(sec, occ);
          return `<strong style="color:${sec.color}">${sec.name}</strong>
            A partir de ${brl(Math.round(sec.basePrice * 0.8))}<br/>
            Ocupação: <b>${pct}%</b> (${sec.capacity - occ} livres)<br/>
            ${state.xray ? `Evacuação: <b>${ev.total.toFixed(2)} min</b><br/>` : ''}
            <span class="muted">Clique para abrir mapa de assentos</span>`;
        },
        onSeatHover: () => { if (S3D && S3D.ready) S3D.syncState(state.stadium, state.cart, E); },
        onHoverClear: () => { if (S3D && S3D.ready) S3D.syncState(state.stadium, state.cart, E); }
      }
    });
    setViewMode(ok ? '3d' : '2d');
  }

  function init() {
    load();
    $('#seatGrid').addEventListener('click', onSeatGridClick);
    $('#seatGrid').addEventListener('mouseover', onSeatGridHover);
    $('#seatGrid').addEventListener('focusin', onSeatGridHover);
    $('#cartList').addEventListener('click', onCartClick);
    $('#cartList').addEventListener('change', onCartChange);
    $('#btnBack').addEventListener('click', backToOverview);
    $('#btnMode3d').addEventListener('click', () => setViewMode('3d'));
    $('#btnMode2d').addEventListener('click', () => setViewMode('2d'));
    document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => S3D && S3D.focusPreset(b.dataset.cam)));
    $('#btnAutoRotate').addEventListener('click', e => {
      if (!S3D) return;
      const next = !S3D.autoRotate;
      S3D.setAutoRotate(next);
      e.currentTarget.setAttribute('aria-pressed', String(next));
    });
    $('#btnLighting').addEventListener('click', e => {
      if (!S3D) return;
      const next = !S3D.nightMode;
      S3D.setNightMode(next);
      e.currentTarget.setAttribute('aria-pressed', String(next));
      e.currentTarget.innerHTML = next ? '<i data-lucide="moon"></i> Noturno' : '<i data-lucide="sun"></i> Dia';
      icons();
    });
    $('#btnRoof').addEventListener('click', e => {
      if (!S3D) return;
      const next = !S3D.showRoof;
      S3D.setRoofVisible(next);
      e.currentTarget.setAttribute('aria-pressed', String(next));
    });
    $('#btnXray').addEventListener('click', () => {
      state.xray = !state.xray;
      renderXray();
      if (!state.current) renderOverview();
      if (S3D && S3D.ready) S3D.setXrayMode(state.xray);
    });
    $('#btnReset').addEventListener('click', () => {
      if (!confirm('Restaurar a ocupação inicial do estádio e limpar o carrinho?')) return;
      state.purchased = []; state.cart = []; save(); load();
      if (S3D && S3D.ready) {
        // atualiza referências dos assentos no motor 3D
        S3D.seatRecords.forEach(r => { const f = findSeat(r.seat.id); if (f) r.seat = f.seat; });
      }
      refreshAll();
      toast('Estádio restaurado.');
    });
    $('#btnCheckout').addEventListener('click', openCheckout);
    $('#btnConfirm').addEventListener('click', confirmPurchase);
    $('#btnCancel').addEventListener('click', closeModal);
    $('#btnCloseModal').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
    renderOverview();
    renderCart();
    renderXray();
    init3D();
    icons();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // Lucide carrega com defer; re-renderiza ícones quando estiver pronto
  window.addEventListener('load', icons);
})();
