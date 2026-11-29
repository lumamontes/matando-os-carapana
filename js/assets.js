/**
 * Registro centralizado de todos os assets do jogo "Matando os Carapanã".
 * Mantém num único lugar os arquivos originais fornecidos e os recursos
 * gerados/sintetizados em código para fácil substituição futura.
 */
(function (global) {
  'use strict';

  const ASSET_MANIFEST = {
    images: {
      titulo: {
        src: 'assets/titulo.png',
        originalUpload: 'media_1795892244129_20d40eda.png',
        sourceType: 'original',
        crop: { x: 65, y: 285, w: 613, h: 415 },
        role: 'Letreiro principal desenhado à mão (MATANDO OS CARAPANÃ)'
      },
      janela: {
        src: 'assets/janela.png',
        originalUpload: 'media_1795892244128_3211a4cd.png',
        sourceType: 'original',
        crop: { x: 85, y: 289, w: 574, h: 391 },
        role: 'Janela aberta desenhada à mão no centro/fundo do quarto'
      },
      esqueciJanela: {
        src: 'assets/esqueci-janela.png',
        originalUpload: 'media_1795892244127_73f4066e.png',
        sourceType: 'original',
        crop: { x: 70, y: 374, w: 603, h: 245 },
        role: 'Letreiro da abertura (ESQUECI A JANELA ABERTA)'
      },
      hora1801: {
        src: 'assets/hora-1801.png',
        originalUpload: 'media_1795892244121_80563d60.png',
        sourceType: 'original',
        crop: { x: 158, y: 420, w: 445, h: 129 },
        role: 'Horário inicial da abertura (18:01...)'
      },
      hora1818: {
        src: 'assets/hora-1818.png',
        originalUpload: 'media_1795892244121_06c38f3e.png',
        sourceType: 'original',
        crop: { x: 154, y: 435, w: 419, h: 149 },
        role: 'Horário de transição do anoitecer em Macapá (18:18...)'
      },
      exclamacao: {
        src: 'assets/exclamacao.png',
        originalUpload: 'media_1795892244122_67f87f15.png',
        sourceType: 'original',
        crop: { x: 317, y: 321, w: 120, h: 381 },
        role: 'Ponto de exclamação desenhado à mão para acompanhar a fala da abertura'
      },
      carapana: {
        src: 'assets/carapana.png',
        originalUpload: 'media_1795892248960_1ff03769.png',
        sourceType: 'original',
        crop: { x: 52, y: 9, w: 929, h: 569 },
        role: 'Recorte fotográfico do carapanã'
      },
      raquete: {
        src: 'assets/raquete.png',
        originalUpload: 'media_1795892248968_97ef41db.png',
        sourceType: 'original',
        crop: { x: 16, y: 3, w: 427, h: 1011 },
        // Centro aproximado da malha elíptica dentro do recorte acima:
        meshCenterNorm: { x: 0.49, y: 0.27 },
        meshRadiusNorm: { x: 0.41, y: 0.23 },
        role: 'Recorte fotográfico da raquete elétrica vermelha e preta'
      }
    },
    audio: {
      tec: {
        src: 'assets/tec.wav',
        originalUpload: 'uploaded_media_0_1795892776190.wav',
        sourceType: 'original',
        role: 'Estalo elétrico da raquete ao acertar o carapanã'
      },
      zumbido: {
        src: 'assets/zumbido.mp3',
        originalUpload: 'uploaded_media_1_1795892776190.mp3',
        sourceType: 'original',
        role: 'Zumbido curto do primeiro carapanã na abertura'
      },
      musica: {
        src: null,
        sourceType: 'sintetizado',
        role: 'Trilha rítmica procedural (Web Audio) tocada durante a rodada'
      },
      janelaBatendo: {
        src: null,
        sourceType: 'sintetizado',
        role: 'Som procedural de janela de madeira batendo ao zerar o tempo'
      }
    },
    proceduralVisuals: {
      quartoMacapa: {
        sourceType: 'codigo',
        role: 'Paredes, rodapé, cortinas, lâmpada, pôster e céu de Macapá desenhados no estilo dos originais'
      },
      silhuetaChoque: {
        sourceType: 'derivado',
        from: 'carapana',
        role: 'Silhueta branca e versão chamuscada geradas respeitando o canal alfa do PNG'
      },
      rastroEFaiscas: {
        sourceType: 'codigo',
        role: 'Rastro da malha da raquete, faíscas elétricas, fumaça e letreiros de combo'
      }
    }
  };

  function createTintedSilhouette(img, crop, fillColor) {
    const canvas = document.createElement('canvas');
    canvas.width = crop.w;
    canvas.height = crop.h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = fillColor;
    ctx.fillRect(0, 0, crop.w, crop.h);
    ctx.globalCompositeOperation = 'source-over';
    return canvas;
  }

  function createCharredVariant(img, crop) {
    const canvas = document.createElement('canvas');
    canvas.width = crop.w;
    canvas.height = crop.h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(28, 16, 10, 0.82)';
    ctx.fillRect(0, 0, crop.w, crop.h);
    ctx.globalCompositeOperation = 'source-over';
    return canvas;
  }

  function loadAssets() {
    const loaded = {
      images: {},
      derived: {},
      manifest: ASSET_MANIFEST
    };

    const entries = Object.entries(ASSET_MANIFEST.images);
    const promises = entries.map(([key, meta]) => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          loaded.images[key] = { img, meta };
          if (key === 'carapana') {
            loaded.derived.carapanaWhite = createTintedSilhouette(img, meta.crop, '#ffffff');
            loaded.derived.carapanaElectric = createTintedSilhouette(img, meta.crop, '#fff69b');
            loaded.derived.carapanaCharred = createCharredVariant(img, meta.crop);
          }
          resolve();
        };
        img.onerror = () => reject(new Error('Falha ao carregar imagem: ' + meta.src));
        img.src = meta.src;
      });
    });

    return Promise.all(promises).then(() => loaded);
  }

  global.CarapanaAssets = {
    MANIFEST: ASSET_MANIFEST,
    loadAssets: loadAssets
  };
})(window);
