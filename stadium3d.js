/* =========================================================
   stadium3d.js — Arena 3D Realista (Three.js + OrbitControls)
   Inspirado em arenas modernas (Tottenham, Allianz, Neo Química):
   bowl fechado, cobertura cantilever com treliças e LEDs integrados,
   fachada com costelas, telões, placas LED, bancos de reserva e cadeiras em L.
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
    seatRecords: [],
    seatIndexById: {},
    sectorMeshes: [],
    standMaterials: [],
    vomitoryMeshes: [],
    alertRings: {},
    roofGroup: null,
    facadeGroup: null,
    stars: null,
    floodLights: [],
    ledMeshes: [],
    ambientLight: null,
    hemiLight: null,
    sunLight: null,
    raycaster: null,
    pointer: null,
    hoverIdx: -1,
    hoverSectorId: null,
    camAnim: null,
    weatherMode: 'night',
    nightMode: true,
    showRoof: true,
    xrayMode: false,
    autoRotate: false,
    tourActive: false,
    tourTimer: null,
    ribbonTex: null,
    sbCanvas: null,
    sbTex: null,
    fireworks: [],
    evacFlow: null,
    goalTimer: 0,
    olaActive: false,
    facadeUniforms: null,
    dustPoints: null,
    beamMeshes: [],
    mouseParallax: { x: 0, y: 0 },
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
      this.scene.background = new THREE.Color(0x050914);
      this.scene.fog = new THREE.FogExp2(0x050914, 0.0022);

      this.camera = new THREE.PerspectiveCamera(44, w / h, 0.5, 700);
      this.camera.position.set(84, 88, 102);

      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;

      this.controls = new THREE.OrbitControls(this.camera, this.canvas);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.07;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.025;
      this.controls.minDistance = 8;
      this.controls.maxDistance = 260;
      this.controls.target.set(0, 2, 0);

      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2(-99, -99);

      this._buildLights();
      this._buildEnvironment();
      this._buildFieldAndPitchside();
      this._buildStadiumStructure(opts.stadium, opts.engineering);
      this._buildExteriorFacadeAndCorners(opts.stadium, opts.engineering);
      this._buildSeats(opts.stadium, opts.engineering);
      this._buildCantileverRoof();
      this._bindEvents();

      this.ready = true;
      this.syncState(opts.stadium, opts.cart || [], opts.engineering);
      this._animate();
      return true;
    },

    /* ---------------- Iluminação & Atmosfera ---------------- */
    _buildLights() {
      const THREE = global.THREE;
      this.hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.55);
      this.scene.add(this.hemiLight);

      this.ambientLight = new THREE.AmbientLight(0x94a3b8, 0.45);
      this.scene.add(this.ambientLight);

      this.sunLight = new THREE.DirectionalLight(0xfffbeb, 0.75);
      this.sunLight.position.set(80, 120, 70);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 20;
      this.sunLight.shadow.camera.far = 290;
      const d = 105;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.scene.add(this.sunLight);

      // Refletores integrados ao anel interno da cobertura (padrão broadcast 4K)
      const rimPositions = [
        [-38, 25, -52], [38, 25, -52],
        [-38, 25, 52],  [38, 25, 52],
        [-42, 25, 0],   [42, 25, 0]
      ];
      rimPositions.forEach(([x, y, z]) => {
        const spot = new THREE.SpotLight(0xf0f9ff, 1.65, 220, Math.PI / 2.8, 0.5, 0.9);
        spot.position.set(x, y, z);
        spot.target.position.set(x * 0.2, 0, z * 0.2);
        this.scene.add(spot);
        this.scene.add(spot.target);
        this.floodLights.push(spot);
      });
    },

    _buildEnvironment() {
      const THREE = global.THREE;
      // Esplanada externa urbana ao redor da arena
      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(320, 64),
        new THREE.MeshStandardMaterial({ color: 0x070c18, roughness: 0.95, metalness: 0.05 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -1.25;
      ground.receiveShadow = true;
      this.scene.add(ground);

      // Estrelas sutis para o modo noturno
      const pts = [];
      for (let i = 0; i < 450; i++) {
        const r = 240 + Math.random() * 140;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.42;
        pts.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.9, transparent: true, opacity: 0.55 }));
      this.scene.add(this.stars);

      // Partículas atmosféricas flutuando dentro da arena (estilo WebGL Awwwards)
      const dust = [];
      for (let i = 0; i < 160; i++) {
        dust.push((Math.random() - 0.5) * 95, 2 + Math.random() * 24, (Math.random() - 0.5) * 130);
      }
      const dGeo = new THREE.BufferGeometry();
      dGeo.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
      this.dustPoints = new THREE.Points(
        dGeo,
        new THREE.PointsMaterial({ color: 0xa5f3fc, size: 0.45, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      this.scene.add(this.dustPoints);

      // Feixes de luz volumétricos sutis descendo dos refletores da cobertura
      const beamGeo = new THREE.CylinderGeometry(1.2, 18, 24, 20, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd, transparent: true, opacity: 0.045,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
      });
      [[-36, 11, -48], [36, 11, -48], [-36, 11, 48], [36, 11, 48]].forEach(([x, y, z]) => {
        const b = new THREE.Mesh(beamGeo, beamMat);
        b.position.set(x * 0.72, y, z * 0.72);
        b.lookAt(x * 0.2, 0, z * 0.2);
        b.rotateX(Math.PI / 2);
        this.scene.add(b);
        this.beamMeshes.push(b);
      });
    },

    setNightMode(isNight) {
      this.setWeather(isNight ? 'night' : 'day');
    },

    setWeather(mode) {
      this.weatherMode = mode;
      this.nightMode = mode === 'night';
      if (!this.ready) return;
      if (mode === 'night') {
        this.scene.background.setHex(0x050914);
        this.scene.fog.color.setHex(0x050914);
        this.hemiLight.intensity = 0.55;
        this.ambientLight.intensity = 0.45;
        this.sunLight.color.setHex(0xfffbeb);
        this.sunLight.position.set(80, 120, 70);
        this.sunLight.intensity = 0.75;
        this.floodLights.forEach(l => { l.intensity = 1.65; });
        if (this.stars) this.stars.visible = true;
        this.ledMeshes.forEach(m => { if (m.material) m.material.emissiveIntensity = 1.0; });
      } else if (mode === 'sunset') {
        this.scene.background.setHex(0x7c2d12);
        this.scene.fog.color.setHex(0x9a3412);
        this.hemiLight.intensity = 0.75;
        this.ambientLight.intensity = 0.6;
        this.sunLight.color.setHex(0xfb923c);
        this.sunLight.position.set(-140, 28, -60);
        this.sunLight.intensity = 1.45;
        this.floodLights.forEach(l => { l.intensity = 0.95; });
        if (this.stars) this.stars.visible = false;
        this.ledMeshes.forEach(m => { if (m.material) m.material.emissiveIntensity = 0.85; });
      } else {
        this.scene.background.setHex(0x3b6fa0);
        this.scene.fog.color.setHex(0x4b83b8);
        this.hemiLight.intensity = 0.95;
        this.ambientLight.intensity = 0.75;
        this.sunLight.color.setHex(0xfffbeb);
        this.sunLight.position.set(80, 120, 70);
        this.sunLight.intensity = 1.55;
        this.floodLights.forEach(l => { l.intensity = 0.12; });
        if (this.stars) this.stars.visible = false;
        this.ledMeshes.forEach(m => { if (m.material) m.material.emissiveIntensity = 0.45; });
      }
      this.beamMeshes.forEach(b => { b.visible = mode !== 'day'; });
    },

    setRoofVisible(visible) {
      this.showRoof = visible;
      if (this.roofGroup) this.roofGroup.visible = visible && !this.xrayMode;
    },

    setAutoRotate(on) {
      this.autoRotate = on;
      if (this.controls) {
        this.controls.autoRotate = on;
        this.controls.autoRotateSpeed = 0.9;
      }
    },

    setXrayMode(on) {
      this.xrayMode = on;
      if (!this.ready) return;
      this.standMaterials.forEach(m => {
        m.transparent = on;
        m.opacity = on ? 0.25 : 1.0;
        m.wireframe = on;
        m.needsUpdate = true;
      });
      this.vomitoryMeshes.forEach(m => {
        m.material.emissiveIntensity = on ? 1.4 : 0.25;
        m.scale.set(on ? 1.3 : 1, 1, on ? 1.3 : 1);
      });
      if (this.roofGroup) this.roofGroup.visible = this.showRoof && !on;
      if (this.facadeGroup) this.facadeGroup.visible = !on;
    },

    /* ---------------- Texturas Procedurais ---------------- */
    _fieldTexture() {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 1536;
      const ctx = c.getContext('2d');

      // Listras de corte do gramado híbrido
      const stripes = 18;
      const sh = c.height / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#189143';
        ctx.fillRect(0, i * sh, c.width, sh);
      }
      // Micro-ruído sutil para textura natural de grama
      ctx.fillStyle = 'rgba(0,0,0,0.035)';
      for (let i = 0; i < 6000; i++) {
        ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
      }

      const padX = 48, padY = 48;
      const fw = c.width - padX * 2;
      const fh = c.height - padY * 2;
      const sx = fw / 68, sy = fh / 105;

      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 6;
      ctx.strokeRect(padX, padY, fw, fh);

      // Meio-campo
      const midY = padY + fh / 2;
      ctx.beginPath(); ctx.moveTo(padX, midY); ctx.lineTo(padX + fw, midY); ctx.stroke();
      ctx.beginPath(); ctx.arc(c.width / 2, midY, 9.15 * sx, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(c.width / 2, midY, 6, 0, Math.PI * 2); ctx.fill();

      // Áreas e arcos de escanteio
      const drawBox = (top) => {
        const y0 = top ? padY : padY + fh;
        const dir = top ? 1 : -1;
        const gw = 40.32 * sx, gh = 16.5 * sy;
        ctx.strokeRect(c.width / 2 - gw / 2, top ? y0 : y0 - gh, gw, gh);
        const pw = 18.32 * sx, ph = 5.5 * sy;
        ctx.strokeRect(c.width / 2 - pw / 2, top ? y0 : y0 - ph, pw, ph);
        const penY = y0 + dir * 11 * sy;
        ctx.beginPath(); ctx.arc(c.width / 2, penY, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.arc(c.width / 2, penY, 9.15 * sx, top ? 0.65 : Math.PI + 0.65, top ? Math.PI - 0.65 : Math.PI * 2 - 0.65);
        ctx.stroke();
      };
      drawBox(true);
      drawBox(false);

      // Arcos de escanteio (1m)
      [[padX, padY, 0, Math.PI / 2], [padX + fw, padY, Math.PI / 2, Math.PI],
       [padX + fw, padY + fh, Math.PI, Math.PI * 1.5], [padX, padY + fh, Math.PI * 1.5, Math.PI * 2]].forEach(([x, y, a1, a2]) => {
        ctx.beginPath(); ctx.arc(x, y, 1.4 * sx, a1, a2); ctx.stroke();
      });

      const tex = new global.THREE.CanvasTexture(c);
      tex.anisotropy = 8;
      return tex;
    },

    _ribbonTexture(text) {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#071224';
      ctx.fillRect(0, 0, 1024, 64);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(0, 0, 1024, 5);
      ctx.fillRect(0, 59, 1024, 5);
      ctx.font = 'bold 28px Inter, Segoe UI, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'middle';
      for (let x = 20; x < 1024; x += 340) {
        ctx.fillText(text, x, 33);
      }
      const tex = new global.THREE.CanvasTexture(c);
      tex.wrapS = global.THREE.RepeatWrapping;
      tex.repeat.set(3, 1);
      this.ribbonTex = tex;
      return tex;
    },

    _scoreboardTexture() {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 256;
      this.sbCanvas = c;
      this.sbTex = new global.THREE.CanvasTexture(c);
      this.updateScore(0, 0, false);
      return this.sbTex;
    },

    updateScore(home, away, isGoal) {
      if (!this.sbCanvas || !this.sbTex) return;
      const ctx = this.sbCanvas.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 512, 256);
      g.addColorStop(0, isGoal ? '#451a03' : '#091428');
      g.addColorStop(1, isGoal ? '#7c2d12' : '#0f2744');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = isGoal ? '#fbbf24' : '#22d3ee';
      ctx.lineWidth = 8; ctx.strokeRect(8, 8, 496, 240);
      ctx.fillStyle = isGoal ? '#fde047' : '#22d3ee';
      ctx.font = 'bold 24px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(isGoal ? '★ GOOOOOL DA ARENA TECH! ★' : 'ARENA TECH · FINAL DO CAMPEONATO', 256, 48);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 76px Inter, sans-serif';
      ctx.fillText(`ATC  ${home} : ${away}  VIS`, 256, 148);
      ctx.fillStyle = '#f59e0b'; ctx.font = 'bold 26px Inter, sans-serif';
      ctx.fillText('MATCHDAY LIVE · 16:00', 256, 210);
      this.sbTex.needsUpdate = true;
    },

    triggerGoal(home, away) {
      if (!this.ready) return;
      const THREE = global.THREE;
      this.updateScore(home, away, true);
      this.goalTimer = 3.2;
      setTimeout(() => this.updateScore(home, away, false), 3200);

      // Fogos de artifício 3D acima das arquibancadas Norte e Sul
      const origins = [[0, 26, -64], [0, 26, 64], [-32, 24, -48], [32, 24, 48]];
      const palette = [0xfbbf24, 0x22d3ee, 0xf97316, 0x4ade80];
      origins.forEach(([ox, oy, oz], idx) => {
        const count = 65;
        const pos = new Float32Array(count * 3);
        const vel = [];
        for (let i = 0; i < count; i++) {
          pos[i * 3] = ox; pos[i * 3 + 1] = oy; pos[i * 3 + 2] = oz;
          const th = Math.random() * Math.PI * 2;
          const ph = Math.random() * Math.PI;
          const sp = 0.25 + Math.random() * 0.45;
          vel.push(Math.sin(ph) * Math.cos(th) * sp, Math.abs(Math.cos(ph)) * sp + 0.15, Math.sin(ph) * Math.sin(th) * sp);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ color: palette[idx % palette.length], size: 1.4, transparent: true, opacity: 1.0 });
        const pts = new THREE.Points(geo, mat);
        this.scene.add(pts);
        this.fireworks.push({ pts, vel, life: 1.0 });
      });
    },

    triggerEvacuation() {
      if (!this.ready) return;
      const THREE = global.THREE;
      if (this.evacFlow) {
        this.scene.remove(this.evacFlow.pts);
        this.evacFlow = null;
      }
      // Partículas de torcedores fluindo das cadeiras em direção aos vomitórios externos
      const sample = this.seatRecords.filter((_, i) => i % 4 === 0);
      const pos = new Float32Array(sample.length * 3);
      const dirs = [];
      sample.forEach((rec, i) => {
        pos[i * 3] = rec.pos.x;
        pos[i * 3 + 1] = rec.pos.y + 0.8;
        pos[i * 3 + 2] = rec.pos.z;
        const s = rec.sector.side;
        const dx = s === 'west' ? -0.22 : s === 'east' ? 0.22 : (Math.random() - 0.5) * 0.06;
        const dz = s === 'north' ? -0.22 : s === 'south' ? 0.22 : (Math.random() - 0.5) * 0.06;
        dirs.push(dx, 0.05, dz);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: 0x38bdf8, size: 1.15, transparent: true, opacity: 0.95 });
      const pts = new THREE.Points(geo, mat);
      this.scene.add(pts);
      this.evacFlow = { pts, dirs, life: 1.0 };
    },

    setTour(on, onFinish) {
      this.tourActive = on;
      clearTimeout(this.tourTimer);
      if (!on) return;
      const steps = [
        ['sector', 'norte'], ['sector', 'leste'], ['sector', 'sul'], ['sector', 'oeste'],
        ['field', null], ['overview', null]
      ];
      let idx = 0;
      const next = () => {
        if (!this.tourActive) return;
        if (idx >= steps.length) {
          this.tourActive = false;
          if (onFinish) onFinish();
          return;
        }
        const [p, a] = steps[idx++];
        this.focusPreset(p, a);
        this.tourTimer = setTimeout(next, 2400);
      };
      next();
    },

    /* ---------------- Campo & Pitchside ---------------- */
    _buildFieldAndPitchside() {
      const THREE = global.THREE;
      // Piso técnico/campo
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(110, 1.2, 148),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
      );
      base.position.y = -0.64;
      base.receiveShadow = true;
      this.scene.add(base);

      // Zona de escape sintética verde-escura ao redor das linhas
      const apron = new THREE.Mesh(
        new THREE.PlaneGeometry(78, 117),
        new THREE.MeshStandardMaterial({ color: 0x114225, roughness: 0.95 })
      );
      apron.rotation.x = -Math.PI / 2;
      apron.position.y = 0.01;
      apron.receiveShadow = true;
      this.scene.add(apron);

      // Gramado oficial
      const pitch = new THREE.Mesh(
        new THREE.PlaneGeometry(72, 110),
        new THREE.MeshStandardMaterial({ map: this._fieldTexture(), roughness: 0.82 })
      );
      pitch.rotation.x = -Math.PI / 2;
      pitch.position.y = 0.03;
      pitch.receiveShadow = true;
      this.scene.add(pitch);

      // Traves realistas + rede + suporte traseiro
      const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.45, roughness: 0.25 });
      const netMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.28 });
      [-52.5, 52.5].forEach(z => {
        const dir = z < 0 ? -1 : 1;
        const g = new THREE.Group();
        const postGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.44, 10);
        [-3.66, 3.66].forEach(x => {
          const p = new THREE.Mesh(postGeo, postMat); p.position.set(x, 1.22, z); p.castShadow = true; g.add(p);
          const back = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), postMat);
          back.rotation.x = Math.PI / 2; back.position.set(x, 0.08, z + dir * 1.1); g.add(back);
        });
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 7.44, 10), postMat);
        bar.rotation.z = Math.PI / 2; bar.position.set(0, 2.44, z); bar.castShadow = true; g.add(bar);
        const net = new THREE.Mesh(new THREE.BoxGeometry(7.32, 2.44, 2.1), netMat);
        net.position.set(0, 1.22, z + dir * 1.05); g.add(net);
        this.scene.add(g);
      });

      // Bandeirinhas de escanteio
      const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc });
      const flagMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.3, side: THREE.DoubleSide });
      [[-34, -52.5], [34, -52.5], [-34, 52.5], [34, 52.5]].forEach(([x, z]) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), flagPoleMat);
        pole.position.set(x, 0.75, z);
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.35), flagMat);
        cloth.position.set(x + 0.28, 1.32, z);
        this.scene.add(pole, cloth);
      });

      // Placas de publicidade LED ao redor do campo
      const ribTex = this._ribbonTexture('ARENA TECH · MATCHDAY');
      const ribMat = new THREE.MeshStandardMaterial({
        map: ribTex, emissiveMap: ribTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.85, roughness: 0.3
      });
      const ribbons = [
        [74, 1.0, 0.35, 0, 0.5, -56.5, 0],
        [74, 1.0, 0.35, 0, 0.5, 56.5, Math.PI],
        [110, 1.0, 0.35, -38.5, 0.5, 0, Math.PI / 2],
        [110, 1.0, 0.35, 38.5, 0.5, 0, -Math.PI / 2]
      ];
      ribbons.forEach(([w, h, d, x, y, z, ry]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ribMat);
        m.position.set(x, y, z); m.rotation.y = ry;
        this.scene.add(m);
        this.ledMeshes.push(m);
      });

      // Bancos de Reservas (Dugouts) na lateral Oeste
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.2 });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
      [-14, 14].forEach(z => {
        const dg = new THREE.Group();
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 11), glassMat);
        roof.position.set(-40.5, 2.35, z);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 11), glassMat);
        back.position.set(-41.7, 1.2, z);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 10), frameMat);
        bench.position.set(-40.8, 0.35, z);
        dg.add(roof, back, bench);
        this.scene.add(dg);
      });
    },

    /* ---------------- Arquibancadas & Engenharia ---------------- */
    _seatTransform(sec, E, row, col) {
      const isEnd = sec.side === 'north' || sec.side === 'south';
      const dir = (sec.side === 'north' || sec.side === 'west') ? -1 : 1;
      const toCenter = isEnd ? E.fieldLength / 2 : E.fieldWidth / 2;
      const dist = toCenter + sec.firstRowDist + row * sec.tread;
      const y = sec.firstRowHeight + row * sec.riser;
      const span = isEnd ? 64 : 96;
      const pitch = span / sec.seatsPerRow;
      const lat = (col - (sec.seatsPerRow - 1) / 2) * pitch;
      if (isEnd) return { x: lat, y, z: dir * dist, rotY: dir < 0 ? 0 : Math.PI, pitch };
      return { x: dir * dist, y, z: lat, rotY: dir < 0 ? Math.PI / 2 : -Math.PI / 2, pitch };
    },

    _buildStadiumStructure(stadium, E) {
      const THREE = global.THREE;
      const railGlass = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.25, roughness: 0.1 });

      stadium.forEach(sec => {
        const isEnd = sec.side === 'north' || sec.side === 'south';
        const dir = (sec.side === 'north' || sec.side === 'west') ? -1 : 1;
        const toCenter = isEnd ? E.fieldLength / 2 : E.fieldWidth / 2;
        const span = isEnd ? 68 : 100;
        const standMat = new THREE.MeshStandardMaterial({ color: 0x1a2436, roughness: 0.85, metalness: 0.12 });
        this.standMaterials.push(standMat);

        const group = new THREE.Group();
        const colHex = parseInt(sec.color.replace('#', ''), 16);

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

        // Mureta frontal com faixa de cor + guarda-corpo de vidro temperado
        const frontDist = toCenter + sec.firstRowDist - sec.tread * 0.55;
        const stripeGeo = isEnd ? new THREE.BoxGeometry(span, 0.45, 0.3) : new THREE.BoxGeometry(0.3, 0.45, span);
        const stripeMat = new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.3 });
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.set(isEnd ? 0 : dir * frontDist, sec.firstRowHeight + 0.22, isEnd ? dir * frontDist : 0);
        group.add(stripe);

        const glassGeo = isEnd ? new THREE.BoxGeometry(span, 0.85, 0.08) : new THREE.BoxGeometry(0.08, 0.85, span);
        const glass = new THREE.Mesh(glassGeo, railGlass);
        glass.position.set(isEnd ? 0 : dir * frontDist, sec.firstRowHeight + 0.85, isEnd ? dir * frontDist : 0);
        group.add(glass);

        // Camarotes envidraçados no topo do setor Oeste VIP
        if (sec.id === 'oeste') {
          const backDist = toCenter + sec.firstRowDist + sec.rows * sec.tread + 1.8;
          const topH = sec.firstRowHeight + sec.rows * sec.riser;
          const box = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, span * 0.92),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xd97706, emissiveIntensity: 0.35, transparent: true, opacity: 0.55 }));
          box.position.set(dir * backDist, topH + 1.8, 0);
          group.add(box);
          this.ledMeshes.push(box);
        }

        // Barra de alerta (>90%)
        const backDist = toCenter + sec.firstRowDist + (sec.rows - 0.5) * sec.tread;
        const topH = sec.firstRowHeight + sec.rows * sec.riser;
        const alertGeo = isEnd ? new THREE.BoxGeometry(span, 0.45, 0.45) : new THREE.BoxGeometry(0.45, 0.45, span);
        const alertMesh = new THREE.Mesh(alertGeo, new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0 }));
        alertMesh.position.set(isEnd ? 0 : dir * backDist, topH + 1.0, isEnd ? dir * backDist : 0);
        group.add(alertMesh);
        this.alertRings[sec.id] = alertMesh;

        // Vomitórios (escadas de evacuação)
        const block = Math.ceil(sec.seatsPerRow / sec.vomitories.count);
        const vomMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.25 });
        const depth = sec.rows * sec.tread;
        const midDist = toCenter + sec.firstRowDist + depth / 2 - sec.tread / 2;
        const slope = Math.atan2(sec.rows * sec.riser, depth);
        const slopeLen = Math.hypot(depth, sec.rows * sec.riser);

        for (let i = 1; i < sec.vomitories.count; i++) {
          const t = this._seatTransform(sec, E, 0, i * block - 0.5);
          const vomGeo = isEnd
            ? new THREE.BoxGeometry(sec.vomitories.width * 0.65, 0.18, slopeLen)
            : new THREE.BoxGeometry(slopeLen, 0.18, sec.vomitories.width * 0.65);
          const vom = new THREE.Mesh(vomGeo, vomMat);
          const midY = sec.firstRowHeight + (sec.rows * sec.riser) / 2;
          vom.position.set(isEnd ? t.x : dir * midDist, midY + 0.14, isEnd ? dir * midDist : t.z);
          if (isEnd) vom.rotation.x = dir < 0 ? slope : -slope;
          else vom.rotation.z = dir < 0 ? -slope : slope;
          group.add(vom);
          this.vomitoryMeshes.push(vom);
        }

        // Pilares de obstrução (Setor Sul)
        if (sec.pillars && sec.pillars.length) {
          const pillarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });
          sec.pillars.forEach(pCol => {
            const pPos = this._seatTransform(sec, E, Math.floor(sec.rows * 0.35), pCol);
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 22, 12), pillarMat);
            cyl.position.set(pPos.x, pPos.y + 11, pPos.z);
            cyl.castShadow = true;
            group.add(cyl);
          });
        }

        this.scene.add(group);
      });
    },

    /* ---------------- Bowl Fechado, Fachada & Telões ---------------- */
    _buildExteriorFacadeAndCorners() {
      const THREE = global.THREE;
      this.facadeGroup = new THREE.Group();

      // Podium externo (anel de concreto ao redor de toda a arena, topo abaixo do gramado)
      const podium = new THREE.Mesh(
        new THREE.CylinderGeometry(94, 98, 2.2, 48),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
      );
      podium.scale.set(0.86, 1, 1.12);
      podium.position.y = -1.14;
      podium.receiveShadow = true;
      this.facadeGroup.add(podium);

      // Envoltória translúcida com Shader GLSL customizado (onda de energia ETFE)
      this.facadeUniforms = { uTime: { value: 0 }, uGoal: { value: 0 } };
      const shellMat = new THREE.ShaderMaterial({
        uniforms: this.facadeUniforms,
        transparent: true,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec3 vWorldPos;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uGoal;
          varying vec3 vWorldPos;
          varying vec2 vUv;
          void main() {
            float angle = atan(vWorldPos.z, vWorldPos.x);
            float wave = 0.5 + 0.5 * sin(angle * 4.0 - uTime * 1.8 + vUv.y * 2.5);
            vec3 baseCol = vec3(0.03, 0.25, 0.36);
            vec3 glowCol = mix(vec3(0.13, 0.83, 0.93), vec3(0.96, 0.62, 0.04), uGoal);
            vec3 col = mix(baseCol, glowCol, wave * (0.45 + 0.5 * uGoal));
            float alpha = 0.38 + 0.22 * wave;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.3 });

      const segments = 48;
      const rx = 68, rz = 90;
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const x = Math.cos(a) * rx;
        const z = Math.sin(a) * rz;
        // Costela metálica vertical inclinada (estética moderna)
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.9, 17.5, 1.4), ribMat);
        rib.position.set(x, 8.2, z);
        rib.lookAt(0, 8.2, 0);
        rib.castShadow = true;
        this.facadeGroup.add(rib);

        // Painel translúcido entre as costelas
        const aNext = ((i + 0.5) / segments) * Math.PI * 2;
        const px = Math.cos(aNext) * (rx - 0.5);
        const pz = Math.sin(aNext) * (rz - 0.5);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(10.5, 14.5, 0.35), shellMat);
        panel.position.set(px, 7.6, pz);
        panel.lookAt(0, 7.6, 0);
        this.facadeGroup.add(panel);
      }

      // 2 Telões Gigantes (Scoreboards) atrás dos gols Norte e Sul
      const sbTex = this._scoreboardTexture();
      const sbMat = new THREE.MeshStandardMaterial({
        map: sbTex, emissiveMap: sbTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.75
      });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
      [-74, 74].forEach(z => {
        const sb = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(19, 9.6, 0.8), frameMat);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(18, 8.8), sbMat);
        screen.position.z = z < 0 ? 0.45 : -0.45;
        if (z > 0) screen.rotation.y = Math.PI;
        sb.add(frame, screen);
        sb.position.set(0, 14.5, z);
        this.facadeGroup.add(sb);
        this.ledMeshes.push(screen);
      });

      this.scene.add(this.facadeGroup);
    },

    /* ---------------- Cadeiras Realistas em L (InstancedMesh) ---------------- */
    _buildChairGeometry() {
      const THREE = global.THREE;
      // Combina assento horizontal + encosto inclinado em uma única BufferGeometry
      const seatBox = new THREE.BoxGeometry(1.12, 0.22, 0.92);
      seatBox.translate(0, 0.25, 0.05);
      const backBox = new THREE.BoxGeometry(1.12, 0.78, 0.20);
      backBox.rotateX(-0.14);
      backBox.translate(0, 0.65, -0.36);

      const g1 = seatBox.toNonIndexed();
      const g2 = backBox.toNonIndexed();
      const p1 = g1.attributes.position.array, p2 = g2.attributes.position.array;
      const n1 = g1.attributes.normal.array, n2 = g2.attributes.normal.array;

      const pos = new Float32Array(p1.length + p2.length);
      pos.set(p1, 0); pos.set(p2, p1.length);
      const norm = new Float32Array(n1.length + n2.length);
      norm.set(n1, 0); norm.set(n2, n1.length);

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      return merged;
    },

    _buildSeats(stadium, E) {
      const THREE = global.THREE;
      let total = 0;
      stadium.forEach(s => { total += s.seats.length; });

      const geo = this._buildChairGeometry();
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.12 });
      this.seatMesh = new THREE.InstancedMesh(geo, mat, total);
      this.seatMesh.castShadow = true;
      this.seatMesh.receiveShadow = true;

      let idx = 0;
      const dummy = new THREE.Object3D();
      stadium.forEach(sec => {
        sec.seats.forEach(seat => {
          const tr = this._seatTransform(sec, E, seat.row, seat.col);
          const pos = new THREE.Vector3(tr.x, tr.y + 0.05, tr.z);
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

    /* ---------------- Cobertura Cantilever Contínua ---------------- */
    _buildCantileverRoof() {
      const THREE = global.THREE;
      this.roofGroup = new THREE.Group();

      const outerMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide
      });
      const innerMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8, transparent: true, opacity: 0.34, roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide
      });
      const trussMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.3 });
      const ledRingMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

      const segs = 48;
      const rxOut = 69, rzOut = 91;
      const rxMid = 52, rzMid = 70;
      const rxIn = 39, rzIn = 56;

      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI * 2;
        const a2 = ((i + 1) / segs) * Math.PI * 2;
        const am = (a1 + a2) / 2;

        // Treliça radial de aço
        const x1 = Math.cos(a1) * rxOut, z1 = Math.sin(a1) * rzOut;
        const x2 = Math.cos(a1) * rxIn, z2 = Math.sin(a1) * rzIn;
        const len = Math.hypot(x1 - x2, z1 - z2);
        const truss = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, len), trussMat);
        truss.position.set((x1 + x2) / 2, 19.6, (z1 + z2) / 2);
        truss.lookAt(x2, 20.6, z2);
        this.roofGroup.add(truss);

        // Anel opaco externo
        const mxOut = Math.cos(am) * ((rxOut + rxMid) / 2);
        const mzOut = Math.sin(am) * ((rzOut + rzMid) / 2);
        const wSeg = Math.hypot(Math.cos(a2) * rxOut - x1, Math.sin(a2) * rzOut - z1) * 1.04;
        const dOut = Math.hypot(Math.cos(am) * (rxOut - rxMid), Math.sin(am) * (rzOut - rzMid));
        const pOut = new THREE.Mesh(new THREE.BoxGeometry(wSeg, 0.28, dOut), outerMat);
        pOut.position.set(mxOut, 19.0, mzOut);
        pOut.lookAt(0, 21.5, 0);
        this.roofGroup.add(pOut);

        // Borda interna translúcida (membrana PTFE)
        const mxIn = Math.cos(am) * ((rxMid + rxIn) / 2);
        const mzIn = Math.sin(am) * ((rzMid + rzIn) / 2);
        const wIn = wSeg * 0.78;
        const dIn = Math.hypot(Math.cos(am) * (rxMid - rxIn), Math.sin(am) * (rzMid - rzIn));
        const pIn = new THREE.Mesh(new THREE.BoxGeometry(wIn, 0.16, dIn), innerMat);
        pIn.position.set(mxIn, 20.4, mzIn);
        pIn.lookAt(0, 22.0, 0);
        this.roofGroup.add(pIn);

        // Faixa de refletores LED no anel interno
        if (i % 2 === 0) {
          const led = new THREE.Mesh(new THREE.BoxGeometry(wIn * 0.7, 0.25, 0.6), ledRingMat);
          led.position.set(Math.cos(am) * rxIn, 20.8, Math.sin(am) * rzIn);
          led.lookAt(0, 0, 0);
          this.roofGroup.add(led);
        }
      }

      this.scene.add(this.roofGroup);
    },

    setOla(on) {
      this.olaActive = on;
      if (!on && this.ready && this._lastSync) {
        this.syncState(this._lastSync.stadium, this._lastSync.cart, this._lastSync.E);
      }
    },

    /* ---------------- Sincronização ---------------- */
    syncState(stadium, cart, E) {
      if (!this.ready) return;
      this._lastSync = { stadium, cart, E };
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
        const sc = selected ? 1.26 : hovered && s.status !== 'occupied' ? 1.15 : 1;
        dummy.position.set(rec.pos.x, rec.pos.y + lift, rec.pos.z);
        dummy.rotation.set(0, rec.rotY, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        this.seatMesh.setMatrixAt(i, dummy.matrix);
      }
      this.seatMesh.instanceColor.needsUpdate = true;
      this.seatMesh.instanceMatrix.needsUpdate = true;

      stadium.forEach(sec => {
        const occ = sec.seats.filter(x => x.status === 'occupied').length;
        const ring = this.alertRings[sec.id];
        if (ring) ring.material.opacity = occ / sec.capacity >= E.densityAlert ? 0.9 : 0.0;
      });
    },

    /* ---------------- Câmera ---------------- */
    focusPreset(preset, arg) {
      if (!this.ready) return;
      const THREE = global.THREE;
      let toPos, toTarget;

      if (preset === 'overview') {
        toPos = new THREE.Vector3(84, 88, 102);
        toTarget = new THREE.Vector3(0, 2, 0);
      } else if (preset === 'field') {
        toPos = new THREE.Vector3(0, 2.0, 44);
        toTarget = new THREE.Vector3(0, 3.0, -25);
      } else if (preset === 'sector') {
        const map = {
          norte: [[0, 30, -14], [0, 4, -64]],
          sul:   [[0, 30, 14], [0, 4, 64]],
          leste: [[10, 30, 0], [44, 4, 0]],
          oeste: [[-10, 30, 0], [-44, 4, 0]]
        };
        const p = map[arg] || [[102, 74, 118], [0, 2, 0]];
        toPos = new THREE.Vector3(...p[0]);
        toTarget = new THREE.Vector3(...p[1]);
      } else if (preset === 'seat') {
        const idx = this.seatIndexById[arg];
        if (idx == null) return;
        const rec = this.seatRecords[idx];
        toPos = new THREE.Vector3(rec.pos.x, rec.pos.y + 1.2, rec.pos.z);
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

    /* ---------------- Raycasting & Eventos ---------------- */
    _bindEvents() {
      let downPos = null;
      this.canvas.addEventListener('pointerdown', e => {
        downPos = { x: e.clientX, y: e.clientY };
        this.camAnim = null;
        if (this.tourActive) {
          this.setTour(false);
          if (this.callbacks.onTourStop) this.callbacks.onTourStop();
        }
      });

      this.canvas.addEventListener('pointermove', e => {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this.mouseParallax.x = this.pointer.x;
        this.mouseParallax.y = this.pointer.y;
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
        if (dist > 6) return;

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
      this.tooltip.style.left = Math.min(px + 14, wrapW - 195) + 'px';
      this.tooltip.style.top = Math.max(py - 12, 10) + 'px';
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
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.005);
      Object.values(this.alertRings).forEach(r => {
        if (r.material.opacity > 0) r.material.opacity = pulse;
      });

      // Placas de publicidade LED deslizantes + Shader da fachada + Partículas
      const now = performance.now() * 0.001;
      if (this.ribbonTex) this.ribbonTex.offset.x += 0.0016;
      if (this.facadeUniforms) {
        this.facadeUniforms.uTime.value = now;
        this.facadeUniforms.uGoal.value = this.goalTimer > 0 ? 1.0 : 0.0;
      }
      if (this.dustPoints) {
        this.dustPoints.rotation.y = now * 0.03;
      }

      // Parallax sutil de profundidade acompanhando o ponteiro
      if (!this.tourActive && !this.autoRotate) {
        const targetRotY = this.mouseParallax.x * 0.025;
        this.scene.rotation.y += (targetRotY - this.scene.rotation.y) * 0.04;
      } else {
        this.scene.rotation.y += (0 - this.scene.rotation.y) * 0.06;
      }

      // Efeito "Ola" da torcida nas arquibancadas
      if (this.olaActive && this.seatMesh && this.seatRecords.length) {
        const dummy = new global.THREE.Object3D();
        for (let i = 0; i < this.seatRecords.length; i++) {
          const rec = this.seatRecords[i];
          if (rec.seat.status !== 'occupied') continue;
          const ang = Math.atan2(rec.pos.z, rec.pos.x);
          const wave = Math.max(0, Math.sin(ang * 2.0 - now * 4.5));
          dummy.position.set(rec.pos.x, rec.pos.y + wave * 0.65, rec.pos.z);
          dummy.rotation.set(0, rec.rotY, 0);
          dummy.scale.set(1, 1 + wave * 0.35, 1);
          dummy.updateMatrix();
          this.seatMesh.setMatrixAt(i, dummy.matrix);
        }
        this.seatMesh.instanceMatrix.needsUpdate = true;
      }

      // Efeito de pulso dos holofotes em comemoração de gol
      if (this.goalTimer > 0) {
        this.goalTimer = Math.max(0, this.goalTimer - 0.016);
        const flash = 1.2 + Math.sin(performance.now() * 0.025) * 0.9;
        this.floodLights.forEach(l => { l.intensity = flash; });
        if (this.goalTimer === 0) this.setWeather(this.weatherMode);
      }

      // Fogos de artifício
      for (let f = this.fireworks.length - 1; f >= 0; f--) {
        const fw = this.fireworks[f];
        fw.life -= 0.011;
        const arr = fw.pts.geometry.attributes.position.array;
        for (let i = 0; i < fw.vel.length / 3; i++) {
          arr[i * 3] += fw.vel[i * 3];
          arr[i * 3 + 1] += fw.vel[i * 3 + 1];
          arr[i * 3 + 2] += fw.vel[i * 3 + 2];
          fw.vel[i * 3 + 1] -= 0.008; // gravidade
        }
        fw.pts.geometry.attributes.position.needsUpdate = true;
        fw.pts.material.opacity = Math.max(0, fw.life);
        if (fw.life <= 0) {
          this.scene.remove(fw.pts);
          this.fireworks.splice(f, 1);
        }
      }

      // Simulação de fluxo de evacuação pelos vomitórios
      if (this.evacFlow) {
        const ef = this.evacFlow;
        ef.life -= 0.0045;
        const arr = ef.pts.geometry.attributes.position.array;
        for (let i = 0; i < ef.dirs.length / 3; i++) {
          arr[i * 3] += ef.dirs[i * 3];
          arr[i * 3 + 1] += ef.dirs[i * 3 + 1];
          arr[i * 3 + 2] += ef.dirs[i * 3 + 2];
        }
        ef.pts.geometry.attributes.position.needsUpdate = true;
        ef.pts.material.opacity = Math.max(0, ef.life);
        if (ef.life <= 0) {
          this.scene.remove(ef.pts);
          this.evacFlow = null;
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    }
  };

  global.Stadium3D = Stadium3D;
})(window);
