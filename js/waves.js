/**
 * Diretor de levas (estilo Fruit Ninja adaptado para celular e desktop).
 * Progressão intensa de 30s:
 * - Começa rápido com alvos isolados e pares
 * - Sobe rápido para pares/trios cruzados em X e arremessos parabólicos
 * - Inclui revoada curta perto do fim para virar o placar
 */
(function (global) {
  'use strict';

  const { Mosquito } = global.CarapanaEntities;

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  class WaveDirector {
    constructor() {
      this.cooldown = 0.35;
      this.revoadaTriggered = false;
      this.patternIndex = 0;
    }

    reset() {
      this.cooldown = 0.3;
      this.revoadaTriggered = false;
      this.patternIndex = 0;
    }

    getMosquitoSize(bounds) {
      const base = Math.min(bounds.w, bounds.h);
      // Tamanho de colagem bem legível, ligeiramente mais ágil
      const drawW = Math.max(70, Math.min(114, base * 0.19));
      const drawH = drawW * (569 / 929);
      return {
        drawW: drawW,
        drawH: drawH,
        hitRadius: drawW * 0.41
      };
    }

    spawnTutorialMosquito(bounds, windowRect) {
      const sz = this.getMosquitoSize(bounds);
      const startX = bounds.w * 0.5;
      const startY = Math.min(bounds.h * 0.56, windowRect.y + windowRect.h + sz.drawH * 1.1);
      return new Mosquito({
        x: startX,
        y: startY,
        drawW: sz.drawW * 1.06,
        drawH: sz.drawH * 1.06,
        hitRadius: sz.hitRadius * 1.08,
        isTutorial: true
      });
    }

    update(dt, elapsedSec, totalSec, bounds, windowRect, mosquitoes) {
      this.cooldown -= dt;
      if (this.cooldown > 0) return;

      const isCompact = bounds.w < 540;
      const maxActive = isCompact ? 7 : 10;
      const activeCount = mosquitoes.filter((m) => m.state === 'flying').length;
      if (activeCount >= maxActive) {
        this.cooldown = 0.25;
        return;
      }

      // Revoada intensa aos 22s (reta final dos 30s)
      if (!this.revoadaTriggered && elapsedSec >= 22) {
        this.revoadaTriggered = true;
        this.spawnRevoada(bounds, windowRect, mosquitoes, isCompact);
        this.cooldown = 1.65;
        return;
      }

      if (elapsedSec < 5.5) {
        // Fase 1 (0–5.5s): aquecimento rápido com isolados e pares
        if (Math.random() < 0.55) {
          this.spawnWindowDrop(bounds, windowRect, mosquitoes, 1);
        } else {
          this.spawnSideSweep(bounds, mosquitoes, 2);
        }
        this.cooldown = rand(0.62, 0.92);
      } else if (elapsedSec < 14.5) {
        // Fase 2 (5.5–14.5s): cruzamentos e trios
        const roll = this.patternIndex++ % 3;
        if (roll === 0) {
          this.spawnCrossingPair(bounds, mosquitoes);
        } else if (roll === 1) {
          this.spawnWindowDrop(bounds, windowRect, mosquitoes, 2);
        } else {
          this.spawnArcToss(bounds, mosquitoes, isCompact ? 2 : 3);
        }
        this.cooldown = rand(0.68, 1.0);
      } else if (elapsedSec < 22) {
        // Fase 3 (14.5–22s): ritmo alto com trios, cruzamentos e ondas rápidas
        const roll = this.patternIndex++ % 4;
        if (roll === 0) {
          this.spawnCrossingTrio(bounds, mosquitoes);
        } else if (roll === 1) {
          this.spawnCrossingPair(bounds, mosquitoes);
          this.spawnWindowDrop(bounds, windowRect, mosquitoes, 1);
        } else if (roll === 2) {
          this.spawnArcToss(bounds, mosquitoes, isCompact ? 3 : 4);
        } else {
          this.spawnSideSweep(bounds, mosquitoes, 3);
        }
        this.cooldown = rand(0.65, 0.95);
      } else {
        // Fase final pós-revoada (24–30s): últimos alvos velozes
        if (Math.random() < 0.55) {
          this.spawnCrossingPair(bounds, mosquitoes);
        } else {
          this.spawnArcToss(bounds, mosquitoes, isCompact ? 2 : 3);
        }
        this.cooldown = rand(0.55, 0.85);
      }
    }

    spawnWindowDrop(bounds, windowRect, mosquitoes, count) {
      const sz = this.getMosquitoSize(bounds);
      const speedScale = clampSpeed(bounds.w);
      for (let i = 0; i < count; i++) {
        const fromWindowX = windowRect.x + windowRect.w * rand(0.18, 0.82);
        const fromWindowY = windowRect.y + windowRect.h * rand(0.22, 0.65);
        const dir = i % 2 === 0 ? -1 : 1;
        mosquitoes.push(new Mosquito({
          x: fromWindowX,
          y: fromWindowY,
          vx: dir * rand(125, 235) * speedScale,
          vy: rand(105, 195),
          gravity: 70,
          wobbleAmp: rand(45, 85),
          wobbleFreq: rand(5.5, 8.5),
          drawW: sz.drawW,
          drawH: sz.drawH,
          hitRadius: sz.hitRadius
        }));
      }
    }

    spawnSideSweep(bounds, mosquitoes, count) {
      const sz = this.getMosquitoSize(bounds);
      const speedScale = clampSpeed(bounds.w);
      const fromLeft = Math.random() < 0.5;
      for (let i = 0; i < count; i++) {
        const y = rand(bounds.h * 0.24, bounds.h * 0.72);
        const vx = (fromLeft ? 1 : -1) * rand(235, 355) * speedScale;
        mosquitoes.push(new Mosquito({
          x: fromLeft ? -sz.drawW * 0.6 - i * 52 : bounds.w + sz.drawW * 0.6 + i * 52,
          y: y + (i - 0.5) * 42,
          vx: vx,
          vy: rand(-65, 55),
          wobbleAmp: rand(48, 92),
          wobbleFreq: rand(6, 9),
          drawW: sz.drawW,
          drawH: sz.drawH,
          hitRadius: sz.hitRadius
        }));
      }
    }

    // Dois carapanãs saindo de lados opostos para se cruzarem no centro (combo fácil de ler!)
    spawnCrossingPair(bounds, mosquitoes) {
      const sz = this.getMosquitoSize(bounds);
      const speedScale = clampSpeed(bounds.w);
      const midY = rand(bounds.h * 0.34, bounds.h * 0.68);
      const travelTime = rand(1.0, 1.35);
      const span = bounds.w + sz.drawW;
      const vxMag = (span * 0.5) / travelTime;

      const leftY = midY + rand(-75, 75);
      const rightY = midY + rand(-75, 75);
      mosquitoes.push(new Mosquito({
        x: -sz.drawW * 0.5,
        y: leftY,
        vx: vxMag * 1.24 * speedScale,
        vy: (midY - leftY) / travelTime,
        wobbleAmp: 24,
        wobbleFreq: 7,
        drawW: sz.drawW,
        drawH: sz.drawH,
        hitRadius: sz.hitRadius
      }));

      mosquitoes.push(new Mosquito({
        x: bounds.w + sz.drawW * 0.5,
        y: rightY,
        vx: -vxMag * 1.24 * speedScale,
        vy: (midY - rightY) / travelTime,
        wobbleAmp: 24,
        wobbleFreq: 7,
        drawW: sz.drawW,
        drawH: sz.drawH,
        hitRadius: sz.hitRadius
      }));
    }

    // Trio alinhado ou convergindo para TRIPLA! +5
    spawnCrossingTrio(bounds, mosquitoes) {
      const sz = this.getMosquitoSize(bounds);
      const speedScale = clampSpeed(bounds.w);
      const fromLeft = Math.random() < 0.5;
      const baseY = rand(bounds.h * 0.3, bounds.h * 0.68);
      const dir = fromLeft ? 1 : -1;

      for (let i = 0; i < 3; i++) {
        mosquitoes.push(new Mosquito({
          x: (fromLeft ? -sz.drawW * 0.5 : bounds.w + sz.drawW * 0.5) - dir * i * 44,
          y: baseY + (i - 1) * 50,
          vx: dir * rand(265, 330) * speedScale,
          vy: (i - 1) * -36,
          wobbleAmp: 22,
          wobbleFreq: 6.5,
          drawW: sz.drawW,
          drawH: sz.drawH,
          hitRadius: sz.hitRadius
        }));
      }
    }

    // Arremesso parabólico de baixo para cima estilo Fruit Ninja
    spawnArcToss(bounds, mosquitoes, count) {
      const sz = this.getMosquitoSize(bounds);
      const speedScale = clampSpeed(bounds.w);
      const gravity = Math.max(520, bounds.h * 0.82);
      const peakH = bounds.h * rand(0.44, 0.64);
      const baseVy = -Math.sqrt(2 * gravity * peakH);

      for (let i = 0; i < count; i++) {
        const startX = bounds.w * rand(0.2, 0.8);
        const toCenter = (bounds.w * 0.5 - startX) * rand(0.35, 0.78);
        mosquitoes.push(new Mosquito({
          x: startX,
          y: bounds.h + sz.drawH * 0.55 + i * 24,
          vx: (toCenter + rand(-48, 48)) * speedScale,
          vy: baseVy * rand(0.95, 1.08),
          gravity: gravity,
          wobbleAmp: 20,
          wobbleFreq: 7.5,
          drawW: sz.drawW,
          drawH: sz.drawH,
          hitRadius: sz.hitRadius
        }));
      }
    }

    spawnRevoada(bounds, windowRect, mosquitoes, isCompact) {
      const sz = this.getMosquitoSize(bounds);
      const speedScale = clampSpeed(bounds.w);
      const total = isCompact ? 6 : 8;
      for (let i = 0; i < total; i++) {
        const angle = rand(-0.6, 0.6);
        const dir = i % 2 === 0 ? -1 : 1;
        mosquitoes.push(new Mosquito({
          x: windowRect.x + windowRect.w * rand(0.16, 0.84),
          y: windowRect.y + windowRect.h * rand(0.2, 0.7),
          vx: dir * rand(165, 315) * speedScale * Math.cos(angle),
          vy: rand(90, 225),
          gravity: 55,
          wobbleAmp: rand(42, 82),
          wobbleFreq: rand(6, 9.5),
          drawW: sz.drawW,
          drawH: sz.drawH,
          hitRadius: sz.hitRadius
        }));
      }
    }
  }

  function clampSpeed(width) {
    return Math.max(0.78, Math.min(1.22, width / 580));
  }

  global.WaveDirector = WaveDirector;
})(window);
