/* CK Product Maker · interface, rolagem e momentos (GSAP, rolagem nativa). A cena 3D fica em cena.js. */
(() => {
  'use strict';
  const PM = (window.PM = window.PM || { desdobrar: 0, fase: 0, explodir: 0, carimbo: 0, mouse: { x: 0, y: 0 }, pronto: false });
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fino = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const toque = !fino;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const body = document.body;

  gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin, ScrambleTextPlugin, CustomEase);
  ScrollTrigger.config({ ignoreMobileResize: true });
  CustomEase.create('prancha', 'M0,0 C0.16,0.84 0.26,1 1,1');
  CustomEase.create('carimbar', 'M0,0 C0.4,0 0.55,1.45 0.72,1.08 0.84,0.92 0.9,1 1,1');

  /* ---------- Rolagem: sempre nativa (o navegador rola; o 3D nunca segura a rolagem) ---------- */
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const alvo = a.getAttribute('href');
    if (alvo.length < 2) return;
    const el = document.querySelector(alvo);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: reduz ? 'auto' : 'smooth' });
    if (alvo === '#conteudo') el.focus({ preventScroll: true });
  }));

  /* ---------- Quem já usa o app neste navegador vê o atalho para os projetos ---------- */
  const topoAcao = $('#topoAcao');
  if (topoAcao && window.indexedDB && typeof indexedDB.databases === 'function') {
    indexedDB.databases().then((lista) => {
      if (!lista.some((d) => d.name === 'ck-product-maker')) return;
      topoAcao.href = 'app.html';
      $('.btn-txt', topoAcao).textContent = 'Meus projetos';
    }).catch(() => {});
  }

  /* ---------- Botões: brilho e magnetismo ---------- */
  $$('.btn').forEach((b) => { const s = document.createElement('span'); s.className = 'brilho'; s.setAttribute('aria-hidden', 'true'); b.prepend(s); });
  if (!toque && !reduz) {
    $$('.magnetico').forEach((el) => {
      const xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
      const yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
      let r = null;
      el.addEventListener('pointerenter', () => { gsap.set(el, { x: 0, y: 0 }); r = el.getBoundingClientRect(); }, { passive: true });
      el.addEventListener('pointermove', (e) => {
        if (!r) return;
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        xTo(dx * 0.28); yTo(dy * 0.38);
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }, { passive: true });
      el.addEventListener('pointerleave', () => { r = null; xTo(0); yTo(0); }, { passive: true });
    });
  }

  /* ---------- Cursor de prancheta ---------- */
  const cursor = $('.cursor');
  if (!toque) {
    const h = $('.cursor-h'), v = $('.cursor-v'), mira = $('.cursor-mira'), coord = $('#cursorCoord');
    const d = reduz ? 0.01 : 0.18;
    const hY = gsap.quickTo(h, 'y', { duration: d }), vX = gsap.quickTo(v, 'x', { duration: d });
    const mX = gsap.quickTo(mira, 'x', { duration: d * 1.6, ease: 'power3' }), mY = gsap.quickTo(mira, 'y', { duration: d * 1.6, ease: 'power3' });
    const cX = gsap.quickTo(coord, 'x', { duration: d * 2 }), cY = gsap.quickTo(coord, 'y', { duration: d * 2 });
    const fmt = (n) => n.toFixed(3).replace('.', ',');
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      body.classList.add('com-cursor');
      hY(e.clientY); vX(e.clientX); mX(e.clientX); mY(e.clientY); cX(e.clientX + 18); cY(e.clientY + 16);
      coord.textContent = 'X ' + fmt(e.clientX / innerWidth) + ' · Y ' + fmt(e.clientY / innerHeight);
      PM.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      PM.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    }, { passive: true });
    document.addEventListener('pointerleave', () => body.classList.remove('com-cursor'), { passive: true });
    document.addEventListener('pointerover', (e) => {
      cursor.classList.toggle('ativo', !!e.target.closest('a,button,.sw,label,.tilt'));
    }, { passive: true });
  } else {
    addEventListener('pointermove', (e) => { PM.mouse.x = (e.clientX / innerWidth) * 2 - 1; PM.mouse.y = -(e.clientY / innerHeight) * 2 + 1; }, { passive: true });
  }

  /* ---------- Navegação ---------- */
  const nav = $('#topoNav');
  let ultimoY = 0;
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: (s) => {
      const y = s.scroll();
      nav.classList.toggle('escondido', y > 600 && y > ultimoY + 2);
      if (y < ultimoY - 2) nav.classList.remove('escondido');
      ultimoY = y;
    },
  });
  $$('.menu a').forEach((a) => {
    const sec = document.querySelector(a.getAttribute('href'));
    if (!sec) return;
    ScrollTrigger.create({ trigger: sec, start: 'top 45%', end: 'bottom 45%', onToggle: (s) => a.classList.toggle('atual', s.isActive) });
  });
  ScrollTrigger.create({ trigger: '#entrega', start: 'top 70px', end: 'bottom 70px', toggleClass: { targets: body, className: 'noite-ativa' } });

  /* ---------- Títulos: SplitText ---------- */
  const titulo = $('.hero-titulo');
  let heroSplit = null;
  function prepararHero() {
    heroSplit = new SplitText('.ht-l', { type: 'chars', charsClass: 'hc' });
    gsap.set(heroSplit.chars, { yPercent: 110, rotateX: -70, opacity: 0, transformOrigin: '50% 100% -20px' });
    gsap.set(titulo, { perspective: 800 });
    gsap.set(['.hero-rotulo', '.hero-lead', '.hero-txt .acoes', '.hero-nota', '.carimbo', '.hero-rolar', '.cota', '.cota-rot'], { opacity: 0, y: 24 });
    gsap.set(titulo, { '--sub': 0 });
  }
  function entrarHero() {
    const tl = gsap.timeline({ defaults: { ease: 'prancha' } });
    tl.to(heroSplit.chars, { yPercent: 0, rotateX: 0, opacity: 1, duration: 1.1, stagger: 0.035 })
      .to(titulo, { '--sub': 1, duration: 0.8, ease: 'power3.inOut' }, '-=0.5')
      .to('.hero-rotulo', { opacity: 1, y: 0, duration: 0.7 }, 0.1)
      .to('.hero-lead', { opacity: 1, y: 0, duration: 0.9 }, 0.45)
      .to('.hero-txt .acoes', { opacity: 1, y: 0, duration: 0.9 }, 0.6)
      .to('.hero-nota', { opacity: 1, y: 0, duration: 0.8 }, 0.75)
      .to(['.cota', '.cota-rot'], { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 }, 0.9)
      .to('.carimbo', { opacity: 1, y: 0, duration: 0.8 }, 1.0)
      .to('.hero-rolar', { opacity: 1, y: 0, duration: 0.8 }, 1.2);
    $$('.cota path').forEach((p) => tl.from(p, { drawSVG: '50% 50%', duration: 1.2, ease: 'power2.inOut' }, 0.9));
    tl.fromTo('.carimbo tr', { opacity: 0, x: 14 }, { opacity: 1, x: 0, stagger: 0.06, duration: 0.5 }, 1.05);
    return tl;
  }

  /* ---------- Intro ---------- */
  function terminarIntro() {
    if (PM.pronto) return;
    PM.pronto = true;
    body.classList.add('pronto');
    body.classList.remove('carregando');
    gsap.to(PM, { desdobrar: 1, duration: reduz ? 0.01 : 3.2, ease: 'power2.inOut', delay: reduz ? 0 : 0.1 });
    gsap.to(PM, { carimbo: 1, duration: reduz ? 0.01 : 1.1, ease: 'carimbar', delay: reduz ? 0 : 2.1 });
  }

  prepararHero();
  let jaViu = false;
  try { jaViu = sessionStorage.getItem('ckpm-intro') === '1'; sessionStorage.setItem('ckpm-intro', '1'); } catch (e) { jaViu = false; }
  if (reduz) {
    gsap.set(heroSplit.chars, { yPercent: 0, rotateX: 0, opacity: 1 });
    gsap.set(['.hero-rotulo', '.hero-lead', '.hero-txt .acoes', '.hero-nota', '.carimbo', '.hero-rolar', '.cota', '.cota-rot'], { opacity: 1, y: 0 });
    gsap.set(titulo, { '--sub': 1 });
    terminarIntro();
  } else if (jaViu) {
    terminarIntro();
    entrarHero();
  } else {
    const num = $('#introNum');
    const cont = { n: 0 };
    const intro = gsap.timeline({ onComplete: terminarIntro });
    intro.from('.it-eixo', { drawSVG: '50% 50%', duration: 0.4, ease: 'power2.inOut', stagger: 0.05 })
      .from('.it-circ', { drawSVG: 0, rotate: -90, transformOrigin: '50% 50%', duration: 0.55, ease: 'power3.inOut', stagger: 0.08 }, 0.1)
      .from('.it-cota', { drawSVG: 0, duration: 0.4, ease: 'power2.out' }, 0.3)
      .to(cont, { n: 10, duration: 0.65, ease: 'power1.inOut', onUpdate: () => { num.textContent = String(Math.round(cont.n)).padStart(2, '0'); } }, 0.05)
      .from('.intro-txt', { duration: 0.6, scrambleText: { text: 'Da ideia ao blueprint', chars: '01#/<>+=', speed: 0.8 } }, 0.05)
      .from('.it-faisca', { scale: 0, transformOrigin: '50% 50%', duration: 0.3, ease: 'back.out(3)' }, 0.5)
      .to('.intro-folha', { scale: 0.7, opacity: 0, duration: 0.3, ease: 'power2.in' }, 0.75)
      .to('.intro-cortina.c1', { yPercent: -101, duration: 0.45, ease: 'expo.inOut' }, 0.75)
      .to('.intro-cortina.c2', { yPercent: 101, duration: 0.45, ease: 'expo.inOut' }, 0.75)
      .to('.intro-pular', { opacity: 0, duration: 0.2 }, 0.75)
      .add(entrarHero(), 0.85);
    // qualquer gesto encerra a abertura na hora; a rolagem nunca fica presa
    const gestos = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scroll'];
    const encerrar = () => { if (!PM.pronto) intro.progress(1); gestos.forEach((t) => window.removeEventListener(t, encerrar)); };
    gestos.forEach((t) => window.addEventListener(t, encerrar, { passive: true }));
    $('#introPular').addEventListener('click', encerrar);
  }

  /* ---------- Títulos de seção e revelações ---------- */
  if (!reduz) {
    $$('.titulo-sec.revela').forEach((t) => {
      const s = new SplitText(t, { type: 'lines,words', linesClass: 'linha-mask' });
      $$('.linha-mask', t).forEach((l) => { l.style.overflow = 'hidden'; l.style.paddingBottom = '0.08em'; });
      gsap.from(s.words, { yPercent: 115, duration: 1.1, ease: 'prancha', stagger: 0.05, scrollTrigger: { trigger: t, start: 'top 85%' } });
    });
    $$('.sec-lead.revela, .id-obs').forEach((p) => gsap.from(p, { opacity: 0, y: 30, duration: 1, ease: 'prancha', scrollTrigger: { trigger: p, start: 'top 88%' } }));
    $$('.revela-item').forEach((p, i) => gsap.from(p, { opacity: 0, x: 40, duration: 0.9, ease: 'prancha', delay: (i % 4) * 0.08, scrollTrigger: { trigger: p, start: 'top 90%' } }));
  }

  /* ---------- Fita (marquee ligado à velocidade) ---------- */
  const trilho = $('.fita-trilho');
  if (trilho && !reduz) {
    const fitaTw = gsap.to(trilho, { xPercent: -50, duration: 38, ease: 'none', repeat: -1 });
    const volta = gsap.to(fitaTw, { timeScale: 1, duration: 0.8, ease: 'power2.out', paused: true });
    ScrollTrigger.create({
      trigger: '.fita', start: 'top bottom', end: 'bottom top',
      onToggle: (st) => (st.isActive ? fitaTw.resume() : fitaTw.pause()),
      onUpdate: (st) => { fitaTw.timeScale(1 + Math.min(6, Math.abs(st.getVelocity()) / 300)); volta.invalidate().restart(); },
    });
  }

  /* ---------- Fases fixadas: o produto é montado ---------- */
  const itens = $$('#fasesLista li').map((li) => ({ t: li.querySelector('b').textContent, m: li.querySelector('span').textContent, e: li.dataset.entrega }));
  const faseNum = $('#faseNum'), faseTit = $('#faseTitulo'), faseMeta = $('#faseMeta'), faseEnt = $('#faseEntrega');
  const marcas = $$('.regua-marcas li'), fill = $('#reguaFill'), fes = $$('.fe');
  let faseAtual = -1;
  function trocarFase(i, dir) {
    if (i === faseAtual) return;
    faseAtual = i;
    const it = itens[i];
    marcas.forEach((m, k) => { m.classList.toggle('feito', k < i); m.classList.toggle('atual', k === i); });
    const alvos = [faseNum, faseTit, faseMeta, faseEnt];
    if (reduz) { faseNum.textContent = String(i + 1).padStart(2, '0'); faseTit.textContent = it.t; faseMeta.textContent = it.m; faseEnt.textContent = it.e; return; }
    gsap.killTweensOf(alvos);
    gsap.timeline()
      .to(alvos, { y: -18 * dir, opacity: 0, duration: 0.18, stagger: 0.03, ease: 'power2.in' })
      .add(() => { faseNum.textContent = String(i + 1).padStart(2, '0'); faseTit.textContent = it.t; faseMeta.textContent = it.m; faseEnt.textContent = it.e; })
      .fromTo(alvos, { y: 22 * dir, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.05, ease: 'prancha' });
    gsap.fromTo('#faseCartao', { rotate: dir * 0.8 }, { rotate: 0, duration: 0.6, ease: 'back.out(2)' });
  }
  function atualizarFase(p) {
    const f = p * 10;
    PM.fase = f;
    const i = Math.min(9, Math.floor(f));
    trocarFase(i, i >= faseAtual ? 1 : -1);
    fill.style.transform = 'scaleY(' + p.toFixed(4) + ')';
    const sub = Math.min(1, Math.max(0, f - i));
    fes[0].classList.toggle('on', sub > 0.02 || p >= 0.999);
    fes[1].classList.toggle('on', sub > 0.4 || p >= 0.999);
    fes[2].classList.toggle('on', sub > 0.72 || p >= 0.999);
  }
  trocarFase(0, 1);
  const mm = gsap.matchMedia();
  mm.add({ grande: '(min-width: 821px)', pequeno: '(max-width: 820px)' }, (ctx) => {
    const passo = ctx.conditions.grande ? 0.62 : 0.5;
    ScrollTrigger.create({
      trigger: '.fases-fixo', start: 'top top', end: () => '+=' + Math.round(innerHeight * 10 * passo),
      pin: true, scrub: reduz ? true : 0.6, anticipatePin: 1, invalidateOnRefresh: true,
      onUpdate: (s) => atualizarFase(s.progress),
      onLeave: () => atualizarFase(1),
      onLeaveBack: () => atualizarFase(0),
    });
  });
  if (!reduz) gsap.from('.fase-cartao', { opacity: 0, x: -60, duration: 1, ease: 'prancha', scrollTrigger: { trigger: '.fases-fixo', start: 'top 75%' } });

  /* ---------- Descoberta conversacional ---------- */
  const lista = $('#chatLista'), msgs = $$('.msg', lista), digitando = $('#chatDigitando');
  const etiquetas = {
    1: [['confirmado', 'Ideia: encomendas e prazos de ateliês'], ['sugerido', 'Aviso de prazo próximo']],
    3: [['confirmado', 'Plataforma: app web instalável'], ['descartado', 'Publicação nas lojas']],
    5: [['validar', 'Uso sem internet'], ['pendente', 'Risco: sincronizar encomendas offline']],
  };
  const cols = {};
  $$('.painel-col').forEach((c) => { cols[c.dataset.col] = c.querySelector('ul'); });
  let chatTl = null;
  function criarEtq(st, txt) { const e = document.createElement('li'); e.className = 'etq'; e.dataset.st = st; e.textContent = txt; return e; }
  function voar(origem, st, txt) {
    const dest = criarEtq(st, txt);
    dest.style.visibility = 'hidden';
    cols[st].appendChild(dest);
    const ro = origem.getBoundingClientRect(), rd = dest.getBoundingClientRect();
    const voo = criarEtq(st, txt);
    voo.classList.add('etq-voo');
    voo.setAttribute('aria-hidden', 'true');
    voo.style.left = rd.left + 'px'; voo.style.top = rd.top + 'px'; voo.style.width = rd.width + 'px';
    body.appendChild(voo);
    const dx = ro.left + ro.width * 0.3 - rd.left, dy = ro.top + ro.height * 0.6 - rd.top;
    gsap.timeline({ onComplete: () => { voo.remove(); dest.style.visibility = ''; gsap.fromTo(dest, { scale: 1.18 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' }); } })
      .fromTo(voo, { x: dx, y: dy, scale: 0.4, opacity: 0, rotate: -12 }, { scale: 1.08, opacity: 1, rotate: 4, duration: 0.3, ease: 'power2.out' })
      .to(voo, { x: 0, y: 0, rotate: 0, scale: 1, duration: 0.85, ease: 'power3.inOut' });
  }
  function rodarChat() {
    if (chatTl) chatTl.kill();
    Object.values(cols).forEach((u) => (u.innerHTML = ''));
    $$('.etq-voo').forEach((e) => e.remove());
    if (reduz) {
      msgs.forEach((m) => gsap.set(m, { opacity: 1, y: 0 }));
      Object.values(etiquetas).flat().forEach(([st, t]) => cols[st].appendChild(criarEtq(st, t)));
      return;
    }
    gsap.set(msgs, { opacity: 0, y: 24, scale: 0.96 });
    chatTl = gsap.timeline();
    msgs.forEach((m, i) => {
      const ia = m.classList.contains('msg-ia');
      if (ia && i > 0) chatTl.to(digitando, { opacity: 1, duration: 0.2 }).to(digitando, { opacity: 0, duration: 0.2 }, '+=0.75');
      chatTl.to(m, { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'back.out(1.6)', transformOrigin: ia ? '0% 100%' : '100% 100%' }, ia ? '>' : '+=0.35');
      if (etiquetas[i]) etiquetas[i].forEach(([st, t], k) => chatTl.call(() => voar(m, st, t), null, '+=' + (k ? 0.25 : 0.45)));
      chatTl.to({}, { duration: 0.6 });
    });
  }
  ScrollTrigger.create({ trigger: '.chat', start: 'top 72%', once: true, onEnter: rodarChat });
  if (!reduz) gsap.set(msgs, { opacity: 0, y: 24 });
  $('#chatRepetir').addEventListener('click', rodarChat);

  /* ---------- Geradores: desenhos e inclinação ---------- */
  if (!reduz) {
    ScrollTrigger.batch('.ger', {
      start: 'top 88%', once: true,
      onEnter: (lote) => {
        gsap.from(lote, { y: 70, opacity: 0, rotateX: -18, duration: 1, ease: 'prancha', stagger: 0.1 });
        lote.forEach((card, i) => gsap.from(card.querySelectorAll('.ger-des > *'), { drawSVG: 0, duration: 1.3, ease: 'power2.inOut', stagger: 0.07, delay: 0.25 + i * 0.1 }));
      },
    });
  }
  if (!toque && !reduz) {
    $$('.tilt').forEach((c) => {
      const rx = gsap.quickTo(c, 'rotationX', { duration: 0.6, ease: 'power3' });
      const ry = gsap.quickTo(c, 'rotationY', { duration: 0.6, ease: 'power3' });
      let r = null;
      c.addEventListener('pointerenter', () => { r = c.getBoundingClientRect(); }, { passive: true });
      c.addEventListener('pointermove', (e) => {
        if (!r) return;
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        ry((px - 0.5) * 16); rx((0.5 - py) * 14);
        c.style.setProperty('--gx', px * 100 + '%'); c.style.setProperty('--gy', py * 100 + '%');
      }, { passive: true });
      c.addEventListener('pointerleave', () => { r = null; rx(0); ry(0); }, { passive: true });
    });
  }

  /* ---------- Identity Studio: contraste WCAG real ---------- */
  const paleta = [['Tinta', '#050407'], ['Roxo escuro', '#640187'], ['Roxo', '#a308c8'], ['Lilás', '#dc9df4'], ['Ouro', '#fccf02'], ['Ouro claro', '#faf482'], ['Papel', '#fbf9fc'], ['Branco', '#ffffff']];
  const escolha = { t: '#050407', f: '#fccf02' };
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const razao = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const razaoEl = $('#idRazao'), previa = $('#idPrevia');
  const rObj = { v: 1 };
  function atualizarId() {
    previa.style.setProperty('--t', escolha.t); previa.style.setProperty('--f', escolha.f);
    const r = razao(escolha.t, escolha.f);
    gsap.to(rObj, { v: r, duration: reduz ? 0.01 : 0.8, ease: 'power3.out', onUpdate: () => { razaoEl.textContent = rObj.v.toFixed(2).replace('.', ','); } });
    const set = (id, ok) => { const e = $(id); e.classList.toggle('ok', ok); e.classList.toggle('nao', !ok); };
    set('#seloAA', r >= 4.5); set('#seloAAA', r >= 7); set('#seloG', r >= 3);
    $$('#swTexto .sw').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.c === escolha.t)));
    $$('#swFundo .sw').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.c === escolha.f)));
  }
  ['t', 'f'].forEach((k) => {
    const alvo = $(k === 't' ? '#swTexto' : '#swFundo');
    paleta.forEach(([nome, cor]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sw'; b.dataset.c = cor; b.style.background = cor;
      b.setAttribute('aria-label', (k === 't' ? 'Texto ' : 'Fundo ') + nome + ' ' + cor);
      b.addEventListener('click', () => { escolha[k] = cor; atualizarId(); if (!reduz) gsap.fromTo(b, { scale: 0.8 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' }); });
      alvo.appendChild(b);
    });
  });
  atualizarId();
  if (!reduz) gsap.from('.id-studio > div', { y: 50, opacity: 0, rotateY: -12, duration: 1, stagger: 0.12, ease: 'prancha', scrollTrigger: { trigger: '.id-studio', start: 'top 80%' } });

  /* ---------- AI Delivery Center: leque de 19 folhas ---------- */
  const docs = [
    ['project', '01-project-vision.md'], ['project', '02-requirements.md'], ['project', '03-product-scope.md'], ['project', '04-architecture.md'], ['project', '05-technology-stack.md'],
    ['project', '06-data-model.md'], ['project', '07-ux-ui-specification.md'], ['project', '08-business-rules-and-flows.md'], ['project', '09-development-roadmap.md'], ['project', '10-validation-report.md'],
    ['identity', 'VISUAL_IDENTITY_BRIEF.md'], ['identity', 'VISUAL_DESIGN_AI_PROMPT.md'], ['identity', 'design-tokens.json'],
    ['ai-agents', 'CLAUDE.md'], ['ai-agents', 'AGENTS.md'], ['ai-agents', 'IMPLEMENTATION_GUIDE.md'], ['ai-agents', 'TASKS.md'], ['ai-agents', 'DEVELOPMENT_PROMPT.md'], ['raiz', 'README.md'],
  ];
  const palcoLeque = $('#lequePalco');
  const folhas = docs.map(([g, arq], i) => {
    const f = document.createElement('div');
    f.className = 'folha'; f.dataset.g = g;
    f.innerHTML = '<span class="folha-n">' + String(i + 1).padStart(2, '0') + '</span><span class="folha-g">' + g + '</span><span class="folha-arq">' + arq + '</span><span class="folha-l"></span><span class="folha-l c"></span><span class="folha-l"></span><span class="folha-l c"></span>';
    palcoLeque.appendChild(f);
    return f;
  });
  const entCont = $('#entCont');
  const n = folhas.length;
  const ang = (i, abertura) => -abertura / 2 + (i * abertura) / (n - 1);
  mm.add({ grande: '(min-width: 821px)', pequeno: '(max-width: 820px)' }, (ctx) => {
    const abertura = ctx.conditions.grande ? 150 : 104;
    if (reduz) {
      folhas.forEach((f, i) => gsap.set(f, { rotation: ang(i, abertura), z: i, y: 0 }));
      gsap.set('#pacote', { opacity: 1 }); gsap.set('.pac-tampa', { rotateX: 110 });
      entCont.textContent = '19';
      return;
    }
    const contador = { v: 0 };
    gsap.set(folhas, { rotation: 0, y: 260, opacity: 0, z: (i) => i * 1.5 });
    const leque = $('#leque');
    const queda = () => { const fh = folhas[0].offsetHeight, ph = $('#pacote').offsetHeight, topo = parseFloat(getComputedStyle(folhas[0]).top) / leque.clientHeight; return leque.clientHeight * (0.96 - topo) - ph * 0.5 - fh * 0.6 + ph * 0.1; };
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '.entrega-fixo', start: 'top top', end: () => '+=' + Math.round(innerHeight * 2.4), pin: true, scrub: 0.7, invalidateOnRefresh: true },
    });
    tl.to(folhas, { y: 0, opacity: 1, duration: 0.12, stagger: 0.008, ease: 'power2.out' })
      .to(folhas, { rotation: (i) => ang(i, abertura), rotationX: 10, duration: 0.3, stagger: 0.006, ease: 'power2.inOut' }, 0.1)
      .to(contador, { v: 19, duration: 0.36, onUpdate: () => { entCont.textContent = String(Math.round(contador.v)).padStart(2, '0'); } }, 0.04)
      .to(folhas, { rotationY: (i) => (i % 2 ? 14 : -14), y: (i) => -Math.sin((i / (n - 1)) * Math.PI) * 26, duration: 0.14, stagger: { each: 0.004, yoyo: true }, ease: 'sine.inOut' }, 0.46)
      .to('#pacote', { opacity: 1, y: 0, duration: 0.1, ease: 'power2.out' }, 0.56)
      .fromTo('.pac-tampa', { rotateX: 110 }, { rotateX: 110, duration: 0.01 }, 0.56)
      .to(folhas, { rotation: 0, rotationX: 0, rotationY: 0, y: () => queda(), scale: 0.5, duration: 0.2, stagger: { each: 0.005, from: 'edges' }, ease: 'power3.in' }, 0.62)
      .to(folhas, { opacity: 0, duration: 0.04, stagger: { each: 0.004, from: 'edges' } }, 0.8)
      .to('.pac-tampa', { rotateX: 0, duration: 0.07, ease: 'back.out(2)' }, 0.9)
      .fromTo('.pac-brilho', { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.94);
    gsap.set('#pacote', { y: 40 });
  });

  /* ---------- IA: órbita de provedores ---------- */
  const orbita = $('#iaOrbita'), chips = $$('.chip', orbita), chave = $('#iaChave'), iaEstado = $('#iaEstado');
  const raioLinha = $('.ia-raio');
  const st = { giro: 0, raio: 0.45 };
  let larguraOrb = orbita.clientWidth;
  function posicionarChips() {
    const w = larguraOrb;
    chips.forEach((c, i) => {
      const a = st.giro + (i / chips.length) * Math.PI * 2 - Math.PI / 4;
      gsap.set(c, { xPercent: -50, yPercent: -50, x: Math.cos(a) * w * st.raio, y: Math.sin(a) * w * st.raio * 0.92 });
    });
    if (raioLinha) {
      const a = st.giro - Math.PI / 4;
      const r = 200 * st.raio * 2 * 0.98;
      raioLinha.setAttribute('d', 'M200 200 L' + (200 + Math.cos(a) * r).toFixed(1) + ' ' + (200 + Math.sin(a) * r * 0.92).toFixed(1));
    }
  }
  let orbitaVisivel = false;
  ScrollTrigger.create({ trigger: orbita, start: 'top bottom', end: 'bottom top', onToggle: (s) => (orbitaVisivel = s.isActive) });
  posicionarChips();
  if (!reduz) gsap.ticker.add((t, dt) => { if (!orbitaVisivel) return; st.giro += dt * 0.00018 * (chave.getAttribute('aria-checked') === 'true' ? 2.2 : 1); posicionarChips(); });
  addEventListener('resize', () => { larguraOrb = orbita.clientWidth; posicionarChips(); });
  chave.addEventListener('click', () => {
    const on = chave.getAttribute('aria-checked') !== 'true';
    chave.setAttribute('aria-checked', String(on));
    orbita.classList.toggle('com-chave', on);
    iaEstado.textContent = on
      ? 'Com a sua chave, a IA entra por uma camada única e propõe revisões antes de aplicar. Se ela falhar, o motor local assume e você é avisado.'
      : 'Nenhuma chave: o motor local conduz a descoberta e gera os documentos.';
    gsap.to(st, { raio: on ? 0.36 : 0.45, duration: reduz ? 0.01 : 0.9, ease: 'back.out(1.8)', onUpdate: posicionarChips });
    if (!reduz) gsap.fromTo(chips, { scale: 0.85 }, { scale: 1, duration: 0.6, stagger: 0.06, ease: 'back.out(3)' });
  });
  if (!reduz) gsap.fromTo(chips, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, duration: 0.8, stagger: 0.1, ease: 'back.out(2)', immediateRender: true, scrollTrigger: { trigger: orbita, start: 'top 80%' } });

  /* ---------- Seus dados: cofre e histórico ---------- */
  if (!reduz) {
    const cf = gsap.timeline({ scrollTrigger: { trigger: '.cofre', start: 'top 72%' } });
    cf.from('.cf-janela', { drawSVG: 0, duration: 1, ease: 'power2.inOut', stagger: 0.1 })
      .from('.cf-ponto,.cf-url', { opacity: 0, duration: 0.4, stagger: 0.05 }, 0.5)
      .from('.cf-db ellipse, .cf-db path', { drawSVG: 0, duration: 0.8, stagger: 0.08, ease: 'power2.out' }, 0.6)
      .from('.cf-db text', { opacity: 0, y: 8, duration: 0.4, stagger: 0.1 }, 1.1)
      .from('.cf-fora > *:not(.cf-x)', { opacity: 0, duration: 0.5 }, 1.2)
      .from('.cf-seta', { drawSVG: 0, duration: 0.5 }, 1.3)
      .from('.cf-x', { drawSVG: '50% 50%', duration: 0.4, stagger: 0.1, ease: 'power3.out' }, 1.75)
      .from('.cf-corpo,.cf-furo', { opacity: 0, y: 20, duration: 0.5, ease: 'back.out(2)' }, 1.6)
      .from('.cf-alca', { y: -16, duration: 0.5, ease: 'bounce.out' }, 2.0)
      .from('.cf-rot-esq', { opacity: 0, x: -10, duration: 0.4, stagger: 0.1 }, 2.1)
      .from('.cf-seta2', { drawSVG: 0, duration: 0.5 }, 2.3)
      .from('.cf-arquivo,.cf-json', { x: -60, opacity: 0, duration: 0.7, ease: 'prancha' }, 2.5);
    const hl = gsap.timeline({ scrollTrigger: { trigger: '#histLinha', start: 'top 80%' } });
    hl.from('.hist-trilho', { scaleX: 0, duration: 0.9, ease: 'power2.inOut' })
      .from('.hist-v:not(.hist-nova)', { opacity: 0, y: 20, scale: 0.6, duration: 0.5, stagger: 0.18, ease: 'back.out(2)' }, 0.2)
      .from('.hist-arco path', { drawSVG: 0, duration: 0.9, ease: 'power2.inOut' }, 1.0)
      .from('.hist-nova', { opacity: 0, scale: 0.3, duration: 0.6, ease: 'back.out(3)' }, 1.7);
  }

  /* ---------- Modo TCC ---------- */
  const tcc = { tipo: 'real', zero: false };
  const pergEl = $('#tccPerg'), arqEl = $('#tccArq');
  function renderTcc(anima) {
    const perg = tcc.tipo === 'tcc'
      ? [['Problema e público'], ['Banca', 1], ['Prazo', 1], ['Equipe', 1], ['Plataformas']]
      : [['Problema e público'], ['Modelo de negócio'], ['Perfis e permissões'], ['Plataformas']];
    const arq = [];
    if (!tcc.zero && tcc.tipo === 'real') arq.push(['Stack justificada pelas necessidades reais']);
    if (tcc.zero) arq.push(['Só código aberto e planos gratuitos, sem cartão de crédito', 1], ['GitHub Pages', 1], ['Vercel', 1], ['Netlify', 1], ['Render', 1], ['Neon', 1], ['Supabase', 1]);
    if (tcc.tipo === 'tcc') arq.push(['Escala de demonstração', 1], ['Pagamento, WhatsApp e SMS simulados ou em modo de teste', 1], ['Dados de exemplo para a banca', 1]);
    const pinta = (el, arr) => { el.innerHTML = arr.map(([t, nv]) => '<li' + (nv ? ' class="novo"' : '') + '>' + t + '</li>').join(''); };
    pinta(pergEl, perg); pinta(arqEl, arq);
    if (anima && !reduz) gsap.from('.tcc-bloco li', { opacity: 0, y: 14, scale: 0.9, duration: 0.45, stagger: 0.035, ease: 'back.out(2)' });
  }
  $$('.seg button').forEach((b) => b.addEventListener('click', () => {
    tcc.tipo = b.dataset.tipo;
    $$('.seg button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    renderTcc(true);
  }));
  $('.seg').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const bs = $$('.seg button'); const i = bs.findIndex((x) => x.getAttribute('aria-checked') === 'true');
    const prox = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
    prox.focus(); prox.click();
  });
  $('#tccCusto').addEventListener('change', (e) => { tcc.zero = e.target.checked; renderTcc(true); });
  renderTcc(false);

  /* ---------- Chamada final: a planta se desenha ---------- */
  if (!reduz) {
    const pl = gsap.timeline({ scrollTrigger: { trigger: '.final', start: 'top 85%', end: 'center 55%', scrub: 0.8 } });
    pl.from('.pl-grade path', { drawSVG: 0, duration: 0.6, stagger: 0.05 })
      .from('.pl-linha > *', { drawSVG: 0, duration: 1, stagger: 0.04, ease: 'power1.inOut' }, 0.1)
      .from('.pl-cota path', { drawSVG: '50% 50%', duration: 0.6, stagger: 0.08 }, 0.7)
      .from('.pl-txt text', { opacity: 0, duration: 0.4, stagger: 0.08 }, 1.0);
    const fs = new SplitText('.final-titulo', { type: 'chars' });
    gsap.from(fs.chars, { yPercent: 100, opacity: 0, rotate: 8, duration: 1, ease: 'prancha', stagger: 0.03, scrollTrigger: { trigger: '.final-titulo', start: 'top 82%' } });
  }

  addEventListener('load', () => ScrollTrigger.refresh());
  document.fonts && document.fonts.ready.then(() => ScrollTrigger.refresh());
})();
