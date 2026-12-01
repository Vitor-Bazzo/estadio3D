/* =========================================================
   stadiumData.js — Modelo de dados do estádio
   Arena Tech · Simulador de Ingressos + Engenharia de Arquibancadas
   ========================================================= */
(function (global) {
  'use strict';

  // Parâmetros gerais de engenharia (referência: Green Guide / NBR 9077 adaptado)
  const ENGINEERING = {
    fieldLength: 105,          // m (FIFA)
    fieldWidth: 68,            // m
    eyeHeight: 1.2,            // m altura do olho sentado acima do piso do degrau
    focalPointHeight: 0,       // m ponto focal na linha lateral (nível do gramado)
    flowRateStairs: 73,        // pessoas / metro / minuto em escadas (descendo)
    flowRateLevel: 109,        // pessoas / metro / minuto em piso plano
    walkingSpeed: 50,          // m/min em escadas (velocidade conservadora)
    targetEvacuation: 8,       // min — referência de tempo máximo de escoamento
    densityAlert: 0.9,         // 90% da capacidade
    cValue: { great: 90, good: 60 }, // mm — limites de isóptica (C-value)
    convenienceFee: 0.10       // 10% taxa de conveniência
  };

  /*
   * Cada setor:
   *  - rows / seatsPerRow: grade de assentos
   *  - firstRowDist: distância horizontal (m) da 1ª fileira até a linha de referência do campo
   *  - firstRowHeight: altura (m) do piso da 1ª fileira acima do gramado
   *  - riser / tread: espelho e piso do degrau da arquibancada (m)
   *  - vomitories: nº de vomitórios/escadas e largura útil (m)
   *  - pillars: colunas de assento onde há pilar de cobertura (obstrução)
   *  - pcdRows: fileiras com lugares PCD; pcdSeats: posições
   */
  const SECTORS = [
    {
      id: 'norte', name: 'Norte Popular', short: 'NORTE', side: 'north',
      color: '#22d3ee', basePrice: 60, gate: 'Portão A (Av. Norte)',
      rows: 14, seatsPerRow: 28,
      firstRowDist: 12, firstRowHeight: 1.0, riser: 0.40, tread: 0.80,
      vomitories: { count: 3, width: 1.8 },
      pillars: [], pcdRows: [0], pcdSeats: [0, 1, 26, 27],
      initialOccupancy: 1.0
    },
    {
      id: 'sul', name: 'Sul Visitante', short: 'SUL', side: 'south',
      color: '#f43f5e', basePrice: 70, gate: 'Portão C (Rua Sul) — entrada segregada',
      rows: 12, seatsPerRow: 24,
      firstRowDist: 14, firstRowHeight: 1.2, riser: 0.26, tread: 0.85,
      vomitories: { count: 2, width: 1.5 },
      pillars: [7, 16], pcdRows: [0], pcdSeats: [0, 23],
      initialOccupancy: 0.45
    },
    {
      id: 'leste', name: 'Leste Inferior', short: 'LESTE', side: 'east',
      color: '#a3e635', basePrice: 110, gate: 'Portão B (Av. Leste)',
      rows: 12, seatsPerRow: 26,
      firstRowDist: 8, firstRowHeight: 0.8, riser: 0.33, tread: 0.80,
      vomitories: { count: 3, width: 2.0 },
      pillars: [], pcdRows: [0, 11], pcdSeats: [0, 1, 24, 25],
      initialOccupancy: 0.62
    },
    {
      id: 'oeste', name: 'Oeste VIP / Camarotes', short: 'OESTE VIP', side: 'west',
      color: '#fbbf24', basePrice: 250, gate: 'Portão D (Esplanada VIP)',
      rows: 10, seatsPerRow: 20,
      firstRowDist: 10, firstRowHeight: 2.0, riser: 0.50, tread: 0.90,
      vomitories: { count: 2, width: 2.4 },
      pillars: [], pcdRows: [0], pcdSeats: [0, 19],
      initialOccupancy: 0.85
    }
  ];

  // PRNG determinístico (mulberry32) para ocupação inicial reproduzível
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rowLabel(i) { return String.fromCharCode(65 + i); }

  /* ---------- Engenharia: isóptica por assento ---------- */
  function computeIsoptic(sector, row, col) {
    const E = ENGINEERING;
    const R = sector.riser, T = sector.tread;
    // distância horizontal do olho até o ponto focal (linha lateral/fundo)
    const D = sector.firstRowDist + row * T;
    // altura do olho da fileira da frente em relação ao ponto focal
    const N = sector.firstRowHeight + (row - 1) * R + E.eyeHeight - E.focalPointHeight;
    // C-value (mm): quanto o olho fica acima da cabeça do espectador da frente
    // fórmula clássica: C = D(N+R)/(D+T) - N  (convertida p/ mm); 1ª fila sem obstrução
    const cValue = row === 0 ? 150 : ((D * (N + R)) / (D + T) - N) * 1000;

    // deslocamento lateral do assento em relação ao eixo do setor
    const half = (sector.seatsPerRow - 1) / 2;
    const lateral = (col - half) * 0.5; // 0,5 m por cadeira
    const isEnd = sector.side === 'north' || sector.side === 'south';
    const toCenterAxis = isEnd ? E.fieldLength / 2 : E.fieldWidth / 2;
    const horiz = toCenterAxis + D;
    const height = sector.firstRowHeight + row * R + E.eyeHeight;
    const distCenter = Math.sqrt(horiz * horiz + lateral * lateral + height * height);
    const rake = Math.atan(R / T) * 180 / Math.PI;           // inclinação da arquibancada
    const sightAngle = Math.atan(height / horiz) * 180 / Math.PI; // ângulo de visão p/ o centro

    let rating = 'Ótima';
    if (cValue < E.cValue.good) rating = 'Obstrução parcial';
    else if (cValue < E.cValue.great) rating = 'Boa';
    const pillar = sector.pillars.includes(col);
    if (pillar) rating = 'Obstrução parcial';
    if (rating === 'Ótima' && distCenter > 85) rating = 'Boa';

    return {
      distCenter: +distCenter.toFixed(1),
      rake: +rake.toFixed(1),
      sightAngle: +sightAngle.toFixed(1),
      cValue: Math.round(cValue),
      pillar,
      rating
    };
  }

  /* ---------- Construção do estado inicial ---------- */
  function buildStadium(seed) {
    const rand = mulberry32(seed || 2026);
    return SECTORS.map(def => {
      const seats = [];
      for (let r = 0; r < def.rows; r++) {
        for (let c = 0; c < def.seatsPerRow; c++) {
          const pcd = def.pcdRows.includes(r) && def.pcdSeats.includes(c);
          // fileiras centrais e da frente têm maior chance de estarem ocupadas
          const centerBias = 1 - Math.abs(c - def.seatsPerRow / 2) / def.seatsPerRow * 0.4;
          const p = def.initialOccupancy * centerBias * (pcd ? 0.4 : 1);
          seats.push({
            id: `${def.id}-${rowLabel(r)}${c + 1}`,
            row: r, col: c, label: `${rowLabel(r)}${c + 1}`,
            rowLabel: rowLabel(r), number: c + 1,
            pcd,
            status: rand() < p ? 'occupied' : 'available',
            iso: computeIsoptic(def, r, c)
          });
        }
      }
      return Object.assign({}, def, { seats, capacity: def.rows * def.seatsPerRow });
    });
  }

  /* ---------- Preço por assento (fileiras centrais/baixas mais caras) ---------- */
  function seatPrice(sector, seat) {
    let mult = 1;
    if (seat.iso.rating === 'Ótima') mult += 0.15;
    if (seat.iso.rating === 'Obstrução parcial') mult -= 0.2;
    return Math.round(sector.basePrice * mult);
  }

  /* ---------- Engenharia: evacuação ---------- */
  function computeEvacuation(sector, occupiedCount) {
    const E = ENGINEERING;
    const totalWidth = sector.vomitories.count * sector.vomitories.width;
    const flowTime = occupiedCount / (totalWidth * E.flowRateStairs);        // min — escoamento
    // percurso: maior distância horizontal até o vomitório mais próximo + descida
    const rowSpan = sector.seatsPerRow * 0.5 / (sector.vomitories.count * 2);
    const vertical = sector.rows * Math.hypot(sector.riser, sector.tread);
    const travelTime = (rowSpan + vertical) / E.walkingSpeed;              // min — deslocamento
    return {
      totalWidth: +totalWidth.toFixed(1),
      flowTime: +flowTime.toFixed(2),
      travelTime: +travelTime.toFixed(2),
      total: +(flowTime + travelTime).toFixed(2)
    };
  }

  global.StadiumData = { ENGINEERING, SECTORS, buildStadium, seatPrice, computeEvacuation, computeIsoptic };
})(window);
