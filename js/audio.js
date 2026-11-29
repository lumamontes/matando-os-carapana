/**
 * Motor de áudio (Web Audio API + fallback seguro):
 * - Usa tec.wav e zumbido.mp3 originais do projeto
 * - Controla múltiplos "tec" no mesmo combo com leve espaçamento e compressor para não estourar
 * - Sintetiza a trilha rítmica da rodada e o som de janela batendo ao zerar o relógio
 */
(function (global) {
  'use strict';

  class SoundEngine {
    constructor(manifest) {
      this.manifest = manifest;
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.musicGain = null;
      this.sfxGain = null;

      this.buffers = {
        tec: null,
        zumbido: null
      };
      this.rawAudioPromises = {
        tec: this.prefetchRaw(this.manifest.audio.tec.src),
        zumbido: this.prefetchRaw(this.manifest.audio.zumbido.src)
      };

      this.muted = false;
      this.paused = false;

      // Controle anti-saturação para múltiplos "tec" em um mesmo gesto
      this.lastTecScheduledAt = 0;

      // Estado do zumbido da cutscene
      this.buzzSource = null;
      this.buzzGain = null;

      // Estado do sequenciador musical procedural
      this.musicRunning = false;
      this.musicStep = 0;
      this.nextNoteTime = 0;
      this.musicTimerId = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended' && !this.paused) {
          this.ctx.resume().catch(() => {});
        }
        return;
      }

      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.95;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.38;

      this.sfxGain.connect(this.compressor);
      this.musicGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.preloadBuffer('tec');
      this.preloadBuffer('zumbido');
    }

    prefetchRaw(src) {
      if (!src) return Promise.resolve(null);
      return fetch(src)
        .then((res) => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.arrayBuffer();
        })
        .catch(() => null);
    }

    preloadBuffer(key) {
      if (!this.ctx || !this.rawAudioPromises[key]) return;
      this.rawAudioPromises[key]
        .then((arr) => {
          if (!arr) return null;
          return this.ctx.decodeAudioData(arr.slice(0));
        })
        .then((decoded) => {
          if (decoded) this.buffers[key] = decoded;
        })
        .catch(() => {
          // Em file:// sem servidor local, usamos fallback de síntese para nunca ficar mudo
          this.buffers[key] = null;
        });
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
      }
    }

    isMuted() {
      return this.muted;
    }

    pauseAll() {
      this.paused = true;
      this.stopMusicLoopTimer();
      this.stopIntroBuzz();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }

    resumeAll() {
      this.paused = false;
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => {
          if (this.musicRunning) {
            this.nextNoteTime = this.ctx.currentTime + 0.04;
            this.startMusicLoopTimer();
          }
        }).catch(() => {});
      } else if (this.musicRunning) {
        this.startMusicLoopTimer();
      }
    }

    /**
     * Toca o estalo elétrico ("tec").
     * Se vários carapanãs forem acertados no mesmo quadro/golpe, escalona cada estalo
     * por ~44ms com leve subida de tom e atenuação progressiva para soar limpo, sem estourar.
     */
    playTec(comboIndex, isFirstHit) {
      this.init();
      if (!this.ctx || this.muted || this.paused) return;

      const now = this.ctx.currentTime;
      const minGap = 0.044;
      const when = Math.max(now, this.lastTecScheduledAt + minGap);
      this.lastTecScheduledAt = Math.min(when, now + 0.22);

      // Abaixa rapidamente a música no primeiro tec para garantir que o som do golpe brilhe
      if (isFirstHit && this.musicGain) {
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setValueAtTime(0.12, now);
        this.musicGain.gain.linearRampToValueAtTime(0.38, now + 0.45);
      }

      const idx = Math.max(0, comboIndex || 0);
      const gainLevel = Math.max(0.45, 0.9 - idx * 0.09);
      const pitchShift = Math.min(1.36, 0.98 + idx * 0.08);

      if (this.buffers.tec) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers.tec;
        src.playbackRate.value = pitchShift;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(gainLevel, when);
        src.connect(g);
        g.connect(this.sfxGain);
        src.start(when);
      } else {
        this.playSynthTec(when, gainLevel, pitchShift);
      }
    }

    playSynthTec(when, gainLevel, pitchShift) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1400 * pitchShift, when);
      osc.frequency.exponentialRampToValueAtTime(190, when + 0.085);
      g.gain.setValueAtTime(0.45 * gainLevel, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(when);
      osc.stop(when + 0.1);
    }

    /**
     * Toca o zumbido curto somente durante a cutscene inicial.
     */
    playIntroBuzz(durationSec) {
      this.init();
      if (!this.ctx || this.muted) return;
      this.stopIntroBuzz();

      const dur = durationSec || 1.75;
      const now = this.ctx.currentTime;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.42, now + 0.18);
      g.gain.setValueAtTime(0.42, now + Math.max(0.25, dur - 0.35));
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      g.connect(this.sfxGain);
      this.buzzGain = g;

      if (this.buffers.zumbido) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers.zumbido;
        src.loop = false;
        src.connect(g);
        src.start(now, 0.2, dur + 0.05);
        this.buzzSource = src;
      } else {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(410, now);
        osc.frequency.linearRampToValueAtTime(465, now + dur * 0.5);
        osc.frequency.linearRampToValueAtTime(390, now + dur);
        osc.connect(g);
        osc.start(now);
        osc.stop(now + dur + 0.05);
        this.buzzSource = osc;
      }
    }

    stopIntroBuzz() {
      if (this.buzzSource) {
        try { this.buzzSource.stop(); } catch (_) {}
        this.buzzSource = null;
      }
      this.buzzGain = null;
    }

    /**
     * Som sintetizado de janela de madeira batendo ao fim da rodada.
     */
    playWindowSlam() {
      this.init();
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;

      // Pancada grave da madeira
      const thud = this.ctx.createOscillator();
      const thudG = this.ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(165, now);
      thud.frequency.exponentialRampToValueAtTime(42, now + 0.22);
      thudG.gain.setValueAtTime(0.85, now);
      thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      thud.connect(thudG);
      thudG.connect(this.sfxGain);
      thud.start(now);
      thud.stop(now + 0.26);

      // Estalo seco da trava fechando logo depois
      const len = Math.floor(this.ctx.sampleRate * 0.14);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.025));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950;
      const nG = this.ctx.createGain();
      nG.gain.setValueAtTime(0.55, now + 0.02);
      noise.connect(bp);
      bp.connect(nG);
      nG.connect(this.sfxGain);
      noise.start(now + 0.02);
    }

    /**
     * Música rítmica procedural (groove animado estilo carimbó/marimba leve)
     * Inicia com leve atraso (0.14s) para nunca abafar o primeiro "tec"!
     */
    startMusic(delaySec) {
      this.init();
      if (!this.ctx || this.musicRunning) return;
      this.musicRunning = true;
      this.musicStep = 0;
      const delay = delaySec || 0.14;
      this.nextNoteTime = this.ctx.currentTime + delay;
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setValueAtTime(0.01, this.ctx.currentTime);
      this.musicGain.gain.linearRampToValueAtTime(0.38, this.ctx.currentTime + delay + 0.35);
      this.startMusicLoopTimer();
    }

    stopMusic() {
      this.musicRunning = false;
      this.stopMusicLoopTimer();
    }

    startMusicLoopTimer() {
      this.stopMusicLoopTimer();
      this.musicTimerId = setInterval(() => this.scheduleMusicSteps(), 45);
    }

    stopMusicLoopTimer() {
      if (this.musicTimerId) {
        clearInterval(this.musicTimerId);
        this.musicTimerId = null;
      }
    }

    scheduleMusicSteps() {
      if (!this.musicRunning || !this.ctx || this.paused || this.ctx.state !== 'running') return;
      const stepDur = 0.135; // ~111 BPM em semicolcheias
      while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
        this.triggerMusicStep(this.musicStep, this.nextNoteTime);
        this.nextNoteTime += stepDur;
        this.musicStep = (this.musicStep + 1) % 16;
      }
    }

    triggerMusicStep(step, t) {
      // Linha de baixo sincopada (Ré menor / Sol)
      const bassNotes = [146.83, 0, 0, 146.83, 174.61, 0, 196.0, 0, 146.83, 0, 130.81, 0, 164.81, 0, 196.0, 0];
      const melodyNotes = [587.33, 0, 698.46, 659.25, 0, 587.33, 523.25, 0, 587.33, 0, 783.99, 698.46, 0, 659.25, 587.33, 523.25];

      const bass = bassNotes[step];
      if (bass > 0) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(bass, t);
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        o.connect(g);
        g.connect(this.musicGain);
        o.start(t);
        o.stop(t + 0.17);
      }

      const mel = melodyNotes[step];
      if (mel > 0) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(mel, t);
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        o.connect(g);
        g.connect(this.musicGain);
        o.start(t);
        o.stop(t + 0.12);
      }

      // Percussão leve (maraca/xequerê no contratempo + bumbo)
      if (step % 4 === 0) {
        const k = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        k.type = 'sine';
        k.frequency.setValueAtTime(115, t);
        k.frequency.exponentialRampToValueAtTime(44, t + 0.08);
        kg.gain.setValueAtTime(0.32, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        k.connect(kg);
        kg.connect(this.musicGain);
        k.start(t);
        k.stop(t + 0.1);
      } else if (step % 2 === 1) {
        const nLen = Math.floor(this.ctx.sampleRate * 0.03);
        const nb = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
        const d = nb.getChannelData(0);
        for (let i = 0; i < nLen; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / nLen);
        const ns = this.ctx.createBufferSource();
        ns.buffer = nb;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 4200;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.08, t);
        ns.connect(hp);
        hp.connect(ng);
        ng.connect(this.musicGain);
        ns.start(t);
      }
    }
  }

  global.SoundEngine = SoundEngine;
})(window);
