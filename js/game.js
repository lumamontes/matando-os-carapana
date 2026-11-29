/**
 * Controlador principal do jogo "Matando os Carapanã".
 * Estados: menu -> cutscene (1x por sessão) -> playing -> paused / gameover
 */
(function (global) {
  'use strict';

  const SESSION_KEY = 'matando_carapana_session_v1';
  const ROUND_DURATION = 30;

  const { loadAssets } = global.CarapanaAssets;
  const SoundEngine = global.SoundEngine;
  const CollageRoom = global.CollageRoom;
  const WaveDirector = global.WaveDirector;
  const { SparkParticle, FloatingText, RacketVisual } = global.CarapanaEntities;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /**
   * Distância mínima de um ponto P até o segmento AB, retornando distância,
   * ponto mais próximo e parâmetro t em [0, 1].
   */
  function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    let t = 0;
    if (lenSq > 0.0001) {
      t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    }
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dist = Math.hypot(px - cx, py - cy);
    return { dist, cx, cy, t };
  }

  function loadSession() {
    try {
      const raw = global.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return { introPlayed: false, lastScore: null, bestScore: null };
      const parsed = JSON.parse(raw);
      return {
        introPlayed: !!parsed.introPlayed,
        lastScore: typeof parsed.lastScore === 'number' ? parsed.lastScore : null,
        bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : null
      };
    } catch (_) {
      return { introPlayed: false, lastScore: null, bestScore: null };
    }
  }

  function saveSession(data) {
    try {
      global.sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
    } catch (_) {
      // Ignora em contextos com storage bloqueado
    }
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');

      this.els = {
        hud: document.getElementById('hud'),
        scoreCard: document.getElementById('hud-score-card'),
        scoreVal: document.getElementById('hud-score'),
        timerCard: document.getElementById('hud-timer-card'),
        timerVal: document.getElementById('hud-timer'),
        btnMute: document.getElementById('btn-mute'),
        muteIcon: document.getElementById('mute-icon'),
        btnPause: document.getElementById('btn-pause'),
        hudTitleBadge: document.getElementById('hud-title-badge'),
        hudTitleImg: document.getElementById('hud-title-img'),
        swipeHint: document.getElementById('swipe-hint'),
        btnSkipCutscene: document.getElementById('btn-skip-cutscene'),

        screenMenu: document.getElementById('screen-menu'),
        menuTitleImg: document.getElementById('menu-title-img'),
        menuStats: document.getElementById('menu-session-stats'),
        btnPlay: document.getElementById('btn-play'),
        btnMenuMute: document.getElementById('btn-menu-mute'),

        screenPause: document.getElementById('screen-pause'),
        btnResume: document.getElementById('btn-resume'),
        btnPauseMute: document.getElementById('btn-pause-mute'),

        screenGameover: document.getElementById('screen-gameover'),
        recordStamp: document.getElementById('new-record-stamp'),
        finalHits: document.getElementById('final-hits'),
        finalScore: document.getElementById('final-score'),
        finalBest: document.getElementById('final-best'),
        btnReplay: document.getElementById('btn-replay')
      };

      this.assets = null;
      this.sound = null;
      this.room = null;
      this.waves = new WaveDirector();
      this.racket = null;

      this.session = loadSession();
      this.bounds = { w: 800, h: 600, dpr: 1 };

      // Estado geral: 'loading' | 'menu' | 'cutscene' | 'playing' | 'paused' | 'closing' | 'gameover'
      this.state = 'loading';
      this.globalTime = 0;
      this.lastFrameTs = 0;

      // Estado da cutscene
      this.cutsceneTime = 0;
      this.cutsceneBuzzStarted = false;
      this.cutsceneDuration = 4.9;

      // Estado da rodada
      this.roundPhase = 'first_target'; // 'first_target' | 'active'
      this.timeLeft = ROUND_DURATION;
      this.elapsedRound = 0;
      this.score = 0;
      this.hitsCount = 0;
      this.closingTimer = 0;

      this.mosquitoes = [];
      this.sparks = [];
      this.smokes = [];
      this.floatingTexts = [];

      // Estado da raquetada contínua
      this.activePointerId = null;
      this.isSwiping = false;
      this.prevPointerX = 0;
      this.prevPointerY = 0;
      this.currPointerX = 0;
      this.currPointerY = 0;
      this.pointerHovering = false;
      this.swipeHits = 0;
      this.lastVelocityX = 0;
      this.lastVelocityY = 0;
    }

    bootstrap() {
      loadAssets()
        .then((loaded) => {
          this.assets = loaded;
          this.sound = new SoundEngine(loaded.manifest);
          this.room = new CollageRoom(loaded);
          this.racket = new RacketVisual(loaded);

          this.prepareMenuTitleCrop();
          this.handleResize();
          this.bindEvents();
          this.refreshMenuUI();
          this.state = 'menu';

          this.lastFrameTs = performance.now();
          requestAnimationFrame((ts) => this.loop(ts));
        })
        .catch((err) => {
          console.error(err);
        });
    }

    /**
     * Recorta a área útil do PNG do título mantendo a arte original intacta no menu.
     */
    prepareMenuTitleCrop() {
      const tInfo = this.assets.images.titulo;
      const c = document.createElement('canvas');
      c.width = tInfo.meta.crop.w;
      c.height = tInfo.meta.crop.h;
      const g = c.getContext('2d');
      g.drawImage(
        tInfo.img,
        tInfo.meta.crop.x,
        tInfo.meta.crop.y,
        tInfo.meta.crop.w,
        tInfo.meta.crop.h,
        0,
        0,
        c.width,
        c.height
      );
      const titleUrl = c.toDataURL('image/png');
      this.els.menuTitleImg.src = titleUrl;
      if (this.els.hudTitleImg) {
        this.els.hudTitleImg.src = titleUrl;
      }
    }

    handleResize() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = global.innerWidth;
      const h = global.innerHeight;
      this.bounds = { w, h, dpr };

      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (this.room) {
        this.room.resize(w, h);
      }
    }

    bindEvents() {
      global.addEventListener('resize', () => this.handleResize());

      // Botões de tela (nunca iniciam raquetada no canvas)
      this.els.btnPlay.addEventListener('click', () => {
        this.sound.init();
        this.startNewAttempt();
      });

      this.els.btnReplay.addEventListener('click', () => {
        this.sound.init();
        this.startNewAttempt();
      });

      this.els.btnPause.addEventListener('click', () => {
        if (this.state === 'playing') {
          this.pauseGame();
        }
      });

      this.els.btnResume.addEventListener('click', () => {
        if (this.state === 'paused') {
          this.resumeGame();
        }
      });

      this.els.btnSkipCutscene.addEventListener('click', () => {
        if (this.state === 'cutscene') {
          this.finishCutscene();
        }
      });

      const toggleMute = () => {
        this.sound.init();
        this.sound.setMuted(!this.sound.isMuted());
        this.syncMuteLabels();
      };
      this.els.btnMute.addEventListener('click', toggleMute);
      this.els.btnMenuMute.addEventListener('click', toggleMute);
      this.els.btnPauseMute.addEventListener('click', toggleMute);

      // Eventos unificados de mouse e toque diretamente no canvas
      this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
      this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
      this.canvas.addEventListener('pointerup', (e) => this.onPointerUpOrCancel(e));
      this.canvas.addEventListener('pointercancel', (e) => this.onPointerUpOrCancel(e));
      this.canvas.addEventListener('lostpointercapture', (e) => this.onPointerUpOrCancel(e));
      this.canvas.addEventListener('pointerleave', () => {
        this.pointerHovering = false;
      });

      // Evita golpe preso ao sair da aba ou perder o foco
      global.addEventListener('blur', () => {
        this.endSwipe();
        if (this.state === 'playing') {
          this.pauseGame();
        }
      });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.endSwipe();
          if (this.state === 'playing') {
            this.pauseGame();
          }
        }
      });
    }

    syncMuteLabels() {
      const muted = this.sound.isMuted();
      this.els.muteIcon.textContent = muted ? '🔇' : '🔊';
      const txt = muted ? 'Som: Desligado' : 'Som: Ligado';
      this.els.btnMenuMute.textContent = txt;
      this.els.btnPauseMute.textContent = txt;
    }

    refreshMenuUI() {
      this.syncMuteLabels();
      const hasCompleted = this.session.lastScore !== null;
      this.els.btnPlay.textContent = hasCompleted ? 'Jogar de novo' : 'Jogar';
      if (hasCompleted) {
        const best = this.session.bestScore !== null ? this.session.bestScore : this.session.lastScore;
        this.els.menuStats.textContent =
          `Última rodada: ${this.session.lastScore} pontos · Recorde da sessão: ${best}`;
        this.els.menuStats.classList.remove('hidden');
      } else {
        this.els.menuStats.classList.add('hidden');
      }
    }

    startNewAttempt() {
      this.els.screenMenu.classList.add('hidden');
      this.els.screenGameover.classList.add('hidden');
      this.els.screenPause.classList.add('hidden');
      this.resetRoundEntities();

      if (!this.session.introPlayed) {
        this.startCutscene();
      } else {
        this.beginPlayingWithFirstMosquito();
      }
    }

    resetRoundEntities() {
      this.timeLeft = ROUND_DURATION;
      this.elapsedRound = 0;
      this.score = 0;
      this.hitsCount = 0;
      this.roundPhase = 'first_target';
      this.mosquitoes = [];
      this.sparks = [];
      this.smokes = [];
      this.floatingTexts = [];
      this.waves.reset();
      this.endSwipe();
      if (this.racket) {
        this.racket.clearTrail();
        this.racket.visible = false;
      }
      this.updateHUD();
    }

    startCutscene() {
      this.state = 'cutscene';
      this.cutsceneTime = 0;
      this.cutsceneBuzzStarted = false;
      this.els.hud.classList.add('hidden');
      this.els.hudTitleBadge.classList.add('hidden');
      this.els.swipeHint.classList.add('hidden');
      this.els.btnSkipCutscene.classList.remove('hidden');
    }

    finishCutscene() {
      this.sound.stopIntroBuzz();
      this.session.introPlayed = true;
      saveSession(this.session);
      this.els.btnSkipCutscene.classList.add('hidden');
      this.beginPlayingWithFirstMosquito();
    }

    beginPlayingWithFirstMosquito() {
      this.state = 'playing';
      this.roundPhase = 'first_target';
      this.timeLeft = ROUND_DURATION;
      this.elapsedRound = 0;
      this.score = 0;
      this.hitsCount = 0;
      this.mosquitoes = [
        this.waves.spawnTutorialMosquito(this.bounds, this.room.windowRect)
      ];
      this.els.hud.classList.remove('hidden');
      this.els.hudTitleBadge.classList.remove('hidden');
      this.els.swipeHint.classList.remove('hidden');
      this.els.btnSkipCutscene.classList.add('hidden');
      this.updateHUD();
    }

    pauseGame() {
      this.endSwipe();
      this.state = 'paused';
      this.sound.pauseAll();
      this.els.screenPause.classList.remove('hidden');
      this.syncMuteLabels();
    }

    resumeGame() {
      this.els.screenPause.classList.add('hidden');
      this.state = 'playing';
      this.sound.resumeAll();
      this.lastFrameTs = performance.now();
    }

    finishRound() {
      // Encerra o golpe atual contando tudo que já foi acertado até o instante zero
      this.endSwipe();
      this.timeLeft = 0;
      this.updateHUD();
      this.sound.stopMusic();
      this.sound.stopIntroBuzz();
      this.sound.playWindowSlam();

      this.state = 'closing';
      this.closingTimer = 0.42;
      this.els.swipeHint.classList.add('hidden');
      this.els.hud.classList.add('hidden');
      this.els.hudTitleBadge.classList.add('hidden');
    }

    showGameOverScreen() {
      this.state = 'gameover';
      const hadPrevRound = this.session.lastScore !== null;
      const prevBest = this.session.bestScore !== null ? this.session.bestScore : 0;
      const isNewRecord = hadPrevRound && this.score > prevBest;
      const nextBest = this.session.bestScore === null
        ? this.score
        : Math.max(this.session.bestScore, this.score);

      this.session.introPlayed = true;
      this.session.lastScore = this.score;
      this.session.bestScore = nextBest;
      saveSession(this.session);

      this.els.finalHits.textContent = String(this.hitsCount);
      this.els.finalScore.textContent = String(this.score);
      this.els.finalBest.textContent = String(nextBest);

      if (isNewRecord) {
        this.els.recordStamp.classList.remove('hidden');
      } else {
        this.els.recordStamp.classList.add('hidden');
      }

      this.els.screenGameover.classList.remove('hidden');
    }

    updateHUD() {
      this.els.scoreVal.textContent = String(this.score);
      const secs = Math.ceil(Math.max(0, this.timeLeft));
      this.els.timerVal.textContent = secs + 's';
      if (secs <= 8 && this.roundPhase === 'active') {
        this.els.timerCard.classList.add('urgent');
      } else {
        this.els.timerCard.classList.remove('urgent');
      }
    }

    pulseScoreHUD() {
      this.els.scoreCard.classList.remove('pulse');
      // Força reflow para reiniciar animação curta
      void this.els.scoreCard.offsetWidth;
      this.els.scoreCard.classList.add('pulse');
    }

    /* ================= Entrada da Raquete ================= */

    getCanvasCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    getMeshHitRadius() {
      const baseH = clamp(Math.min(this.bounds.w, this.bounds.h) * 0.42, 165, 245);
      // Raio médio da malha elétrica da raquete em pixels da tela
      return baseH * 0.21;
    }

    onPointerDown(e) {
      if (this.state !== 'playing') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.activePointerId !== null) return;

      this.sound.init();
      const pt = this.getCanvasCoords(e);
      this.activePointerId = e.pointerId;
      this.isSwiping = true;
      this.swipeHits = 0;
      this.prevPointerX = pt.x;
      this.prevPointerY = pt.y;
      this.currPointerX = pt.x;
      this.currPointerY = pt.y;
      this.lastVelocityX = 0;
      this.lastVelocityY = 0;

      if (this.canvas.setPointerCapture) {
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }

      this.racket.clearTrail();
      this.racket.pushTrail(pt.x, pt.y);
      this.racket.setPose(pt.x, pt.y, 0, 0, true, true);

      // Permite acertar imediatamente se encostar direto no carapanã
      this.checkSegmentHits(pt.x, pt.y, pt.x, pt.y);
    }

    onPointerMove(e) {
      const pt = this.getCanvasCoords(e);
      if (this.state !== 'playing') return;

      if (this.isSwiping && e.pointerId === this.activePointerId) {
        this.lastVelocityX = (pt.x - this.currPointerX) * 45;
        this.lastVelocityY = (pt.y - this.currPointerY) * 45;
        this.prevPointerX = this.currPointerX;
        this.prevPointerY = this.currPointerY;
        this.currPointerX = pt.x;
        this.currPointerY = pt.y;

        this.racket.pushTrail(pt.x, pt.y);
        this.racket.setPose(pt.x, pt.y, this.lastVelocityX, this.lastVelocityY, true, true);

        this.checkSegmentHits(this.prevPointerX, this.prevPointerY, this.currPointerX, this.currPointerY);
      } else if (!this.isSwiping && e.pointerType === 'mouse') {
        this.pointerHovering = true;
        this.currPointerX = pt.x;
        this.currPointerY = pt.y;
        this.racket.setPose(pt.x, pt.y, 0, 0, false, true);
      }
    }

    onPointerUpOrCancel(e) {
      if (e && this.activePointerId !== null && e.pointerId !== this.activePointerId) {
        return;
      }
      if (e && this.canvas.releasePointerCapture && this.activePointerId !== null) {
        try { this.canvas.releasePointerCapture(this.activePointerId); } catch (_) {}
      }
      this.endSwipe();
    }

    endSwipe() {
      if (!this.isSwiping) {
        this.activePointerId = null;
        return;
      }

      if (this.swipeHits >= 2) {
        const n = this.swipeHits;
        const totalPts = 2 * n - 1;
        let label = `COMBO x${n}! +${totalPts}`;
        let color = '#ffeb5b';
        let fontSize = 32;

        if (n === 2) {
          label = 'DUPLA! +3';
          color = '#fff275';
          fontSize = 28;
        } else if (n === 3) {
          label = 'TRIPLA! +5';
          color = '#7df9ff';
          fontSize = 32;
          this.spawnSparkBurst(this.currPointerX, this.currPointerY, 16, true);
          this.pulseScoreHUD();
        } else {
          if (n === 4) label = 'QUÁDRUPLA! +7';
          color = '#ff9f43';
          fontSize = 34;
          this.spawnSparkBurst(this.currPointerX, this.currPointerY, 20, true);
          this.pulseScoreHUD();
        }

        this.floatingTexts.push(new FloatingText({
          text: label,
          x: this.currPointerX,
          y: this.currPointerY - 18,
          isCombo: true,
          color: color,
          fontSize: fontSize
        }));
      }

      this.isSwiping = false;
      this.activePointerId = null;
      this.swipeHits = 0;

      if (this.racket) {
        this.racket.active = false;
        if (!this.pointerHovering) {
          this.racket.visible = false;
        }
      }
    }

    checkSegmentHits(ax, ay, bx, by) {
      const meshR = this.getMeshHitRadius();
      const hitsThisStep = [];

      for (let i = 0; i < this.mosquitoes.length; i++) {
        const m = this.mosquitoes[i];
        if (m.state !== 'flying') continue;

        const res = closestPointOnSegment(m.x, m.y, ax, ay, bx, by);
        if (res.dist <= meshR + m.hitRadius) {
          hitsThisStep.push({ mosquito: m, res: res });
        }
      }

      if (hitsThisStep.length === 0) return;

      // Ordena pela posição ao longo da passada para os "tec" e faíscas seguirem o gesto
      hitsThisStep.sort((u, v) => u.res.t - v.res.t);

      for (let i = 0; i < hitsThisStep.length; i++) {
        const { mosquito, res } = hitsThisStep[i];
        if (!mosquito.triggerShock()) continue;

        const wasFirstTarget = this.roundPhase === 'first_target';
        this.swipeHits += 1;
        this.hitsCount += 1;
        const pointsEarned = this.swipeHits === 1 ? 1 : 2;
        this.score += pointsEarned;

        this.sound.playTec(this.swipeHits - 1, wasFirstTarget);

        // Se foi o primeiro carapanã, começa o cronômetro, a música e as levas!
        if (wasFirstTarget) {
          this.roundPhase = 'active';
          this.els.swipeHint.classList.add('hidden');
          this.sound.startMusic(0.16);
        }

        this.spawnSparkBurst(res.cx, res.cy, this.swipeHits >= 3 ? 14 : 9, this.swipeHits >= 3);
        this.floatingTexts.push(new FloatingText({
          text: `+${pointsEarned}`,
          x: res.cx,
          y: res.cy - 22,
          isCombo: false,
          color: pointsEarned > 1 ? '#7df9ff' : '#fff799',
          fontSize: pointsEarned > 1 ? 24 : 21
        }));

        this.updateHUD();
        if (this.swipeHits >= 2) {
          this.pulseScoreHUD();
        }
      }
    }

    spawnSparkBurst(x, y, count, big) {
      for (let i = 0; i < count; i++) {
        this.sparks.push(new SparkParticle(x, y, big));
      }
    }

    /* ================= Loop Principal ================= */

    loop(ts) {
      const dt = Math.min(0.05, Math.max(0, (ts - this.lastFrameTs) / 1000));
      this.lastFrameTs = ts;
      this.globalTime += dt;

      this.update(dt);
      this.render();

      requestAnimationFrame((nextTs) => this.loop(nextTs));
    }

    update(dt) {
      if (this.state === 'cutscene') {
        this.cutsceneTime += dt;
        if (this.cutsceneTime >= 3.05 && !this.cutsceneBuzzStarted) {
          this.cutsceneBuzzStarted = true;
          this.sound.playIntroBuzz(1.7);
        }
        if (this.cutsceneTime >= this.cutsceneDuration) {
          this.finishCutscene();
        }
        return;
      }

      if (this.state === 'closing') {
        this.closingTimer -= dt;
        this.updateParticlesAndMosquitoes(dt);
        if (this.closingTimer <= 0) {
          this.showGameOverScreen();
        }
        return;
      }

      if (this.state !== 'playing') return;

      this.racket.update(dt);

      if (this.roundPhase === 'active') {
        const prevSec = Math.ceil(this.timeLeft);
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        this.elapsedRound += dt;
        const nextSec = Math.ceil(this.timeLeft);
        if (nextSec !== prevSec) {
          this.updateHUD();
        }

        this.waves.update(
          dt,
          this.elapsedRound,
          ROUND_DURATION,
          this.bounds,
          this.room.windowRect,
          this.mosquitoes
        );

        if (this.timeLeft <= 0) {
          this.finishRound();
          return;
        }
      }

      this.updateParticlesAndMosquitoes(dt);
    }

    updateParticlesAndMosquitoes(dt) {
      for (let i = this.mosquitoes.length - 1; i >= 0; i--) {
        const m = this.mosquitoes[i];
        m.update(dt, this.bounds, this.smokes);
        if (m.dead) {
          this.mosquitoes.splice(i, 1);
        }
      }
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        this.sparks[i].update(dt);
        if (this.sparks[i].dead) this.sparks.splice(i, 1);
      }
      for (let i = this.smokes.length - 1; i >= 0; i--) {
        this.smokes[i].update(dt);
        if (this.smokes[i].dead) this.smokes.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        this.floatingTexts[i].update(dt);
        if (this.floatingTexts[i].dead) this.floatingTexts.splice(i, 1);
      }
    }

    render() {
      const ctx = this.ctx;
      const w = this.bounds.w;
      const h = this.bounds.h;
      ctx.clearRect(0, 0, w, h);

      let dusk = 1;
      let lamp = 1;
      const winClosed = this.state === 'closing' || this.state === 'gameover';

      if (this.state === 'menu') {
        dusk = 0.65;
        lamp = 0.7;
      } else if (this.state === 'cutscene') {
        dusk = clamp(this.cutsceneTime / 3.0, 0, 1);
        lamp = this.cutsceneTime > 1.85 ? clamp((this.cutsceneTime - 1.85) / 0.8, 0, 1) : 0.15;
      }

      this.room.render(ctx, this.globalTime, dusk, lamp, winClosed);

      if (this.state === 'cutscene') {
        this.renderCutsceneOverlays(ctx, w, h);
        return;
      }

      // Fumaça atrás, depois insetos, rastro, faíscas, raquete e letreiros
      for (let i = 0; i < this.smokes.length; i++) {
        this.smokes[i].draw(ctx);
      }
      for (let i = 0; i < this.mosquitoes.length; i++) {
        this.mosquitoes[i].draw(ctx, this.assets);
      }
      if (this.racket) {
        this.racket.drawTrail(ctx);
      }
      for (let i = 0; i < this.sparks.length; i++) {
        this.sparks[i].draw(ctx);
      }
      if (this.racket) {
        this.racket.drawRacket(ctx, this.bounds);
      }
      for (let i = 0; i < this.floatingTexts.length; i++) {
        this.floatingTexts[i].draw(ctx, this.bounds);
      }
    }

    renderCutsceneOverlays(ctx, w, h) {
      const t = this.cutsceneTime;
      const wr = this.room.windowRect;
      const centerX = w * 0.5;

      // 18:01... (0.15s -> 1.75s)
      if (t >= 0.15 && t < 1.85) {
        const a = t < 0.45 ? (t - 0.15) / 0.3 : (t > 1.5 ? (1.85 - t) / 0.35 : 1);
        this.drawCutoutAsset(ctx, 'hora1801', centerX, Math.max(58, wr.y - 22), Math.min(w * 0.48, 210), clamp(a, 0, 1), -0.04);
      }

      // 18:18... (1.75s -> 4.7s)
      if (t >= 1.75) {
        const p = clamp((t - 1.75) / 0.32, 0, 1);
        const pop = p < 1 ? 0.75 + p * 0.25 : 1;
        const a = t > 4.4 ? clamp((4.9 - t) / 0.5, 0, 1) : 1;
        this.drawCutoutAsset(
          ctx,
          'hora1818',
          centerX,
          Math.max(58, wr.y - 22),
          Math.min(w * 0.52, 230) * pop,
          a,
          0.03
        );
      }

      // "Esqueci a janela aberta" + "!" (3.1s -> 4.9s)
      if (t >= 3.05) {
        const p = clamp((t - 3.05) / 0.25, 0, 1);
        const shakeX = p < 1 ? Math.sin(t * 55) * 6 * (1 - p) : 0;
        const textW = Math.min(w * 0.66, 330);
        const textY = Math.min(h * 0.72, wr.y + wr.h + 76);

        // Etiqueta de papel atrás do letreiro para leitura perfeita sobre a parede
        const info = this.assets.images.esqueciJanela;
        const textH = textW * (info.meta.crop.h / info.meta.crop.w);
        ctx.save();
        ctx.translate(centerX - 12 + shakeX, textY);
        ctx.rotate(-0.025);
        ctx.fillStyle = 'rgba(247, 240, 223, 0.92)';
        ctx.strokeStyle = '#4f3523';
        ctx.lineWidth = 2.5;
        ctx.fillRect(-textW * 0.54, -textH * 0.58, textW * 1.18, textH * 1.16);
        ctx.strokeRect(-textW * 0.54, -textH * 0.58, textW * 1.18, textH * 1.16);
        ctx.restore();

        this.drawCutoutAsset(ctx, 'esqueciJanela', centerX - 18 + shakeX, textY, textW, 1, -0.02);

        const excW = Math.min(w * 0.085, 42);
        this.drawCutoutAsset(
          ctx,
          'exclamacao',
          centerX + textW * 0.48 + 12 + shakeX,
          textY - 4,
          excW,
          1,
          0.08
        );

        // Primeiro carapanã entrando pela janela no finalzinho da cutscene
        const flyP = clamp((t - 3.2) / 1.6, 0, 1);
        const cInfo = this.assets.images.carapana;
        const cW = Math.max(54, Math.min(92, w * 0.16)) * (0.45 + 0.55 * flyP);
        const cH = cW * (cInfo.meta.crop.h / cInfo.meta.crop.w);
        const cx = wr.x + wr.w * 0.52 + Math.sin(flyP * 7) * 26;
        const cy = wr.y + wr.h * (0.45 + flyP * 0.55);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.drawImage(
          cInfo.img,
          cInfo.meta.crop.x,
          cInfo.meta.crop.y,
          cInfo.meta.crop.w,
          cInfo.meta.crop.h,
          -cW * 0.5,
          -cH * 0.5,
          cW,
          cH
        );
        ctx.restore();
      }
    }

    drawCutoutAsset(ctx, key, cx, cy, targetW, alpha, angle) {
      const info = this.assets.images[key];
      const crop = info.meta.crop;
      const targetH = targetW * (crop.h / crop.w);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(angle || 0);
      ctx.drawImage(
        info.img,
        crop.x,
        crop.y,
        crop.w,
        crop.h,
        -targetW * 0.5,
        -targetH * 0.5,
        targetW,
        targetH
      );
      ctx.restore();
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    const game = new Game();
    game.bootstrap();
  });
})(window);
