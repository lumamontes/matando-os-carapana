/**
 * Cenário de colagem artesanal: quarto desenhado à mão em Macapá ao anoitecer.
 * Mantém o detalhe nas bordas e perto da janela, preservando contraste no miolo
 * da tela para enxergar bem os carapanãs, o rastro da raquete e os cruzamentos.
 */
(function (global) {
  'use strict';

  function lerp(a, b, t) {
    return a + (b - a) * Math.max(0, Math.min(1, t));
  }

  function lerpColor(c1, c2, t) {
    const r = Math.round(lerp(c1[0], c2[0], t));
    const g = Math.round(lerp(c1[1], c2[1], t));
    const b = Math.round(lerp(c1[2], c2[2], t));
    return `rgb(${r},${g},${b})`;
  }

  // Traço trêmulo duplo estilo canetinha marrom (combinando com janela.png)
  function sketchLine(ctx, x1, y1, x2, y2, seed, color, width) {
    const steps = Math.max(3, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 26));
    ctx.save();
    ctx.strokeStyle = color || '#5b3f2b';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineWidth = pass === 0 ? (width || 3.2) : (width || 3.2) * 0.55;
      ctx.globalAlpha = pass === 0 ? 0.92 : 0.45;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const jitterAmt = i === 0 || i === steps ? 1.0 : 2.6;
        const ang = (seed + i * 7.31 + pass * 19.7);
        const ox = Math.sin(ang * 2.1) * jitterAmt;
        const oy = Math.cos(ang * 1.7) * jitterAmt;
        const px = lerp(x1, x2, u) + ox;
        const py = lerp(y1, y2, u) + oy;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function sketchRect(ctx, x, y, w, h, seed, color, width) {
    sketchLine(ctx, x, y, x + w, y, seed + 1, color, width);
    sketchLine(ctx, x + w, y, x + w, y + h, seed + 2, color, width);
    sketchLine(ctx, x + w, y + h, x, y + h, seed + 3, color, width);
    sketchLine(ctx, x, y + h, x, y, seed + 4, color, width);
  }

  class CollageRoom {
    constructor(assets) {
      this.assets = assets;
      this.width = 0;
      this.height = 0;
      this.windowRect = { x: 0, y: 0, w: 0, h: 0 };
      this.windowInnerRect = { x: 0, y: 0, w: 0, h: 0 };
      this.paperPatternCanvas = this.buildPaperGrain();
      this.paperPattern = null;
    }

    buildPaperGrain() {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 160;
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(0,0,0,0)';
      g.fillRect(0, 0, 160, 160);
      for (let i = 0; i < 420; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
        const px = Math.abs(x) * 160;
        const py = Math.abs(y) * 160;
        g.fillStyle = i % 2 === 0 ? 'rgba(90, 62, 38, 0.035)' : 'rgba(255, 252, 240, 0.05)';
        g.fillRect(px, py, 2, 2);
      }
      return c;
    }

    resize(w, h) {
      this.width = w;
      this.height = h;
      const jMeta = this.assets.images.janela.meta;
      const aspect = jMeta.crop.w / jMeta.crop.h;

      const isCompact = w < 640;
      const maxWinW = isCompact ? Math.min(w * 0.56, 260) : Math.min(w * 0.34, 340);
      const winW = Math.max(170, maxWinW);
      const winH = winW / aspect;
      const winX = (w - winW) * 0.5;
      const winY = Math.max(isCompact ? 76 : 64, h * (isCompact ? 0.14 : 0.11));

      this.windowRect = { x: winX, y: winY, w: winW, h: winH };
      this.windowInnerRect = {
        x: winX + winW * 0.155,
        y: winY + winH * 0.075,
        w: winW * 0.685,
        h: winH * 0.79
      };
    }

    /**
     * duskProgress: 0 (18:01 fim de tarde quente) -> 1 (18:18 anoitecer em Macapá)
     * lampPower: 0..1 intensidade da luz quente no centro do quarto
     * windowClosed: boolean para fechar as folhas da janela no fim da rodada
     */
    render(ctx, timeSec, duskProgress, lampPower, windowClosed) {
      const w = this.width;
      const h = this.height;
      if (!w || !h) return;

      // 1. Parede base do quarto (fica mais escura nas bordas, mas mantendo miolo legível)
      const wallLight = lerpColor([245, 232, 206], [192, 166, 134], duskProgress * 0.85);
      const wallEdge = lerpColor([225, 205, 174], [52, 40, 74], duskProgress);

      const bgGrad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.54,
        Math.min(w, h) * 0.12,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.78
      );
      bgGrad.addColorStop(0, wallLight);
      bgGrad.addColorStop(0.65, lerpColor([236, 219, 190], [136, 110, 108], duskProgress));
      bgGrad.addColorStop(1, wallEdge);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Luz quente da lâmpada do quarto no miolo (preserva contraste para os carapanãs)
      if (lampPower > 0.01) {
        const lampGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.55,
          10,
          w * 0.5,
          h * 0.55,
          Math.max(w, h) * 0.52
        );
        lampGrad.addColorStop(0, `rgba(255, 241, 196, ${0.42 * lampPower})`);
        lampGrad.addColorStop(0.55, `rgba(255, 224, 158, ${0.18 * lampPower})`);
        lampGrad.addColorStop(1, 'rgba(255, 220, 140, 0)');
        ctx.fillStyle = lampGrad;
        ctx.fillRect(0, 0, w, h);
      }

      // Textura de papel artesanal
      if (!this.paperPattern) {
        this.paperPattern = ctx.createPattern(this.paperPatternCanvas, 'repeat');
      }
      if (this.paperPattern) {
        ctx.fillStyle = this.paperPattern;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Detalhes desenhados à mão nas bordas do quarto
      this.drawRoomEdges(ctx, w, h, duskProgress, lampPower);

      // 3. Céu de Macapá dentro da janela + PNG da janela por cima
      this.drawWindowAndSky(ctx, timeSec, duskProgress, windowClosed);
    }

    drawRoomEdges(ctx, w, h, duskProgress, lampPower) {
      const ink = duskProgress > 0.5 ? '#483024' : '#5e422e';
      const floorY = h - Math.max(36, h * 0.075);

      // Rodapé e chão desenhados embaixo
      ctx.save();
      ctx.fillStyle = lerpColor([207, 179, 142], [74, 53, 52], duskProgress * 0.8);
      ctx.fillRect(0, floorY, w, h - floorY);
      sketchLine(ctx, 0, floorY, w, floorY, 11, ink, 3.2);
      sketchLine(ctx, 0, floorY + 12, w, floorY + 12, 12, ink, 1.8);

      // Cantos verticais das paredes (bem nas bordas laterais)
      const sideInset = Math.max(12, w * 0.032);
      sketchLine(ctx, sideInset, 0, sideInset + 4, floorY, 21, ink, 2.2);
      sketchLine(ctx, w - sideInset, 0, w - sideInset - 4, floorY, 22, ink, 2.2);

      // Tiras de perspectiva do canto pro chão
      sketchLine(ctx, sideInset + 4, floorY, 0, h, 23, ink, 2.0);
      sketchLine(ctx, w - sideInset - 4, floorY, w, h, 24, ink, 2.0);

      // Tomada / interruptor na borda direita
      const swX = w - sideInset - (w < 600 ? 34 : 52);
      const swY = h * 0.58;
      ctx.save();
      ctx.fillStyle = 'rgba(246, 238, 219, 0.82)';
      ctx.fillRect(swX, swY, 20, 30);
      sketchRect(ctx, swX, swY, 20, 30, 41, ink, 1.8);
      sketchRect(ctx, swX + 7, swY + 9, 6, 12, 42, ink, 1.5);
      ctx.restore();

      // Fio e cúpula da lâmpada lá no alto (longe dos botões do HUD)
      const lampX = w < 600 ? w * 0.54 : w * 0.72;
      const lampY = Math.max(42, h * 0.068);
      sketchLine(ctx, lampX, 0, lampX, lampY, 51, ink, 2.4);
      ctx.save();
      ctx.translate(lampX, lampY);
      ctx.beginPath();
      ctx.moveTo(-16, 14);
      ctx.lineTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.lineTo(16, 14);
      ctx.closePath();
      ctx.fillStyle = lampPower > 0.2 ? '#f4d36e' : '#c6ae87';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // Bulbo brilhando
      ctx.beginPath();
      ctx.arc(0, 17, 5, 0, Math.PI * 2);
      ctx.fillStyle = lampPower > 0.2 ? '#fff9cc' : '#b7a98d';
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    drawWindowAndSky(ctx, timeSec, duskProgress, windowClosed) {
      const wr = this.windowRect;
      const ir = this.windowInnerRect;
      const jImg = this.assets.images.janela;

      // Fundo do céu de Macapá visível através da janela aberta
      ctx.save();
      ctx.beginPath();
      ctx.rect(ir.x, ir.y, ir.w, ir.h);
      ctx.clip();

      const skyTop = lerpColor([252, 172, 92], [28, 23, 62], duskProgress);
      const skyBot = lerpColor([255, 224, 148], [86, 56, 114], duskProgress);
      const skyGrad = ctx.createLinearGradient(0, ir.y, 0, ir.y + ir.h);
      skyGrad.addColorStop(0, skyTop);
      skyGrad.addColorStop(0.72, skyBot);
      skyGrad.addColorStop(1, lerpColor([228, 128, 88], [52, 34, 72], duskProgress));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(ir.x, ir.y, ir.w, ir.h);

      // Sol se pondo -> sumindo no horizonte do Rio Amazonas
      const sunY = lerp(ir.y + ir.h * 0.58, ir.y + ir.h * 0.96, duskProgress);
      ctx.beginPath();
      ctx.arc(ir.x + ir.w * 0.48, sunY, ir.w * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 214, 110, ${1 - duskProgress * 0.85})`;
      ctx.fill();

      // Estrelinhas aparecendo após 18:10
      if (duskProgress > 0.35) {
        const starAlpha = Math.min(0.9, (duskProgress - 0.35) * 1.4);
        ctx.fillStyle = `rgba(255, 250, 215, ${starAlpha})`;
        const stars = [
          [0.18, 0.22], [0.35, 0.15], [0.64, 0.24], [0.82, 0.18], [0.51, 0.36], [0.76, 0.42]
        ];
        for (let i = 0; i < stars.length; i++) {
          const sx = ir.x + ir.w * stars[i][0];
          const sy = ir.y + ir.h * stars[i][1];
          const twinkle = 1.3 + Math.sin(timeSec * 3.1 + i * 2) * 0.6;
          ctx.beginPath();
          ctx.arc(sx, sy, twinkle, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Silhueta de açaizeiros / palmeiras e horizonte de Macapá
      const silColor = lerpColor([102, 62, 54], [18, 13, 36], duskProgress);
      ctx.fillStyle = silColor;
      ctx.fillRect(ir.x, ir.y + ir.h * 0.84, ir.w, ir.h * 0.16);

      // Palmeira estilizada à esquerda da janela
      const px = ir.x + ir.w * 0.2;
      const py = ir.y + ir.h * 0.85;
      ctx.strokeStyle = silColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + 6, py - ir.h * 0.2, px + 11, py - ir.h * 0.36);
      ctx.stroke();
      const topX = px + 11;
      const topY = py - ir.h * 0.36;
      for (let a = -2; a <= 2; a++) {
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(topX + a * 12, topY - 12, topX + a * 19, topY + 6 + Math.abs(a) * 3);
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Janela fechada no fim da rodada
      if (windowClosed) {
        ctx.fillStyle = 'rgba(116, 79, 52, 0.9)';
        ctx.fillRect(ir.x, ir.y, ir.w, ir.h);
        sketchLine(ctx, ir.x + ir.w * 0.5, ir.y, ir.x + ir.w * 0.5, ir.y + ir.h, 81, '#3c2618', 3.5);
        sketchLine(ctx, ir.x + 8, ir.y + ir.h * 0.5, ir.x + ir.w - 8, ir.y + ir.h * 0.5, 82, '#3c2618', 2.4);
      }
      ctx.restore();

      // Desenho da janela original do usuário por cima do céu
      ctx.save();
      ctx.drawImage(
        jImg.img,
        jImg.meta.crop.x,
        jImg.meta.crop.y,
        jImg.meta.crop.w,
        jImg.meta.crop.h,
        wr.x,
        wr.y,
        wr.w,
        wr.h
      );

      // Varão e cortininhas desenhadas às pressas nas laterais da janela
      const rodY = wr.y - 6;
      sketchLine(ctx, wr.x - 18, rodY, wr.x + wr.w + 18, rodY, 61, '#5e422e', 3.0);
      // Cortina esquerda
      ctx.fillStyle = 'rgba(212, 120, 42, 0.25)';
      ctx.beginPath();
      ctx.moveTo(wr.x - 12, rodY);
      ctx.lineTo(wr.x + wr.w * 0.1, rodY);
      ctx.quadraticCurveTo(wr.x + wr.w * 0.03, wr.y + wr.h * 0.55, wr.x - 2, wr.y + wr.h + 14);
      ctx.lineTo(wr.x - 18, wr.y + wr.h + 10);
      ctx.closePath();
      ctx.fill();
      sketchLine(ctx, wr.x - 12, rodY, wr.x - 18, wr.y + wr.h + 10, 62, '#5e422e', 2.0);
      sketchLine(ctx, wr.x + wr.w * 0.1, rodY, wr.x - 2, wr.y + wr.h + 14, 63, '#5e422e', 2.0);

      // Cortina direita
      ctx.beginPath();
      ctx.moveTo(wr.x + wr.w - wr.w * 0.1, rodY);
      ctx.lineTo(wr.x + wr.w + 12, rodY);
      ctx.lineTo(wr.x + wr.w + 18, wr.y + wr.h + 10);
      ctx.quadraticCurveTo(wr.x + wr.w - wr.w * 0.03, wr.y + wr.h * 0.55, wr.x + wr.w + 2, wr.y + wr.h + 14);
      ctx.closePath();
      ctx.fill();
      sketchLine(ctx, wr.x + wr.w + 12, rodY, wr.x + wr.w + 18, wr.y + wr.h + 10, 64, '#5e422e', 2.0);
      sketchLine(ctx, wr.x + wr.w - wr.w * 0.1, rodY, wr.x + wr.w + 2, wr.y + wr.h + 14, 65, '#5e422e', 2.0);
      ctx.restore();
    }
  }

  global.CollageRoom = CollageRoom;
})(window);
