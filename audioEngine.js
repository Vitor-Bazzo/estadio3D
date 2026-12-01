/* =========================================================
   audioEngine.js — Síntese de áudio Web Audio API (zero MP3)
   ========================================================= */
(function (global) {
  'use strict';

  const AudioEngine = {
    ctx: null,
    enabled: false,
    ambientGain: null,
    ambientSource: null,

    _ensure() {
      if (!this.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    },

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        if (!this._ensure()) { this.enabled = false; return false; }
        this._startAmbient();
        this.playClick(660);
      } else {
        this._stopAmbient();
      }
      return this.enabled;
    },

    _createNoiseBuffer(seconds) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * seconds, sr);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        // Ruído rosa/marrom suave para soar como murmúrio de multidão
        data[i] = (last + 0.04 * white) / 1.04;
        last = data[i];
      }
      return buf;
    },

    _startAmbient() {
      if (!this.ctx || this.ambientSource) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this._createNoiseBuffer(3);
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.08;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
      this.ambientSource = src;
      this.ambientGain = gain;
    },

    _stopAmbient() {
      if (this.ambientSource) {
        try { this.ambientSource.stop(); } catch (_) {}
        this.ambientSource = null;
      }
    },

    playClick(freq = 520) {
      if (!this.enabled || !this._ensure()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, t + 0.06);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t); osc.stop(t + 0.09);
    },

    playGoal() {
      if (!this.enabled || !this._ensure()) return;
      const t = this.ctx.currentTime;
      // Apito duplo do árbitro
      [0, 0.16].forEach(offset => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(2850, t + offset);
        osc.frequency.setValueAtTime(2720, t + offset + 0.05);
        g.gain.setValueAtTime(0.07, t + offset);
        g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.12);
        osc.connect(g); g.connect(this.ctx.destination);
        osc.start(t + offset); osc.stop(t + offset + 0.13);
      });

      // Rugido da torcida
      const roar = this.ctx.createBufferSource();
      roar.buffer = this._createNoiseBuffer(2.6);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650, t);
      filter.frequency.linearRampToValueAtTime(1100, t + 0.8);
      filter.Q.value = 0.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.01, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
      roar.connect(filter); filter.connect(g); g.connect(this.ctx.destination);
      roar.start(t); roar.stop(t + 2.6);
    },

    playSuccess() {
      if (!this.enabled || !this._ensure()) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        const t = this.ctx.currentTime + idx * 0.07;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n, t);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g); g.connect(this.ctx.destination);
        osc.start(t); osc.stop(t + 0.24);
      });
    }
  };

  global.AudioEngine = AudioEngine;
})(window);
