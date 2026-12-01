/* =========================================================
   stadium3d.js — Motor 3D do Estádio (Three.js + OrbitControls)
   ========================================================= */
(function (global) {
  'use strict';

  const Stadium3D = {
    ready: false,
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    seatMesh: null,
    seatRecords: [],      // índice da instância -> { sector, seat, pos, rotY }
    seatIndexById: {},    // seatId -> índice
    sectorMeshes: [],     // meshes clicáveis dos setores
    standMaterials: [],   // materiais das arquibancadas (p/ modo Raio-X)
    vomitoryMeshes: [],   // escadas/vomitórios (destaque no Raio-X)
    alertRings: {},       // sectorId -> mesh de alerta (>90%)
    roofGroup: null,
    floodLights: [],
    ambientLight: null,
    sunLight: null,
    raycaster: null,
    pointer: null,
    hoverIdx: -1,
    hoverSectorId: null,
    camAnim: null,        // { fromPos, toPos, fromTarget, toTarget, t }
    nightMode: true,
    showRoof: true,
    xrayMode: false,
    autoRotate: false,
    callbacks: {},
    canvas: null,
    tooltip: null,

    init(opts) {
      if (!global.THREE || !global.THREE.OrbitControls) return false;
      this.canvas = opts.canvas;
      this.tooltip = opts.tooltip;
      this.callbacks = opts.callbacks || {};

      const THREE = global.THREE;
      const w = this.canvas.clientWidth || 800;
      const h = this.canvas.clientHeight || 500;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x060b16);
      this.scene.fog = new THREE.FogExp2(0x060b16, 0.0028);

      this.camera = new THREE.PerspectiveCamera(45, w / h, 0.5, 600);
      this.camera.position.set(95, 76, 108);

      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.controls = new THREE.OrbitControls(this.camera, this.canvas);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.07;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.025;
      this.controls.minDistance = 10;
      this.controls.maxDistance = 240;
      this.controls.target.set(0, 2, 0);

      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2(-99, -99);

      this._buildLights();
      this._buildField();
      this._buildStadiumStructure(opts.stadium, opts.engineering);
      this._buildSeats(opts.stadium, opts.engineering);
      this._buildRoofAndTowers();
      this._bindEvents();

      this.ready = true;
      this.syncState(opts.stadium, opts.cart || [], opts.engineering);
      this._animate();
      return true;
    },

    /* ---------------- Iluminação ---------------- */
    _buildLights() {
      const THREE = global.THREE;
      this.ambientLight = new THREE.AmbientLight(0x94a3b8, 0.75);
      this.scene.add(this.ambientLight);

      this.sunLight = new THREE.DirectionalLight(0xffffff, 0.85);
      this.sunLight.position.set(70, 110, 60);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 20;
      this.sunLight.shadow.camera.far = 260;
      const d = 95;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.scene.add(this.sunLight);

      const corners = [[-48, 42, -66], [48, 42, -66], [-48, 42, 66], [48, 42, 66]];
      corners.forEach(([x, y, z]) => {
        const spot = new THREE.SpotLight(0xe0f2fe, 1.15, 220, Math.PI / 4, 0.45, 1.1);
        spot.position.set(x, y, z);
        spot.target.position.set(0, 0, 0);
        this.scene.add(spot);
        this.scene.add(spot.target);
        this.floodLights.push(spot);
      });
    },

    setNightMode(isNight) {
      this.nightMode = isNight;
      if (!this.ready) return;
      this.scene.background.setHex(isNight ? 0x060b16 : 0x1e3a5f);
      this.scene.fog.color.setHex(isNight ? 0x060b16 : 0x1e3a5f);
      this.ambientLight.intensity = isNight ? 0.65 : 1.05;
      this.sunLight.intensity = isNight ? 0.65 : 1.35;
      this.floodLights.forEach(l => { l.intensity = isNight ? 1.25 : 0.15; });
    },

    setRoofVisible(visible) {
      this.showRoof = visible;
      if (this.roofGroup) this.roofGroup.visible = visible && !this.xrayMode;
    },

    setAutoRotate(on) {
      this.autoRotate = on;
      if (this.controls) {
        this.controls.autoRotate = on;
        this.controls.autoRotateSpeed = 1.2;
      }
    },

    setXrayMode(on) {
      this.xrayMode = on;
      if (!this.ready) return;
      this.standMaterials.forEach(m => {
        m.transparent = on;
        m.opacity = on ? 0.28 : 1.0;
        m.wireframe = on;
        m.needsUpdate = true;
      });
      this.vomitoryMeshes.forEach(m => {
        m.material.emissiveIntensity = on ? 1.2 : 0.2;
        m.scale.set(on ? 1.25 : 1, 1, on ? 1.25 : 1);
      });
      if (this.roofGroup) this.roofGroup.visible = this.showRoof && !on;
    },

    /* ---------------- Campo de Futebol ---------------- */
    _fieldTexture() {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 1536;
      const ctx = c.getContext('2d');

      // Listras de grama
      const stripes = 14;
      const sh = c.height / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#169445';
        ctx.fillRect(0, i * sh, c.width, sh);
      }

      // Linhas FIFA proporcionais (68m x 105m)
      const padX = 48, padY = 48;
      const fw = c.width - padX * 2;
      const fh = c.height - padY * 2;
      const sx = fw / 68, sy = fh / 105;

      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 6;
      ctx.strokeRect(padX, padY, fw, fh);

      // Meio-campo
      const midY = padY + fh / 2;
      ctx.beginPath(); ctx.moveTo(padX, midY); ctx.lineTo(padX + fw, midY); ctx.stroke();
      ctx.beginPath(); ctx.arc(c.width / 2, midY, 9.15 * sx, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(c.width / 2, midY, 6, 0, Math.PI * 2); ctx.fill();

      // Áreas (Norte e Sul)
      const drawBox = (top) => {
        const y0 = top ? padY : padY + fh;
        const dir = top ? 1 : -1;
        // Grande área (40.32m x 16.5m)
        const gw = 40.32 * sx, gh = 16.5 * sy;
        ctx.strokeRect(c.width / 2 - gw / 2, top ? y0 : y0 - gh, gw, gh);
        // Pequena área (18.32m x 5.5m)
        const pw = 18.32 * sx, ph = 5.5 * sy;
        ctx.strokeRect(c.width / 2 - pw / 2, top ? y0 : y0 - ph, pw, ph);
        // Marca do pênalti (11m) e meia-lua
        const penY = y0 + dir * 11 * sy;
        ctx.beginPath(); ctx.arc(c.width / 2, penY, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.arc(c.width / 2, penY, 9.15 * sx, top ? 0.65 : Math.PI + 0.65, top ? Math.PI - 0.65 : Math.PI * 2 - 0.65);
        ctx.stroke();
      };
      drawBox(true);
      drawBox(false);

      const tex = new global.THREE.CanvasTexture(c);
      tex.anisotropy = 8;
      return tex;
    },

    _buildField() {
      const THREE = global.THREE;
      // Piso externo / área técnica
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(156, 1.2, 184),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
      );
      base.position.y = -0.65;
      base.receiveShadow = true;
      this.scene.add(base);

      // Tapete verde ao redor das linhas
      const apron = new THREE.Mesh(
        new THREE.PlaneGeometry(76, 114),
        new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.95 })
      );
      apron.rotation.x = -Math.PI / 2;
      apron.position.y = 0.01;
      apron.receiveShadow = true;
      this.scene.add(apron);

      // Gramado oficial (68m x 105m + margens)
      const pitch = new THREE.Mesh(
        new THREE.PlaneGeometry(72, 110),
        new THREE.MeshStandardMaterial({ map: this._fieldTexture(), roughness: 0.85 })
      );
      pitch.rotation.x = -Math.PI / 2;
      pitch.position.y = 0.03;
      pitch.receiveShadow = true;
      this.scene.add(pitch);

      // Traves (Norte z = -52.5, Sul z = +52.5)
      const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.4, roughness: 0.3 });
      const netMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.25 });
      [-52.5, 52.5].forEach(z => {
        const dir = z < 0 ? -1 : 1;
        const g = new THREE.Group();
        const postGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.44, 8);
        [-3.66, 3.66].forEach(x => {
          const p = new THREE.Mesh(postGeo, postMat);
          p.position.set(x, 1.22, z);
          g.add(p);
        });
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7.44, 8), postMat);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 2.44, z);
        g.add(bar);

        const net = new THREE.Mesh(new THREE.BoxGeometry(7.32, 2.44, 2.0), netMat);
        net.position.set(0, 1.22, z + dir * 1.0);
        g.add(net);
        this.scene.add(g);
      });
    },

    /* ---------------- Arquibancadas e Estrutura ---------------- */
    _seatTransform(sec, E, row, col) {
      const isEnd = sec.side === 'north' || sec.side === 'south';
      const dir = (sec.side === 'north' || sec.side === 'west') ? -1 : 1;
      const toCenter = isEnd ? E.fieldLength / 2 : E.fieldWidth / 2;
      const dist = toCenter + sec.firstRowDist + row * sec.tread;
      const y = sec.firstRowHeight + row * sec.riser;
      const span = isEnd ? 64 : 96;
      const pitch = span / sec.seatsPerRow;
      const lat = (col - (sec.seatsPerRow - 1) / 2) * pitch;
      if (isEnd) {
        return { x: lat, y, z: dir * dist, rotY: dir < 0 ? 0 : Math.PI, pitch };
      }
      return { x: dir * dist, y, z: lat, rotY: dir < 0 ? Math.PI / 2 : -Math.PI / 2, pitch };
    },

    _buildStadiumStructure(stadium, E) {
      const THREE = global.THREE;
      stadium.forEach(sec => {
        const isEnd = sec.side === 'north' || sec.side === 'south';
        const dir = (sec.side === 'north' || sec.side === 'west') ? -1 : 1;
        const toCenter = isEnd ? E.fieldLength / 2 : E.fieldWidth / 2;
        const span = isEnd ? 68 : 100;
        const standMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.1 });
        this.standMaterials.push(standMat);

        const group = new THREE.Group();
        const colHex = parseInt(sec.color.replace('#', ''), 16);

        // Degraus reais da arquibancada
        for (let r = 0; r < sec.rows; r++) {
          const dist = toCenter + sec.firstRowDist + r * sec.tread;
          const h = sec.firstRowHeight + r * sec.riser;
          const stepGeo = isEnd
            ? new THREE.BoxGeometry(span, h, sec.tread + 0.05)
            : new THREE.BoxGeometry(sec.tread + 0.05, h, span);
          const step = new THREE.Mesh(stepGeo, standMat);
          step.position.set(isEnd ? 0 : dir * dist, h / 2, isEnd ? dir * dist : 0);
          step.receiveShadow = true;
          step.castShadow = true;
          step.userData = { sectorId: sec.id };
          group.add(step);
          this.sectorMeshes.push(step);
        }

        // Faixa de identidade com a cor do setor na mureta frontal
        const frontDist = toCenter + sec.firstRowDist - sec.tread * 0.55;
        const stripeGeo = isEnd
          ? new THREE.BoxGeometry(span, 0.45, 0.3)
          : new THREE.BoxGeometry(0.3, 0.45, span);
        const stripeMat = new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.25 });
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.set(isEnd ? 0 : dir * frontDist, sec.firstRowHeight + 0.25, isEnd ? dir * frontDist : 0);
        group.add(stripe);

        // Barra de alerta (>90% de ocupação) no topo do setor
        const backDist = toCenter + sec.firstRowDist + (sec.rows - 0.5) * sec.tread;
        const topH = sec.firstRowHeight + sec.rows * sec.riser;
        const alertGeo = isEnd ? new THREE.BoxGeometry(span, 0.4, 0.4) : new THREE.BoxGeometry(0.4, 0.4, span);
        const alertMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0 });
        const alertMesh = new THREE.Mesh(alertGeo, alertMat);
        alertMesh.position.set(isEnd ? 0 : dir * backDist, topH + 0.8, isEnd ? dir * backDist : 0);
        group.add(alertMesh);
        this.alertRings[sec.id] = alertMesh;

        // Vomitórios (escadas de acesso/evacuação)
        const block = Math.ceil(sec.seatsPerRow / sec.vomitories.count);
        const vomMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.2 });
        const depth = sec.rows * sec.tread;
        const midDist = toCenter + sec.firstRowDist + depth / 2 - sec.tread / 2;
        const slope = Math.atan2(sec.rows * sec.riser, depth);
        const slopeLen = Math.hypot(depth, sec.rows * sec.riser);

        for (let i = 1; i < sec.vomitories.count; i++) {
          const colIdx = i * block - 0.5;
          const t = this._seatTransform(sec, E, 0, colIdx);
          const vomGeo = isEnd
            ? new THREE.BoxGeometry(sec.vomitories.width * 0.65, 0.18, slopeLen)
            : new THREE.BoxGeometry(slopeLen, 0.18, sec.vomitories.width * 0.65);
          const vom = new THREE.Mesh(vomGeo, vomMat);
          const midY = sec.firstRowHeight + (sec.rows * sec.riser) / 2;
          vom.position.set(isEnd ? t.x : dir * midDist, midY + 0.12, isEnd ? dir * midDist : t.z);
          if (isEnd) vom.rotation.x = dir < 0 ? slope : -slope;
          else vom.rotation.z = dir < 0 ? -slope : slope;
          group.add(vom);
          this.vomitoryMeshes.push(vom);
        }

        // Pilares de obstrução (ex: Setor Sul)
        if (sec.pillars && sec.pillars.length) {
          const pillarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.35 });
          sec.pillars.forEach(pCol => {
            const pPos = this._seatTransform(sec, E, Math.floor(sec.rows * 0.35), pCol);
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 22, 12), pillarMat);
            cyl.position.set(pPos.x, pPos.y + 11, pPos.z);
            cyl.castShadow = true;
            group.add(cyl);
          });
        }

        this.scene.add(group);
      });
    },

    /* ---------------- Assentos 3D (InstancedMesh) ---------------- */
    _buildSeats(stadium, E) {
      const THREE = global.THREE;
      let total = 0;
      stadium.forEach(s => { total += s.seats.length; });

      const geo = new THREE.BoxGeometry(1.15, 0.85, 1.05);
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 });
      this.seatMesh = new THREE.InstancedMesh(geo, mat, total);
      this.seatMesh.castShadow = true;
      this.seatMesh.receiveShadow = true;

      let idx = 0;
      const dummy = new THREE.Object3D();
      stadium.forEach(sec => {
        sec.seats.forEach(seat => {
          const tr = this._seatTransform(sec, E, seat.row, seat.col);
          const pos = new THREE.Vector3(tr.x, tr.y + 0.48, tr.z);
          dummy.position.copy(pos);
          dummy.rotation.set(0, tr.rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          this.seatMesh.setMatrixAt(idx, dummy.matrix);

          this.seatRecords.push({ sector: sec, seat, pos, rotY: tr.rotY });
          this.seatIndexById[seat.id] = idx;
          idx++;
        });
      });
      this.seatMesh.instanceMatrix.needsUpdate = true;
      this.scene.add(this.seatMesh);
    },

    /* ---------------- Cobertura & Torres ---------------- */
    _buildRoofAndTowers() {
      const THREE = global.THREE;
      this.roofGroup = new THREE.Group();
      const roofMat = new THREE.MeshStandardMaterial({
        color: 0x334155, transparent: true, opacity: 0.55, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide
      });
      const beamMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });

      const panels = [
        { w: 72, d: 14, x: 0, y: 19, z: -68, rx: 0.18, rz: 0 },
        { w: 72, d: 14, x: 0, y: 19, z: 68, rx: -0.18, rz: 0 },
        { w: 14, d: 104, x: -48, y: 19, z: 0, rx: 0, rz: -0.18 },
        { w: 14, d: 104, x: 48, y: 19, z: 0, rx: 0, rz: 0.18 }
      ];
      panels.forEach(p => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.35, p.d), roofMat);
        m.position.set(p.x, p.y, p.z);
        m.rotation.set(p.rx, 0, p.rz);
        this.roofGroup.add(m);
      });

      // 4 Torres de Holofotes
      const corners = [[-48, -66], [48, -66], [-48, 66], [48, 66]];
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      corners.forEach(([x, z]) => {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 42, 8), beamMat);
        mast.position.set(x, 21, z);
        this.roofGroup.add(mast);

        const head = new THREE.Mesh(new THREE.BoxGeometry(5, 2.2, 1.2), bulbMat);
        head.position.set(x, 42, z);
        head.lookAt(0, 0, 0);
        this.roofGroup.add(head);
      });

      this.scene.add(this.roofGroup);
    },

    /* ---------------- Sincronização com estado do App ---------------- */
    syncState(stadium, cart, E) {
      if (!this.ready) return;
      const THREE = global.THREE;
      const cartSet = new Set(cart.map(c => c.seatId));
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      for (let i = 0; i < this.seatRecords.length; i++) {
        const rec = this.seatRecords[i];
        const s = rec.seat;
        const selected = cartSet.has(s.id);
        const hovered = i === this.hoverIdx;

        if (hovered && s.status !== 'occupied') color.setHex(0xffffff);
        else if (s.status === 'occupied') color.setHex(0x334155);
        else if (selected) color.setHex(0xf59e0b);
        else if (s.pcd) color.setHex(0x3b82f6);
        else color.setHex(0x22d3ee);

        this.seatMesh.setColorAt(i, color);

        const lift = selected ? 0.35 : hovered && s.status !== 'occupied' ? 0.2 : 0;
        const sc = selected ? 1.28 : hovered && s.status !== 'occupied' ? 1.18 : 1;
        dummy.position.set(rec.pos.x, rec.pos.y + lift, rec.pos.z);
        dummy.rotation.set(0, rec.rotY, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        this.seatMesh.setMatrixAt(i, dummy.matrix);
      }
      this.seatMesh.instanceColor.needsUpdate = true;
      this.seatMesh.instanceMatrix.needsUpdate = true;

      // Atualiza alertas de densidade (>90%) nos setores
      stadium.forEach(sec => {
        const occ = sec.seats.filter(x => x.status === 'occupied').length;
        const ring = this.alertRings[sec.id];
        if (ring) ring.material.opacity = occ / sec.capacity >= E.densityAlert ? 0.9 : 0.0;
      });
    },

    /* ---------------- Câmera Animada ---------------- */
    focusPreset(preset, arg) {
      if (!this.ready) return;
      const THREE = global.THREE;
      let toPos, toTarget;

      if (preset === 'overview') {
        toPos = new THREE.Vector3(95, 76, 108);
        toTarget = new THREE.Vector3(0, 2, 0);
      } else if (preset === 'field') {
        toPos = new THREE.Vector3(0, 2.2, 42);
        toTarget = new THREE.Vector3(0, 1.5, -20);
      } else if (preset === 'sector') {
        const map = {
          norte: [[0, 32, -16], [0, 4, -64]],
          sul:   [[0, 32, 16], [0, 4, 64]],
          leste: [[10, 32, 0], [44, 4, 0]],
          oeste: [[-10, 32, 0], [-44, 4, 0]]
        };
        const p = map[arg] || [[95, 76, 108], [0, 2, 0]];
        toPos = new THREE.Vector3(...p[0]);
        toTarget = new THREE.Vector3(...p[1]);
      } else if (preset === 'seat') {
        const idx = this.seatIndexById[arg];
        if (idx == null) return;
        const rec = this.seatRecords[idx];
        toPos = new THREE.Vector3(rec.pos.x, rec.pos.y + 0.9, rec.pos.z);
        toTarget = new THREE.Vector3(0, 0.5, 0);
      } else return;

      this.camAnim = {
        fromPos: this.camera.position.clone(),
        toPos,
        fromTarget: this.controls.target.clone(),
        toTarget,
        t: 0
      };
    },

    resize() {
      if (!this.ready) return;
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      if (!w || !h) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    },

    /* ---------------- Eventos de Mouse / Raycasting ---------------- */
    _bindEvents() {
      let downPos = null;
      this.canvas.addEventListener('pointerdown', e => {
        downPos = { x: e.clientX, y: e.clientY };
        this.camAnim = null; // usuário assumiu o controle
      });

      this.canvas.addEventListener('pointermove', e => {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this._raycastHover(e.clientX - rect.left, e.clientY - rect.top);
      });

      this.canvas.addEventListener('pointerleave', () => {
        this.hoverIdx = -1;
        this.hoverSectorId = null;
        if (this.tooltip) this.tooltip.classList.add('hidden');
        if (this.callbacks.onHoverClear) this.callbacks.onHoverClear();
      });

      this.canvas.addEventListener('pointerup', e => {
        if (!downPos) return;
        const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        downPos = null;
        if (dist > 6) return; // foi rotação, não clique

        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.pointer, this.camera);

        const seatHits = this.raycaster.intersectObject(this.seatMesh);
        if (seatHits.length) {
          const rec = this.seatRecords[seatHits[0].instanceId];
          if (rec && rec.seat.status !== 'occupied' && this.callbacks.onSeatClick) {
            this.callbacks.onSeatClick(rec.seat.id);
            return;
          }
        }
        const secHits = this.raycaster.intersectObjects(this.sectorMeshes);
        if (secHits.length && this.callbacks.onSectorClick) {
          this.callbacks.onSectorClick(secHits[0].object.userData.sectorId);
        }
      });

      global.addEventListener('resize', () => this.resize());
    },

    _raycastHover(px, py) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const seatHits = this.raycaster.intersectObject(this.seatMesh);
      if (seatHits.length) {
        const idx = seatHits[0].instanceId;
        const rec = this.seatRecords[idx];
        if (this.hoverIdx !== idx) {
          this.hoverIdx = idx;
          this.hoverSectorId = rec.sector.id;
          if (this.callbacks.onSeatHover) this.callbacks.onSeatHover(rec.seat.id);
        }
        this.canvas.style.cursor = rec.seat.status === 'occupied' ? 'not-allowed' : 'pointer';
        this._showTooltip(px, py, `
          <strong style="color:${rec.sector.color}">${rec.sector.name}</strong>
          Fileira ${rec.seat.rowLabel} · Assento ${rec.seat.number}${rec.seat.pcd ? ' (PCD)' : ''}<br/>
          Status: <b>${rec.seat.status === 'occupied' ? 'Ocupado' : 'Disponível'}</b><br/>
          Isóptica: ${rec.seat.iso.rating} (${rec.seat.iso.distCenter} m)
        `);
        return;
      }

      const secHits = this.raycaster.intersectObjects(this.sectorMeshes);
      if (secHits.length) {
        const secId = secHits[0].object.userData.sectorId;
        this.hoverIdx = -1;
        this.hoverSectorId = secId;
        this.canvas.style.cursor = 'pointer';
        if (this.callbacks.onSectorHover) {
          const html = this.callbacks.onSectorHover(secId);
          if (html) this._showTooltip(px, py, html);
        }
        return;
      }

      if (this.hoverIdx !== -1 || this.hoverSectorId) {
        this.hoverIdx = -1;
        this.hoverSectorId = null;
        if (this.callbacks.onHoverClear) this.callbacks.onHoverClear();
      }
      this.canvas.style.cursor = 'grab';
      if (this.tooltip) this.tooltip.classList.add('hidden');
    },

    _showTooltip(px, py, html) {
      if (!this.tooltip) return;
      this.tooltip.innerHTML = html;
      this.tooltip.classList.remove('hidden');
      const wrapW = this.canvas.clientWidth;
      const left = Math.min(px + 14, wrapW - 195);
      const top = Math.max(py - 12, 10);
      this.tooltip.style.left = left + 'px';
      this.tooltip.style.top = top + 'px';
    },

    _animate() {
      requestAnimationFrame(() => this._animate());
      if (this.camAnim) {
        this.camAnim.t = Math.min(1, this.camAnim.t + 0.045);
        const k = 1 - Math.pow(1 - this.camAnim.t, 3);
        this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, k);
        this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, k);
        if (this.camAnim.t >= 1) this.camAnim = null;
      }
      // Pulso suave nos anéis de alerta (>90%)
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.005);
      Object.values(this.alertRings).forEach(r => {
        if (r.material.opacity > 0) r.material.opacity = pulse;
      });
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    }
  };

  global.Stadium3D = Stadium3D;
})(window);
