/**
 * Entidades e efeitos visuais desenhados em código:
 * - Carapanã (recorte fotográfico com estados: voando, levou choque, chamuscado)
 * - Raquete elétrica e rastro da malha
 * - Faíscas elétricas, fumaça de inseto chamuscado e letreiros de combo
 */
(function (global) {
  'use strict';

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  class Mosquito {
    constructor(opts) {
      this.x = opts.x;
      this.y = opts.y;
      this.vx = opts.vx || 0;
      this.vy = opts.vy || 0;
      this.gravity = opts.gravity || 0;
      this.wobbleAmp = opts.wobbleAmp || 0;
      this.wobbleFreq = opts.wobbleFreq || 5;
      this.phase = opts.phase || Math.random() * Math.PI * 2;
      this.isTutorial = !!opts.isTutorial;
      this.anchorX = opts.x;
      this.anchorY = opts.y;

      // Tamanho exagerado e cômico de colagem, adaptado à tela
      this.drawW = opts.drawW || 92;
      this.drawH = opts.drawH || 56;
      this.hitRadius = opts.hitRadius || this.drawW * 0.42;

      // Estados: 'flying' -> 'shocked' -> 'charred'
      this.state = 'flying';
      this.age = 0;
      this.shockTimer = 0;
      this.shockDuration = 0.14;
      this.rotation = 0;
      this.spinSpeed = 0;
      this.facing = this.vx >= 0 ? -1 : 1; // PNG original olha para a esquerda
      this.smokeTimer = 0;
      this.dead = false;
    }

    update(dt, bounds, smokeParticles) {
      this.age += dt;

      if (this.state === 'flying') {
        if (this.isTutorial) {
          // Primeiro carapanã paira em figura de oito ao alcance do jogador
          this.x = this.anchorX + Math.sin(this.age * 1.7) * Math.min(54, bounds.w * 0.14);
          this.y = this.anchorY + Math.sin(this.age * 3.4) * 18;
          const dx = Math.cos(this.age * 1.7);
          this.facing = dx >= 0 ? -1 : 1;
          this.rotation = Math.sin(this.age * 5) * 0.08;
        } else {
          this.vy += this.gravity * dt;
          const wobbleY = Math.sin(this.age * this.wobbleFreq + this.phase) * this.wobbleAmp;
          this.x += this.vx * dt;
          this.y += (this.vy + wobbleY) * dt;
          if (Math.abs(this.vx) > 8) {
            this.facing = this.vx > 0 ? -1 : 1;
          }
          this.rotation = clamp(this.vy * 0.0005, -0.35, 0.35);

          const margin = this.drawW * 1.45;
          if (
            this.x < -margin ||
            this.x > bounds.w + margin ||
            this.y < -margin * 1.4 ||
            this.y > bounds.h + margin * 1.4
          ) {
            this.dead = true;
          }
        }
      } else if (this.state === 'shocked') {
        this.shockTimer += dt;
        if (this.shockTimer >= this.shockDuration) {
          this.state = 'charred';
          this.vx = (Math.random() - 0.5) * 110;
          this.vy = 140;
          this.spinSpeed = (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 6);
        }
      } else if (this.state === 'charred') {
        this.vy += 1280 * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.rotation += this.spinSpeed * dt;

        this.smokeTimer += dt;
        if (this.smokeTimer >= 0.045) {
          this.smokeTimer = 0;
          smokeParticles.push(new SmokePuff(this.x, this.y - 6));
        }

        if (this.y > bounds.h + this.drawH * 1.3) {
          this.dead = true;
        }
      }
    }

    triggerShock() {
      if (this.state !== 'flying') return false;
      this.state = 'shocked';
      this.shockTimer = 0;
      return true;
    }

    draw(ctx, assets) {
      const carapanaMeta = assets.images.carapana.meta;
      const origImg = assets.images.carapana.img;
      const whiteSil = assets.derived.carapanaWhite;
      const electricSil = assets.derived.carapanaElectric;
      const charredSil = assets.derived.carapanaCharred;

      ctx.save();
      ctx.translate(this.x, this.y);

      if (this.state === 'shocked') {
        // Treme forte no ponto de impacto
        ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
      }

      ctx.rotate(this.rotation);

      // Vibração sutil das asas / corpo durante o voo
      const buzzScale = this.state === 'flying'
        ? 1 + Math.sin(this.age * 48) * 0.035
        : 1;
      ctx.scale(this.facing * buzzScale, buzzScale);

      const hw = this.drawW * 0.5;
      const hh = this.drawH * 0.5;

      if (this.state === 'flying') {
        // Sombra suave de papel recortado colado na parede
        ctx.save();
        ctx.shadowColor = 'rgba(20, 12, 8, 0.36)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetX = 3 * this.facing;
        ctx.shadowOffsetY = 5;
        ctx.drawImage(
          origImg,
          carapanaMeta.crop.x,
          carapanaMeta.crop.y,
          carapanaMeta.crop.w,
          carapanaMeta.crop.h,
          -hw,
          -hh,
          this.drawW,
          this.drawH
        );
        ctx.restore();
      } else if (this.state === 'shocked') {
        // Halo elétrico respeitando a silhueta alfa do PNG (sem retângulo branco)
        const flashStep = Math.floor(this.shockTimer * 36) % 2 === 0;
        const sil = flashStep ? whiteSil : electricSil;
        ctx.save();
        ctx.shadowColor = '#7df9ff';
        ctx.shadowBlur = 18;
        ctx.drawImage(sil, -hw, -hh, this.drawW, this.drawH);
        ctx.restore();
      } else {
        // Estado chamuscado caindo girando
        ctx.drawImage(charredSil, -hw, -hh, this.drawW, this.drawH);
      }

      ctx.restore();
    }
  }

  class SparkParticle {
    constructor(x, y, big) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (big ? 210 : 140) + Math.random() * (big ? 260 : 180);
      this.x = x;
      this.y = y;
      this.vx = Math.cos(ang) * spd;
      this.vy = Math.sin(ang) * spd;
      this.life = 0;
      this.maxLife = (big ? 0.32 : 0.24) + Math.random() * 0.12;
      this.len = (big ? 18 : 12) + Math.random() * 14;
      this.color = Math.random() < 0.5 ? '#fff46b' : '#7df9ff';
      this.dead = false;
    }

    update(dt) {
      this.life += dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vx *= 0.92;
      this.vy *= 0.92;
      if (this.life >= this.maxLife) this.dead = true;
    }

    draw(ctx) {
      const alpha = 1 - this.life / this.maxLife;
      const ang = Math.atan2(this.vy, this.vx);
      const midX = this.x - Math.cos(ang) * this.len * 0.5 + (Math.random() - 0.5) * 6;
      const midY = this.y - Math.sin(ang) * this.len * 0.5 + (Math.random() - 0.5) * 6;
      const tailX = this.x - Math.cos(ang) * this.len;
      const tailY = this.y - Math.sin(ang) * this.len;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(midX, midY);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      ctx.restore();
    }
  }

  class SmokePuff {
    constructor(x, y) {
      this.x = x + (Math.random() - 0.5) * 14;
      this.y = y;
      this.vx = (Math.random() - 0.5) * 26;
      this.vy = -45 - Math.random() * 35;
      this.r = 4 + Math.random() * 5;
      this.life = 0;
      this.maxLife = 0.42 + Math.random() * 0.2;
      this.dead = false;
    }

    update(dt) {
      this.life += dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.r += dt * 16;
      if (this.life >= this.maxLife) this.dead = true;
    }

    draw(ctx) {
      const alpha = (1 - this.life / this.maxLife) * 0.55;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#4d413b';
      ctx.strokeStyle = '#2d221d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  class FloatingText {
    constructor(opts) {
      this.text = opts.text;
      this.x = opts.x;
      this.y = opts.y;
      this.isCombo = !!opts.isCombo;
      this.color = opts.color || '#fff275';
      this.stroke = opts.stroke || '#4f3523';
      this.fontSize = opts.fontSize || (this.isCombo ? 30 : 22);
      this.life = 0;
      this.maxLife = this.isCombo ? 0.95 : 0.55;
      this.vy = this.isCombo ? -62 : -48;
      this.tilt = (Math.random() - 0.5) * 0.16;
      this.dead = false;
    }

    update(dt) {
      this.life += dt;
      this.y += this.vy * dt;
      this.vy *= 0.94;
      if (this.life >= this.maxLife) this.dead = true;
    }

    draw(ctx, bounds) {
      const p = this.life / this.maxLife;
      const alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
      const pop = p < 0.16 ? 0.65 + (p / 0.16) * 0.52 : (p < 0.3 ? 1.17 - ((p - 0.16) / 0.14) * 0.17 : 1);

      ctx.save();
      ctx.font = `900 ${this.fontSize}px "Trebuchet MS", "Comic Sans MS", sans-serif`;
      const textW = ctx.measureText(this.text).width;
      const padX = textW * 0.5 + 16;
      const padY = this.fontSize + 10;
      const safeX = clamp(this.x, padX, bounds.w - padX);
      const safeY = clamp(this.y, padY + 48, bounds.h - 28);

      ctx.translate(safeX, safeY);
      ctx.rotate(this.tilt);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (this.isCombo) {
        // Fundo tipo etiqueta rabiscada para o letreiro de combo
        const bw = textW + 24;
        const bh = this.fontSize + 14;
        ctx.fillStyle = '#fff5be';
        ctx.strokeStyle = '#4f3523';
        ctx.lineWidth = 3;
        ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
        ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);
      }

      ctx.lineWidth = this.isCombo ? 4.5 : 4;
      ctx.strokeStyle = this.stroke;
      ctx.strokeText(this.text, 0, 0);
      ctx.fillStyle = this.color;
      ctx.fillText(this.text, 0, 0);
      ctx.restore();
    }
  }

  class RacketVisual {
    constructor(assets) {
      this.assets = assets;
      this.trail = [];
      this.maxTrailAge = 0.19;
      this.x = 0;
      this.y = 0;
      this.visible = false;
      this.active = false;
      this.angle = -0.35;
      this.targetAngle = -0.35;
    }

    setPose(x, y, vx, vy, isActive, isVisible) {
      this.x = x;
      this.y = y;
      this.active = isActive;
      this.visible = isVisible;

      const speed = Math.hypot(vx, vy);
      if (speed > 20) {
        this.targetAngle = clamp(vx * 0.00045, -0.75, 0.75) - 0.18;
      } else {
        this.targetAngle = -0.22;
      }
      this.angle += (this.targetAngle - this.angle) * 0.35;
    }

    pushTrail(x, y) {
      this.trail.push({ x, y, age: 0 });
      if (this.trail.length > 28) {
        this.trail.shift();
      }
    }

    clearTrail() {
      this.trail.length = 0;
    }

    update(dt) {
      for (let i = this.trail.length - 1; i >= 0; i--) {
        this.trail[i].age += dt;
        if (this.trail[i].age >= this.maxTrailAge) {
          this.trail.splice(i, 1);
        }
      }
    }

    drawTrail(ctx) {
      if (this.trail.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < this.trail.length; i++) {
        const p0 = this.trail[i - 1];
        const p1 = this.trail[i];
        const life = 1 - p1.age / this.maxTrailAge;
        if (life <= 0) continue;

        // Faixa externa azul elétrica
        ctx.strokeStyle = `rgba(125, 249, 255, ${life * 0.55})`;
        ctx.lineWidth = Math.max(4, 34 * life);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        // Núcleo amarelo vibrante para ler bem o golpe
        ctx.strokeStyle = `rgba(255, 244, 118, ${life * 0.85})`;
        ctx.lineWidth = Math.max(2, 11 * life);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawRacket(ctx, bounds) {
      if (!this.visible) return;
      const rInfo = this.assets.images.raquete;
      const crop = rInfo.meta.crop;

      // Escala proporcional à tela para a malha ficar fácil de localizar na passada
      const baseH = clamp(Math.min(bounds.w, bounds.h) * 0.42, 165, 245);
      const drawH = baseH;
      const drawW = drawH * (crop.w / crop.h);

      // Pivô na malha da raquete (onde o ponteiro/dedo está)
      const meshPivotX = rInfo.meta.meshCenterNorm.x * drawW;
      const meshPivotY = rInfo.meta.meshCenterNorm.y * drawH;
      const meshRx = rInfo.meta.meshRadiusNorm.x * drawW;
      const meshRy = rInfo.meta.meshRadiusNorm.y * drawH;

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);

      // Realce elétrico discreto em volta da malha durante a raquetada
      if (this.active) {
        ctx.save();
        ctx.strokeStyle = 'rgba(125, 249, 255, 0.85)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.ellipse(0, 0, meshRx, meshRy, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.shadowColor = 'rgba(18, 10, 8, 0.36)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 6;

      ctx.drawImage(
        rInfo.img,
        crop.x,
        crop.y,
        crop.w,
        crop.h,
        -meshPivotX,
        -meshPivotY,
        drawW,
        drawH
      );
      ctx.restore();
    }
  }

  global.CarapanaEntities = {
    Mosquito: Mosquito,
    SparkParticle: SparkParticle,
    SmokePuff: SmokePuff,
    FloatingText: FloatingText,
    RacketVisual: RacketVisual
  };
})(window);
