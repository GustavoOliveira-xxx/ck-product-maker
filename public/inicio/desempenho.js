// CK Lab · governador de desempenho compartilhado pelas landings.
// Objetivo: 60 quadros por segundo no computador e no celular, sem nunca prender a rolagem.
//
// Uso:
//   import { perfil, criarGovernador, quandoVisivel } from '../comum/desempenho.js';
//   const p = perfil();                       // celular, toque, fraco, dprMax, particulas (fator 0..1)
//   renderer.setPixelRatio(p.dprInicial);
//   const gov = criarGovernador(renderer, { niveis: 3, aoMudarNivel: n => { ...desliga bloom, reduz partículas... } });
//   no laço de desenho: gov.quadro(agoraMs);  (chame uma vez por quadro desenhado)
//   quandoVisivel(canvas, visivel => { ...pausa ou retoma o laço... });

const mm = q => typeof matchMedia === 'function' && matchMedia(q).matches;

export function perfil() {
  const nav = navigator;
  const toque = mm('(pointer: coarse)') || mm('(hover: none)');
  const celular = toque || innerWidth < 760;
  const fraco = !!((nav.deviceMemory && nav.deviceMemory <= 4) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) || (nav.connection && nav.connection.saveData));
  const dpr = devicePixelRatio || 1;
  const dprMax = celular ? Math.min(dpr, fraco ? 1 : 1.5) : Math.min(dpr, fraco ? 1.25 : 2);
  return {
    toque, celular, fraco,
    semMovimento: mm('(prefers-reduced-motion: reduce)'),
    dprMax,
    dprInicial: celular ? Math.min(dprMax, 1.25) : Math.min(dprMax, 1.5),
    dprMin: celular ? 0.65 : 0.75,
    // multiplique as contagens de partículas por este fator
    particulas: celular ? (fraco ? 0.25 : 0.4) : (fraco ? 0.6 : 1),
    // pós-processamento (bloom etc.) só no computador que aguenta
    posProcessamento: !celular && !fraco,
  };
}

// Ajusta a resolução e o nível de efeitos conforme o tempo real de cada quadro.
// Nível 0 = completo. Cada nível acima corta algo (o chamador decide o quê).
export function criarGovernador(renderer, { niveis = 3, alvoMs = 17.5, aoMudarNivel = () => {}, aoMudarDpr = () => {} } = {}) {
  const p = perfil();
  let dpr = renderer.getPixelRatio(), nivel = 0, ultimo = 0, media = 16.7, janela = 0, bons = 0, desde = performance.now();
  const estado = { dpr, nivel, fps: 60 };
  if (typeof window !== 'undefined') window.__ckDesempenho = estado;
  function aplicarDpr(v) {
    v = Math.round(Math.max(p.dprMin, Math.min(p.dprMax, v)) * 100) / 100;
    if (v === dpr) return false;
    dpr = v; renderer.setPixelRatio(v);
    const c = renderer.domElement; renderer.setSize(c.clientWidth, c.clientHeight, false);
    aoMudarDpr(v); estado.dpr = v; return true;
  }
  return {
    get nivel() { return nivel; },
    get dpr() { return dpr; },
    quadro(agora = performance.now()) {
      if (ultimo) {
        const d = Math.min(100, agora - ultimo);
        media += (d - media) * 0.08;
      }
      ultimo = agora;
      estado.fps = Math.round(1000 / media);
      if (agora - desde < 700) return; // espera estabilizar depois de cada ajuste
      janela++;
      if (media > alvoMs * 1.2) { // lento: primeiro resolução, depois efeitos
        bons = 0; desde = agora;
        if (!aplicarDpr(dpr - 0.25) && nivel < niveis) { nivel++; estado.nivel = nivel; aoMudarNivel(nivel); }
      } else if (media < alvoMs * 0.8) {
        if (++bons > 180) { // ~3 s folgados: devolve qualidade aos poucos
          bons = 0; desde = agora;
          if (nivel > 0) { nivel--; estado.nivel = nivel; aoMudarNivel(nivel); }
          else aplicarDpr(dpr + 0.25);
        }
      } else bons = 0;
    },
    // ao parar de desenhar (fora da tela), zere o relógio para não contar a pausa
    pausar() { ultimo = 0; },
  };
}

// Chama fn(true/false) quando o elemento entra ou sai da tela, e quando a aba fica oculta.
export function quandoVisivel(el, fn, margem = '120px') {
  let naTela = true, aba = !document.hidden, atual = null;
  const avisar = () => { const v = naTela && aba; if (v !== atual) { atual = v; fn(v); } };
  new IntersectionObserver(([e]) => { naTela = e.isIntersecting; avisar(); }, { rootMargin: margem }).observe(el);
  document.addEventListener('visibilitychange', () => { aba = !document.hidden; avisar(); });
  avisar();
}
