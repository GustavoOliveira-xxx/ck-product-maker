/* CK Product Maker · cena 3D: a faísca vira produto, fase por fase.
   Desempenho: geometrias unidas por peça (poucas chamadas de desenho), governador adaptativo,
   laço parado fora da tela, nenhuma leitura de layout por quadro e shaders compilados antes do herói. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { perfil, criarGovernador, quandoVisivel } from './desempenho.js';

const PM = (window.PM = window.PM || { desdobrar: 0, fase: 0, carimbo: 0, mouse: { x: 0, y: 0 }, pronto: false });
const P = perfil();
const reduz = P.semMovimento;
const celular = P.celular;
const canvas = document.getElementById('cena');

let renderer = null;
const temGL = (() => { try { const c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch (e) { return false; } })();
if (temGL) {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !(celular && devicePixelRatio > 1), alpha: true, powerPreference: 'high-performance' });
  } catch (e) { renderer = null; }
}
if (!renderer) document.documentElement.classList.add('sem-webgl');
else iniciar();

function iniciar() {
  renderer.setPixelRatio(P.dprInicial);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0, 14);
  // reflexos de estúdio só no computador; no celular, luzes mais fortes e metal mais suave
  if (!celular) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }
  const fMetal = celular ? 0.45 : 1;
  cena.add(new THREE.HemisphereLight(0xffffff, 0xdc9df4, celular ? 1.8 : 1.1));
  const key = new THREE.DirectionalLight(0xfff1d2, celular ? 3 : 2.4); key.position.set(5, 8, 7); cena.add(key);
  const rim = new THREE.DirectionalLight(0xa308c8, 2.2); rim.position.set(-7, 2, -5); cena.add(rim);

  const C = {
    tinta: new THREE.Color('#050407'), roxo: new THREE.Color('#a308c8'), roxoEsc: new THREE.Color('#640187'), lilas: new THREE.Color('#dc9df4'),
    ouro: new THREE.Color('#fccf02'), ouroEsc: new THREE.Color('#daa602'), papel: new THREE.Color('#f4eff7'), branco: new THREE.Color('#ffffff'),
  };
  const seg = (pc, cel) => (celular ? cel : pc);

  const raiz = new THREE.Group();
  const modelo = new THREE.Group();
  raiz.add(modelo);
  cena.add(raiz);

  /* ---------- Material de construção: corte por camadas com faixa dourada ---------- */
  const Mat = celular ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  function matConstrucao(alvo, metal, rugo, opts = {}) {
    const m = new Mat({ color: C.papel.clone(), metalness: 0, roughness: 0.9, side: THREE.DoubleSide, transparent: !!opts.vidro, depthWrite: !opts.vidro });
    m.userData = { alvo: new THREE.Color(alvo), metal: metal * fMetal, rugo, vidro: opts.vidro || 0, emis: opts.emis ? new THREE.Color(opts.emis) : null, u: { uCorte: { value: 0 }, uMin: { value: 0 }, uMax: { value: 1 }, uFaixa: { value: C.ouro.clone() } } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, m.userData.u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uMin; uniform float uMax; varying float vH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = (position.y - uMin) / max(0.0001, uMax - uMin);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uCorte; uniform vec3 uFaixa; varying float vH;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vH > uCorte + 0.0001) discard;')
        .replace('#include <opaque_fragment>', 'float banda = smoothstep(0.07, 0.0, uCorte - vH) * (1.0 - step(0.999, uCorte));\noutgoingLight = mix(outgoingLight, uFaixa * 1.25, banda);\n#include <opaque_fragment>');
    };
    return m;
  }

  /* ---------- Geometrias unidas: uma malha por peça ---------- */
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), um = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3();
  function unir(lista) {
    const gs = lista.map(({ geo, pos, rot }) => {
      let g = geo.index ? geo.toNonIndexed() : geo;
      for (const nome of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(nome)) g.deleteAttribute(nome);
      g.clearGroups();
      q.setFromEuler(rot || new THREE.Euler());
      g.applyMatrix4(mtx.compose(pos || zero, q, um));
      return g;
    });
    return gs.length === 1 ? gs[0] : mergeGeometries(gs, false);
  }
  const matLinha = () => new THREE.LineBasicMaterial({ color: C.roxoEsc.clone(), transparent: true, opacity: 0.9, depthWrite: false });
  const pecas = [];
  function peca(partes, dirExplode) {
    const g = new THREE.Group();
    const itens = partes.map(({ lista, mat }) => {
      const geo = unir(lista);
      geo.computeBoundingBox();
      mat.userData.u.uMin.value = geo.boundingBox.min.y;
      mat.userData.u.uMax.value = geo.boundingBox.max.y;
      const malha = new THREE.Mesh(geo, mat);
      const arestas = new THREE.EdgesGeometry(geo, 24);
      const linhas = new THREE.LineSegments(arestas, matLinha());
      const sub = new THREE.Group();
      sub.add(malha, linhas);
      g.add(sub);
      return { malha, linhas, mat, sub, total: arestas.attributes.position.count };
    });
    modelo.add(g);
    pecas.push({ g, itens, dir: dirExplode.clone().normalize(), base: new THREE.Vector3(), leve: null });
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const E = (x, y, z) => new THREE.Euler(x, y, z);

  // 01 Concepção: casca facetada da ideia
  peca([{ lista: [{ geo: new THREE.IcosahedronGeometry(0.62, 1), pos: V(0, 0.55, 0) }], mat: matConstrucao('#dc9df4', 0.1, 0.12, { vidro: 0.5 }) }], V(0, 1, 0.3));
  // 02 Descoberta: nós de conhecimento em anel
  peca([{ lista: Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2; return { geo: new THREE.OctahedronGeometry(0.14, 0), pos: V(Math.cos(a) * 1.18, 0.55 + Math.sin(a) * 0.26, Math.sin(a) * 1.18), rot: E(0, a, 0) }; }), mat: matConstrucao('#fccf02', 1, 0.22) }], V(0.2, 1, 1));
  // 03 Escopo: plataforma octogonal com módulos
  peca([
    { lista: [{ geo: new THREE.CylinderGeometry(1.6, 1.6, 0.12, 8, 1), pos: V(0, -0.78, 0), rot: E(0, Math.PI / 8, 0) }], mat: matConstrucao('#640187', 0.35, 0.38) },
    { lista: [{ geo: new RoundedBoxGeometry(0.42, 0.1, 0.42, 2, 0.03), pos: V(0.55, -0.66, -0.75) }, { geo: new RoundedBoxGeometry(0.42, 0.1, 0.42, 2, 0.03), pos: V(-0.1, -0.66, -0.9) }], mat: matConstrucao('#a308c8', 0.3, 0.3) },
  ], V(0, -0.4, 1));
  // 04 Arquitetura: base, pilares e coluna central
  peca([
    { lista: [{ geo: new RoundedBoxGeometry(3.3, 0.3, 3.3, 3, 0.08), pos: V(0, -1.6, 0) }, { geo: new THREE.CylinderGeometry(0.11, 0.15, 0.95, seg(16, 10)), pos: V(0, -0.25, 0) }], mat: matConstrucao('#1b0d26', 0.6, 0.32) },
    { lista: [[1.15, 1.15], [-1.15, 1.15], [1.15, -1.15], [-1.15, -1.15]].map(([x, z]) => ({ geo: new THREE.CylinderGeometry(0.07, 0.07, 0.68, seg(12, 8)), pos: V(x, -1.11, z) })), mat: matConstrucao('#daa602', 1, 0.25) },
  ], V(0, -1, 0));
  // 05 Modelagem: discos de dados
  peca([{ lista: [0, 1, 2].map((k) => ({ geo: new THREE.CylinderGeometry(0.34, 0.34, 0.15, seg(32, 20)), pos: V(-0.95, -0.62 + k * 0.19, 0.55) })), mat: matConstrucao('#a308c8', 0.25, 0.3) }], V(-1, 0.1, 0.6));
  // 06 Experiência e interface: telas flutuantes
  peca([{ lista: [
    { geo: new RoundedBoxGeometry(1.05, 0.7, 0.05, 2, 0.03), pos: V(1.32, 0.95, 0.35), rot: E(0, -0.55, 0.04) },
    { geo: new RoundedBoxGeometry(0.78, 1.1, 0.05, 2, 0.03), pos: V(-1.38, 1.15, -0.35), rot: E(0, 0.6, -0.03) },
  ], mat: matConstrucao('#fbf9fc', 0, 0.18) }], V(0, 0.6, 1));
  // 07 Regras e fluxos: tubos ligando tudo
  const tubo = (pts) => ({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg(48, 28), 0.026, 6, false) });
  peca([{ lista: [
    tubo([V(0.45, 0.6, 0.2), V(0.9, 0.85, 0.55), V(1.05, 0.95, 0.45)]),
    tubo([V(-0.45, 0.7, -0.1), V(-0.9, 1.0, -0.3), V(-1.15, 1.12, -0.32)]),
    tubo([V(-0.95, -0.2, 0.55), V(-0.6, 0.1, 0.4), V(-0.2, 0.3, 0.15)]),
  ], mat: matConstrucao('#daa602', 1, 0.2) }], V(0, 0.2, 1));
  // 08 Planejamento: degraus do roadmap
  peca([{ lista: [0, 1, 2, 3, 4].map((k) => { const h = 0.12 + k * 0.1; return { geo: new RoundedBoxGeometry(0.4, h, 0.34, 2, 0.03), pos: V(-1.0 + k * 0.5, -1.45 + h / 2, 1.42) }; }), mat: matConstrucao('#dc9df4', 0.5, 0.3) }], V(0, -0.2, 1));
  // 09 Validação: anel de varredura
  peca([{ lista: [{ geo: new THREE.TorusGeometry(1.95, 0.025, 8, seg(120, 72)), pos: V(0, -0.2, 0), rot: E(Math.PI / 2, 0, 0) }], mat: matConstrucao('#fccf02', 0.9, 0.2, { emis: '#fccf02' }) }], V(0, 1, 0));
  // 10 Pacote final: caixa de vidro
  peca([{ lista: [{ geo: new THREE.BoxGeometry(3.9, 3.7, 3.9) }], mat: matConstrucao('#dc9df4', 0, 0.05, { vidro: 0.07 }) }], V(0, 0, 0.0001));
  pecas.forEach((p) => p.base.copy(p.g.position));
  pecas[9].leve = () => Math.min(1, Math.max(0, PM.fase - 8.5) * 2);
  const scan = pecas[8].itens[0].sub;

  /* ---------- Faísca ---------- */
  const faiscaMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform float uT; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.-max(dot(vN,vV),0.),1.6); vec3 quente = vec3(1.,.99,.86); vec3 ouro = vec3(.99,.78,.02); vec3 c = mix(quente, ouro, f); c += .06*sin(uT*3.)*f; gl_FragColor = vec4(c,1.); }',
  });
  const faisca = new THREE.Mesh(new THREE.SphereGeometry(0.3, seg(40, 24), seg(28, 16)), faiscaMat);
  faisca.position.set(0, 0.55, 0);
  modelo.add(faisca);
  function texturaHalo() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true });
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,250,210,1)'); r.addColorStop(0.18, 'rgba(252,207,2,.85)'); r.addColorStop(0.45, 'rgba(252,207,2,.22)'); r.addColorStop(1, 'rgba(252,207,2,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaHalo(), transparent: true, depthWrite: false }));
  halo.scale.setScalar(2.2);
  halo.position.copy(faisca.position);
  modelo.add(halo);

  /* ---------- Poeira da ideia (partículas, todas animadas no shader) ---------- */
  const N = Math.round(420 * P.particulas);
  const pGeo = new THREE.BufferGeometry();
  const pSem = new Float32Array(N * 4);
  for (let k = 0; k < N; k++) { pSem[k * 4] = Math.random() * Math.PI * 2; pSem[k * 4 + 1] = 0.5 + Math.random() * 2.6; pSem[k * 4 + 2] = (Math.random() - 0.5) * 2.4; pSem[k * 4 + 3] = 0.3 + Math.random() * 0.9; }
  pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  pGeo.setAttribute('aSem', new THREE.BufferAttribute(pSem, 4));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uD: { value: 0 }, uPx: { value: renderer.getPixelRatio() }, uM: { value: new THREE.Vector2() } },
    vertexShader: `attribute vec4 aSem; uniform float uT; uniform float uD; uniform float uPx; uniform vec2 uM; varying float vK;
      void main(){ float a = aSem.x + uT*0.25*aSem.w + uM.x*0.6; float r = mix(0.25, aSem.y, uD); vec3 p = vec3(cos(a)*r, aSem.z*uD + sin(uT*aSem.w+aSem.x)*0.12 + 0.55*(1.-uD), sin(a)*r);
      vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (2.0 + 3.0*fract(aSem.x*7.)) * uPx * (9.0/-mv.z); vK = fract(aSem.x*3.1); }`,
    fragmentShader: `varying float vK; void main(){ vec2 d = gl_PointCoord-.5; float l = length(d); if(l>.5) discard; vec3 c = mix(vec3(.99,.78,.02), vec3(.64,.03,.78), step(.62,vK)); gl_FragColor = vec4(c, .85*smoothstep(.5,.15,l)); }`,
  });
  const poeira = new THREE.Points(pGeo, pMat);
  poeira.frustumCulled = false;
  modelo.add(poeira);

  /* ---------- 10 órbitas numeradas (contas num único InstancedMesh) ---------- */
  const orbitas = [];
  function texturaNumero(n) {
    const c = document.createElement('canvas'); c.width = 160; c.height = 80;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#ffffff'; g.strokeStyle = '#050407'; g.lineWidth = 5;
    g.beginPath(); g.roundRect(6, 6, 148, 68, 12); g.fill(); g.stroke();
    g.fillStyle = '#050407'; g.font = '700 40px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n).padStart(2, '0'), 80, 42);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const grupoOrb = new THREE.Group();
  raiz.add(grupoOrb);
  const SEG_ORB = seg(180, 110);
  const contas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 10);
  contas.frustumCulled = false;
  grupoOrb.add(contas);
  const contaObj = new THREE.Object3D();
  for (let k = 0; k < 10; k++) {
    const r = 2.45 + k * 0.075;
    const pts = [];
    for (let s = 0; s <= SEG_ORB; s++) { const a = (s / SEG_ORB) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
    const linha = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: C.tinta.clone(), transparent: true, opacity: 0.28, depthWrite: false }));
    const g = new THREE.Group();
    g.rotation.set(Math.PI / 2 + 1.18 + (k - 4.5) * 0.07, k * 0.33, (k - 4.5) * 0.06);
    g.updateMatrix();
    g.add(linha);
    const rotulo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaNumero(k + 1), transparent: true, depthWrite: false, opacity: 0.85 }));
    rotulo.scale.set(0.44, 0.22, 1);
    const aR = -0.55 + k * 0.62;
    rotulo.position.set(Math.cos(aR) * r, 0, Math.sin(aR) * r);
    g.add(rotulo);
    grupoOrb.add(g);
    contas.setColorAt(k, C.roxo);
    orbitas.push({ g, linha, rotulo, r, fase: Math.random() * 6 });
  }
  if (document.fonts) document.fonts.load('700 40px "JetBrains Mono"').then(() => orbitas.forEach((o, k) => { const velha = o.rotulo.material.map; o.rotulo.material.map = texturaNumero(k + 1); velha.dispose(); }));

  /* ---------- Carimbo técnico CK ---------- */
  const carimbo = new THREE.Group();
  const carimboIn = new THREE.Group();
  carimbo.add(carimboIn);
  raiz.add(carimbo);
  const ouroMetal = new THREE.MeshStandardMaterial({ color: '#e7b908', metalness: 1 * fMetal, roughness: 0.28 });
  const selo = document.createElement('canvas'); selo.width = selo.height = celular ? 512 : 1024;
  const seloTex = new THREE.CanvasTexture(selo); seloTex.colorSpace = THREE.SRGBColorSpace; seloTex.anisotropy = 8;
  const faceMat = new THREE.MeshStandardMaterial({ map: seloTex, metalness: 0.35 * fMetal, roughness: 0.45 });
  const disco = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.7, 0.14, seg(72, 40)), [ouroMetal, faceMat, ouroMetal]);
  carimboIn.add(disco);
  const aro = new THREE.Mesh(new THREE.TorusGeometry(0.665, 0.03, 8, seg(72, 40)), ouroMetal);
  aro.rotation.x = Math.PI / 2; aro.position.y = 0.07;
  carimboIn.add(aro);
  const segRel = celular ? 64 : 128;
  const relevoMat = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.4, metalness: 0.15, roughness: 0.4, displacementScale: 0.11, side: THREE.DoubleSide });
  const relevo = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86, segRel, segRel), relevoMat);
  relevo.rotation.x = -Math.PI / 2; relevo.position.y = 0.072;
  relevo.visible = false;
  carimboIn.add(relevo);
  carimboIn.rotation.x = Math.PI / 2;
  const onda = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.78, seg(72, 40)), new THREE.MeshBasicMaterial({ color: C.roxo.clone(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  carimbo.add(onda);
  function desenharSelo(img) {
    const g = selo.getContext('2d', { willReadFrequently: true });
    const k = selo.width / 1024;
    g.setTransform(k, 0, 0, k, 0, 0);
    const r = g.createRadialGradient(512, 430, 40, 512, 512, 520);
    r.addColorStop(0, '#3e1460'); r.addColorStop(1, '#12061f');
    g.fillStyle = r; g.fillRect(0, 0, 1024, 1024);
    g.strokeStyle = '#fccf02'; g.lineWidth = 10; g.beginPath(); g.arc(512, 512, 488, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(512, 512, 372, 0, Math.PI * 2); g.stroke();
    g.setLineDash([10, 14]); g.beginPath(); g.arc(512, 512, 352, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#fccf02'; g.font = '700 54px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const txt = 'CK GROUP · CONSCIOUS KNOWLEDGE · PRODUCT MAKER · ';
    const passo = (Math.PI * 2) / txt.length;
    for (let i = 0; i < txt.length; i++) { g.save(); g.translate(512, 512); g.rotate(i * passo); g.translate(0, -428); g.fillText(txt[i], 0, 0); g.restore(); }
    if (img) g.drawImage(img, 512 - 330, 512 - 330, 660, 660);
    seloTex.needsUpdate = true;
    if (!img) return;
    const lado = celular ? 256 : 512;
    const cor = document.createElement('canvas'); cor.width = cor.height = lado;
    cor.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, lado, lado);
    const alt = document.createElement('canvas'); alt.width = alt.height = lado;
    const ga = alt.getContext('2d', { willReadFrequently: true });
    ga.fillStyle = '#000'; ga.fillRect(0, 0, lado, lado);
    ga.filter = 'blur(' + (lado / 100) + 'px) grayscale(1) brightness(1.6)';
    ga.drawImage(img, 0, 0, lado, lado);
    ga.filter = 'none';
    const tc = new THREE.CanvasTexture(cor); tc.colorSpace = THREE.SRGBColorSpace; tc.anisotropy = 8;
    relevoMat.map = tc;
    relevoMat.displacementMap = new THREE.CanvasTexture(alt);
    relevoMat.needsUpdate = true;
    relevo.visible = true;
  }

  /* ---------- Palco: posições guardadas em cache (nenhuma leitura de layout por quadro) ---------- */
  const palcoHero = document.querySelector('[data-palco="hero"]');
  const palcoFases = document.querySelector('[data-palco="fases"]');
  const secFases = document.querySelector('.fases');
  const fasesFixo = document.querySelector('.fases-fixo');
  const L = { hT: 0, hL: 0, hW: 1, hH: 1, fIni: 0, fFim: 0, pT: 0, pL: 0, pW: 1, pH: 1, fimSec: 1e9, W: innerWidth, H: innerHeight };
  function guardarLayout() {
    const y = scrollY;
    const rh = palcoHero.getBoundingClientRect();
    L.hT = rh.top + y; L.hL = rh.left; L.hW = rh.width; L.hH = rh.height;
    const st = window.ScrollTrigger && ScrollTrigger.getAll().find((t) => t.pin === fasesFixo);
    const rf = fasesFixo.getBoundingClientRect();
    const rp = palcoFases.getBoundingClientRect();
    L.fIni = st ? st.start : rf.top + y; L.fFim = st ? st.end : L.fIni;
    L.pT = rp.top - rf.top; L.pL = rp.left; L.pW = rp.width; L.pH = rp.height;
    L.fimSec = secFases.getBoundingClientRect().bottom + y;
    L.W = innerWidth; L.H = innerHeight;
  }
  guardarLayout();
  if (window.ScrollTrigger) ScrollTrigger.addEventListener('refresh', guardarLayout);
  const alvo = { x: 0, y: 0, s: 1 }, atual = { x: 0, y: 0, s: 0 };
  const TAM = 7.7;
  let opAtual = -1;
  function medir() {
    const y = scrollY, H = L.H, W = L.W;
    const wpp = (2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / H;
    const topoFixo = y < L.fIni ? L.fIni - y : y > L.fFim ? L.fFim - y : 0;
    let t, l, w, h;
    if (topoFixo < H * 0.5) { t = topoFixo + L.pT; l = L.pL; w = L.pW; h = L.pH; }
    else { t = L.hT - y; l = L.hL; w = L.hW; h = L.hH; }
    alvo.x = (l + w / 2 - W / 2) * wpp;
    alvo.y = -(t + h / 2 - H / 2) * wpp;
    alvo.s = (Math.min(h, w * 1.05) * wpp) / TAM;
    return Math.max(0, Math.min(1, (L.fimSec - y) / (H * 0.45)));
  }

  /* ---------- Governador de desempenho ---------- */
  let nivel = 0;
  const gov = criarGovernador(renderer, {
    niveis: 3,
    aoMudarNivel: (n) => {
      nivel = n;
      pGeo.setDrawRange(0, n >= 3 ? 0 : n >= 1 ? Math.floor(N / 2) : N); // 1: metade das partículas; 3: sem partículas
      relevo.visible = n < 2 && !!relevoMat.map;                          // 2: carimbo sem relevo deslocado
      contas.visible = n < 2;                                             // 2: sem contas nas órbitas
      halo.visible = n < 3;                                               // 3: sem halo nem onda do carimbo
    },
    aoMudarDpr: (v) => { pMat.uniforms.uPx.value = v; },
  });

  /* ---------- Estados ---------- */
  const ss = (a, b, x) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); };
  const tmp = new THREE.Color();
  function aplicarPeca(p, fio, solido, acab, t) {
    const leve = p.leve ? 0.4 + 0.6 * p.leve() : 1;
    for (const { malha, linhas, mat, total } of p.itens) {
      const n = Math.floor((total * fio) / 2) * 2;
      linhas.geometry.setDrawRange(0, n);
      linhas.visible = n > 0;
      linhas.material.opacity = (0.9 - 0.62 * acab) * leve;
      linhas.material.color.copy(C.roxoEsc).lerp(C.roxo, acab);
      malha.visible = solido > 0.002;
      mat.userData.u.uCorte.value = solido;
      const d = mat.userData;
      mat.color.copy(C.papel).lerp(d.alvo, acab);
      mat.metalness = d.metal * acab;
      mat.roughness = 0.9 + (d.rugo - 0.9) * acab;
      if (mat.isMeshPhysicalMaterial) mat.clearcoat = acab * 0.8;
      if (d.vidro) mat.opacity = 1 - (1 - d.vidro) * Math.max(acab, 0.35 * solido);
      if (d.emis) { mat.emissive.copy(d.emis); mat.emissiveIntensity = acab * (0.6 + 0.4 * Math.sin(t * 4)); }
    }
  }

  /* ---------- Laço (para quando o herói e as fases saem da tela) ---------- */
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    guardarLayout();
    if (reduz && ativo) requestAnimationFrame(desenhar);
  });
  let antes = 0, t = 0, ondaT = -1, carimbou = false, raf = 0;
  const m = { x: 0, y: 0 };
  let explodir = 0;
  function desenhar(agora) {
    const dt = antes ? Math.min(0.05, (agora - antes) / 1000) : 0.016;
    antes = agora;
    const op = medir();
    if (Math.abs(op - opAtual) > 0.002) { opAtual = op; canvas.style.opacity = op.toFixed(3); }
    if (!reduz) t += dt;
    const k = reduz ? 1 : 1 - Math.pow(0.0015, dt);
    atual.x += (alvo.x - atual.x) * k; atual.y += (alvo.y - atual.y) * k; atual.s += (alvo.s - atual.s) * k;
    raiz.position.set(atual.x, atual.y, 0);
    raiz.scale.setScalar(Math.max(0.001, atual.s));
    m.x += ((reduz ? 0 : PM.mouse.x) - m.x) * Math.min(1, dt * 3);
    m.y += ((reduz ? 0 : PM.mouse.y) - m.y) * Math.min(1, dt * 3);

    const D = reduz ? 1 : PM.desdobrar;
    const F = reduz ? 10 : PM.fase;
    const naFase = F > 0.001;
    const alvoExp = naFase ? 0 : Math.min(1, Math.hypot(m.x - 0.35, m.y) * 0.9) * D;
    explodir += (alvoExp - explodir) * Math.min(1, dt * 2.5);

    modelo.rotation.y = (reduz ? 0.6 : t * 0.16) + m.x * 0.55 + F * 0.22;
    modelo.rotation.x = 0.36 + m.y * -0.18;
    grupoOrb.rotation.y = modelo.rotation.y * 0.35;
    grupoOrb.rotation.x = m.y * -0.1;

    faiscaMat.uniforms.uT.value = t;
    const pulso = 1 + Math.sin(t * 2.4) * 0.06;
    faisca.scale.setScalar((0.35 + 0.65 * Math.min(1, D * 3)) * pulso * (1 - 0.25 * ss(9, 10, F)));
    halo.scale.setScalar((2.0 + Math.sin(t * 1.7) * 0.15) * (0.6 + 0.4 * D));
    pMat.uniforms.uT.value = t; pMat.uniforms.uD.value = D; pMat.uniforms.uM.value.set(m.x, m.y);

    for (let i = 0; i < pecas.length; i++) {
      const p = pecas[i];
      const heroFio = ss(0.08 + i * 0.065, 0.4 + i * 0.065, D);
      const pf = Math.min(1, Math.max(0, F - i));
      const fio = Math.max(heroFio, ss(0, 0.25, pf));
      let solido = ss(0.15, 0.6, pf);
      const acab = ss(0.55, 0.98, pf);
      if (i === 2 || i === 3) solido = Math.max(solido, ss(0.75, 1, D) * 0.999);
      aplicarPeca(p, fio, solido, acab, t);
      const unf = ss(0, 0.5 + i * 0.05, D);
      const pulo = Math.sin(Math.PI * pf) * 0.35;
      p.g.position.copy(p.base).addScaledVector(p.dir, explodir * (0.55 + i * 0.05) + pulo);
      p.g.scale.setScalar(Math.max(0.001, unf) * (1 + 0.06 * Math.sin(Math.PI * pf)));
    }
    const accScan = ss(0.55, 0.98, Math.min(1, Math.max(0, F - 8)));
    scan.position.y = Math.sin(t * 1.4) * 1.45 * accScan;

    const faseAtiva = naFase ? Math.min(9, Math.floor(F)) : Math.floor(t / 1.1) % 10;
    for (let k2 = 0; k2 < orbitas.length; k2++) {
      const o = orbitas[k2];
      const des = ss(0.05 + k2 * 0.05, 0.45 + k2 * 0.05, D);
      o.linha.geometry.setDrawRange(0, Math.floor(des * (SEG_ORB + 1)));
      const feita = naFase && k2 < Math.floor(F);
      const ativa = k2 === faseAtiva;
      tmp.copy(ativa ? C.roxo : feita ? C.ouroEsc : C.tinta);
      o.linha.material.color.lerp(tmp, Math.min(1, dt * 6));
      const alvoOp = ativa ? 1 : feita ? 0.7 : 0.26;
      o.linha.material.opacity += (alvoOp - o.linha.material.opacity) * Math.min(1, dt * 6);
      if (contas.visible) {
        const a = o.fase + t * (0.35 + k2 * 0.03);
        contaObj.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r).applyMatrix4(o.g.matrix);
        contaObj.scale.setScalar(des > 0.98 ? (ativa ? 1.8 : 1) : 0.0001);
        contaObj.updateMatrix();
        contas.setMatrixAt(k2, contaObj.matrix);
        contas.setColorAt(k2, ativa ? C.ouro : C.roxo);
      }
      o.rotulo.material.opacity = des * (ativa ? 1 : 0.8);
      o.rotulo.material.color.copy(ativa ? C.ouro : feita ? C.lilas : C.branco);
      const sR = ativa ? 1.25 : 1;
      o.rotulo.scale.set(0.44 * sR, 0.22 * sR, 1);
    }
    if (contas.visible) { contas.instanceMatrix.needsUpdate = true; contas.instanceColor.needsUpdate = true; }

    const cb = reduz ? 1 : PM.carimbo;
    const cel = L.W <= 820;
    carimbo.position.set(cel ? 1.9 : 2.25, -1.85 + (1 - cb) * 4.2, 1.2 + (1 - cb) * 3);
    const sCar = (cel ? 0.95 : 1.05) * (0.6 + 0.4 * cb);
    carimbo.scale.setScalar(sCar * (1 + 0.12 * ss(9.4, 10, F)));
    carimbo.rotation.set(m.y * -0.35 + (1 - cb) * 1.2, -0.38 + m.x * 0.5 + ss(9.3, 10, F) * Math.PI * 2, -0.12 + (1 - cb) * 2.4);
    carimbo.visible = cb > 0.01;
    if (cb > 0.97 && !carimbou) { carimbou = true; ondaT = nivel < 3 && !reduz ? 0 : -1; }
    if (ondaT >= 0) {
      ondaT += dt;
      const qd = Math.min(1, ondaT / 0.9);
      onda.scale.setScalar(1 + qd * 1.6);
      onda.material.opacity = (1 - qd) * 0.8;
      if (qd >= 1) ondaT = -1;
    }
    renderer.render(cena, camera);
    if (!reduz) gov.quadro(agora);
  }
  function laco(agora) { raf = requestAnimationFrame(laco); desenhar(agora); }
  let ativo = false;
  const vis = { hero: true, fases: false };
  function avaliar() {
    const deve = vis.hero || vis.fases;
    if (deve === ativo) return;
    ativo = deve;
    if (ativo) { antes = 0; if (!reduz) raf = requestAnimationFrame(laco); else desenhar(performance.now()); }
    else { cancelAnimationFrame(raf); gov.pausar(); }
  }

  /* ---------- Preparar tudo antes de mostrar: imagem, fontes e shaders ---------- */
  const esperar = (pr, ms) => Promise.race([pr, new Promise((r) => setTimeout(r, ms))]);
  const imgCK = new Image();
  const imgPronta = new Promise((r) => { imgCK.onload = () => r(true); imgCK.onerror = () => r(false); });
  imgCK.src = new URL('../brand/ck-logo.svg', import.meta.url).href;
  const fontes = document.fonts ? document.fonts.load('700 54px "JetBrains Mono"') : Promise.resolve();
  esperar(Promise.all([imgPronta, fontes]), 1500).then(() => {
    desenharSelo(imgCK.complete && imgCK.naturalWidth ? imgCK : null);
    renderer.compile(cena, camera);
    desenhar(performance.now());
    quandoVisivel(document.querySelector('.hero'), (v) => { vis.hero = v; avaliar(); }, '80px');
    quandoVisivel(secFases, (v) => { vis.fases = v; avaliar(); }, '80px');
    if (reduz) {
      addEventListener('scroll', () => { if (ativo) desenhar(performance.now()); }, { passive: true });
    }
  });
}
