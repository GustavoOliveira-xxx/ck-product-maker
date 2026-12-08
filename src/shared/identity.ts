import type { Color, Identity, ProjectSpec } from "./schema";
import { identitySchema } from "./schema";
import { normalizeText } from "./ids";

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
}

export function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const ll = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  const [r, g, b] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return Math.round(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)) * 100) / 100;
}

export function readableOn(bg: string): string {
  return contrastRatio(bg, "#ffffff") >= contrastRatio(bg, "#0a0a0a") ? "#ffffff" : "#0a0a0a";
}

const c = (name: string, hex: string, role: string): Color => ({ name, hex, role });

export function ckIdentity(): Identity {
  return identitySchema.parse({
    mode: "ck",
    visualName: "CK Group",
    concept: "Consciência que cria, Conhecimento que transforma. Uma marca de tecnologia criativa com atmosfera premium: base escura profunda, roxo luminoso e dourado como destaque, com acabamento de joalheria digital.",
    personality: ["Premium", "Tecnológica", "Criativa", "Confiante", "Consciente"],
    positioning: "Estúdio de tecnologia criativa que transforma conhecimento em produtos digitais com identidade, profundidade e propósito.",
    audience: "Pessoas e organizações que valorizam produtos digitais com propósito, qualidade visual e engenharia sólida.",
    graphicStyle: "Dark premium com elementos geométricos, objetos 3D metálicos (ouro polido e laca roxa), brilhos controlados e grades em perspectiva.",
    primary: [c("Roxo CK", "#a308c8", "Cor principal da marca, destaques e elementos de identidade"), c("Roxo profundo", "#640187", "Fundos de destaque e gradientes")],
    secondary: [c("Lilás", "#dc9df4", "Realces, links e texto de destaque sobre fundo escuro"), c("Roxo vivo", "#b210d6", "Brilhos e estados ativos")],
    accent: [c("Ouro CK", "#fccf02", "Ações primárias, números de destaque e foco"), c("Ouro profundo", "#daa602", "Espessura dos botões e sombras douradas"), c("Ouro claro", "#faf482", "Reflexos")],
    neutral: [c("Tinta", "#050407", "Fundo principal"), c("Noite", "#0b0711", "Superfícies"), c("Noite 2", "#120b1b", "Cartões"), c("Noite 3", "#1c1029", "Superfícies elevadas"), c("Texto", "#f3edf7", "Texto principal"), c("Texto secundário", "#b9aec6", "Texto de apoio")],
    semantic: [c("Sucesso", "#34d399", "Confirmações"), c("Aviso", "#fbbf24", "Alertas"), c("Erro", "#f87171", "Erros"), c("Informação", "#a78bfa", "Informações")],
    headingFont: "Space Grotesk",
    bodyFont: "Manrope",
    monoFont: "JetBrains Mono",
    typographyNotes: "Russo One é reservada à assinatura da marca (CK, CONSCIOUS KNOWLEDGE). Títulos em Space Grotesk 600 a 700 com tracking levemente negativo; textos em Manrope 400 a 600 com entrelinha generosa.",
    iconStyle: "Ícones lineares com traço de 1,7 px, cantos arredondados, monocromáticos herdando a cor do texto.",
    illustrationStyle: "Objetos 3D de relojoaria e joalheria (engrenagens, gemas facetadas, anéis orbitais) em ouro polido, laca roxa e tinta preta.",
    componentStyle: "Superfícies escuras com borda translúcida de 1 px, profundidade por sombra longa e brilhos em gradiente pintados uma única vez.",
    buttonStyle: "Botão primário dourado com espessura (sombra sólida inferior) que afunda ao clicar; secundário com contorno translúcido.",
    cardStyle: "Cartões em Noite 2 com raio de 22 px, borda rgba(255,255,255,0.09) e sombra 0 24px 50px -28px.",
    radius: 22,
    borderStyle: "1 px rgba(255,255,255,0.09); 1,5 px no foco com a cor de destaque.",
    shadowStyle: "Sombras longas e escuras; brilho dourado difuso sob ações primárias.",
    gradients: "Roxo para ouro em barras de progresso; clarões radiais roxos ao fundo.",
    textures: "Poeira de partículas douradas e faíscas discretas.",
    decorativeElements: "Grade em perspectiva no piso, anéis orbitais dourados, gemas facetadas flutuando, raios de luz.",
    motionStyle: "Movimentos com mola suave (cubic-bezier(0.22, 0.8, 0.2, 1)), apenas transform e opacity; nada pisca rápido; respeita reduzir movimento.",
    backgroundStyle: "Tinta profunda com aurora roxa, grade em perspectiva e partículas.",
    artDirection: "Joalheria digital: contraste alto entre metal polido e fundo escuro, luz que passa pelos objetos, composição com um herói central e respiro generoso.",
    logoRules: ["Usar somente os arquivos oficiais fornecidos (máscara roxa e dourada).", "Não recolorir, distorcer, rotacionar ou aplicar efeitos sobre a logo.", "Manter área de respiro mínima equivalente à altura dos olhos da máscara.", "Sobre fundos claros, usar a versão com contorno escuro."],
    mandatoryElements: ["Máscara CK oficial", "Contraste roxo e dourado", "Base escura"],
    forbiddenElements: ["Logotipos recriados ou redesenhados", "Paletas pastel ou neon aleatórias", "Gradientes arco-íris", "Sombras duras genéricas de template"],
    applicationExamples: ["Telas de abertura com a vinheta CK", "Cartões de produto com objeto 3D", "Botões dourados com espessura"],
    consistencyRules: ["Ouro é reservado para ações principais e números de destaque.", "No máximo um brilho intenso por área visível."],
    approved: false,
  });
}

interface Archetype {
  key: string;
  match: RegExp;
  hue: number;
  sat: number;
  dark: boolean;
  heading: string;
  body: string;
  radius: number;
  style: string;
  icon: string;
  illustration: string;
  motion: string;
  background: string;
  personality: string[];
}

const archetypes: Archetype[] = [
  { key: "kids", match: /crianca|infantil|ludic|divertid|amigavel|brincadeira|kids|alegre/, hue: 28, sat: 92, dark: false, heading: "Baloo 2", body: "Nunito", radius: 20, style: "Formas arredondadas, cores vivas e ilustrações com personagens amigáveis.", icon: "Ícones preenchidos, arredondados e com cantos suaves.", illustration: "Ilustrações planas com contornos grossos e personagens expressivos.", motion: "Animações elásticas e alegres, com retorno suave.", background: "Fundos claros com formas orgânicas e confetes discretos.", personality: ["Amigável", "Alegre", "Acolhedora", "Curiosa"] },
  { key: "finance", match: /financ|banco|seguro|confia|investimento|contab|credito/, hue: 220, sat: 70, dark: false, heading: "Sora", body: "Inter", radius: 10, style: "Minimalista, grid rigoroso, números em destaque e muita clareza.", icon: "Ícones lineares finos e geométricos.", illustration: "Gráficos abstratos e formas geométricas sóbrias.", motion: "Transições curtas e precisas, sem exageros.", background: "Fundo claro neutro com seções em cinza azulado.", personality: ["Confiável", "Precisa", "Transparente", "Segura"] },
  { key: "premium", match: /premium|luxo|sofistic|exclusiv|elegan|alto padrao/, hue: 275, sat: 60, dark: true, heading: "Playfair Display", body: "DM Sans", radius: 6, style: "Escuro, elegante, com dourado como destaque e muito respiro.", icon: "Ícones lineares finos com acabamento delicado.", illustration: "Fotografia de alto contraste e texturas metálicas.", motion: "Movimentos lentos e suaves, revelações graduais.", background: "Fundos escuros com brilho sutil e textura fina.", personality: ["Sofisticada", "Exclusiva", "Elegante", "Segura"] },
  { key: "health", match: /saude|clinica|cuidado|bem-estar|terapia|calm|medic|hospital/, hue: 172, sat: 55, dark: false, heading: "Outfit", body: "Inter", radius: 14, style: "Leve, limpo, com cores calmas e bastante espaço em branco.", icon: "Ícones lineares arredondados.", illustration: "Ilustrações suaves com formas orgânicas e pessoas diversas.", motion: "Transições lentas e tranquilizadoras.", background: "Fundos claros com gradientes suaves em verde água.", personality: ["Acolhedora", "Calma", "Confiável", "Humana"] },
  { key: "energy", match: /esporte|energia|ousad|fitness|academia|jovem|radical/, hue: 8, sat: 85, dark: true, heading: "Bebas Neue", body: "Inter", radius: 8, style: "Contraste forte, tipografia condensada e diagonais dinâmicas.", icon: "Ícones preenchidos e robustos.", illustration: "Fotografia em movimento com recortes gráficos.", motion: "Animações rápidas e enérgicas.", background: "Fundos escuros com faixas diagonais.", personality: ["Ousada", "Energética", "Motivadora", "Direta"] },
  { key: "nature", match: /natureza|sustent|ecolog|verde|organico|agro|campo/, hue: 135, sat: 40, dark: false, heading: "Fraunces", body: "Work Sans", radius: 16, style: "Tons terrosos, texturas naturais e formas orgânicas.", icon: "Ícones lineares com traço orgânico.", illustration: "Ilustrações com texturas de papel e elementos naturais.", motion: "Movimentos fluidos inspirados na natureza.", background: "Fundos creme com texturas sutis.", personality: ["Natural", "Responsável", "Calma", "Autêntica"] },
  { key: "tech", match: /tecnolog|futur|inova|digital|ia\b|inteligencia artificial|startup|dev/, hue: 258, sat: 85, dark: true, heading: "Space Grotesk", body: "Inter", radius: 12, style: "Dark mode, gradientes elétricos, grades e elementos geométricos.", icon: "Ícones lineares geométricos com traço médio.", illustration: "Composições 3D abstratas e linhas de dados.", motion: "Transições fluidas com brilho e profundidade.", background: "Fundo escuro com aurora e grade em perspectiva.", personality: ["Inovadora", "Precisa", "Visionária", "Confiante"] },
  { key: "education", match: /educa|escola|ensino|aprend|conhecimento|curso|aluno/, hue: 214, sat: 80, dark: false, heading: "Poppins", body: "Nunito Sans", radius: 14, style: "Claro, organizado, com cores primárias equilibradas e foco em legibilidade.", icon: "Ícones lineares amigáveis com detalhes preenchidos.", illustration: "Ilustrações planas de ambientes de estudo e personagens.", motion: "Transições claras que reforçam progresso e conquistas.", background: "Fundos claros com formas geométricas simples.", personality: ["Didática", "Encorajadora", "Organizada", "Acessível"] },
  { key: "corporate", match: /corporativ|empresa|gestao|erp|administr|b2b|profissional/, hue: 226, sat: 45, dark: false, heading: "IBM Plex Sans", body: "IBM Plex Sans", radius: 8, style: "Minimalista e corporativo, alta densidade de informação com hierarquia clara.", icon: "Ícones lineares neutros de 1,5 px.", illustration: "Diagramas e ícones grandes em vez de ilustrações.", motion: "Microinterações discretas e funcionais.", background: "Fundos neutros claros com divisores sutis.", personality: ["Profissional", "Eficiente", "Clara", "Estável"] },
];

export function generateIdentity(spec: ProjectSpec, hints: { personality?: string[]; preferredHue?: number | null; dark?: boolean | null } = {}): Identity {
  const text = normalizeText([spec.vision.name, spec.vision.productType, spec.vision.audience, spec.vision.solution, ...(hints.personality ?? []), ...spec.knowledge.filter((k) => k.dimension === "identity_direction").map((k) => k.statement)].join(" "));
  const scores = archetypes.map((a) => ({ a, score: (text.match(new RegExp(a.match.source, "g")) ?? []).length + (hints.personality ?? []).filter((p) => a.match.test(normalizeText(p))).length * 3 }));
  scores.sort((x, y) => y.score - x.score);
  const arch = scores[0].score > 0 ? scores[0].a : archetypes.find((a) => a.key === "tech")!;
  const hue = hints.preferredHue ?? arch.hue;
  const dark = hints.dark ?? arch.dark;
  const sat = arch.sat;
  const primary = [c("Primária", hslToHex(hue, sat, dark ? 60 : 45), "Ações principais e identidade"), c("Primária escura", hslToHex(hue, sat, dark ? 38 : 32), "Hover, gradientes e títulos de destaque")];
  const secondary = [c("Secundária", hslToHex(hue + 32, Math.max(35, sat - 15), dark ? 70 : 55), "Elementos de apoio e ilustrações"), c("Secundária suave", hslToHex(hue + 32, Math.max(30, sat - 30), dark ? 22 : 92), "Fundos de destaque")];
  const accent = [c("Destaque", hslToHex(hue + 180, Math.min(95, sat + 5), dark ? 62 : 52), "Chamadas de atenção pontuais"), c("Destaque claro", hslToHex(hue + 180, Math.min(95, sat), dark ? 78 : 88), "Selos e realces")];
  const neutral = dark
    ? [c("Fundo", hslToHex(hue, 25, 5), "Fundo principal"), c("Superfície", hslToHex(hue, 20, 9), "Cartões"), c("Superfície elevada", hslToHex(hue, 18, 14), "Modais e menus"), c("Borda", hslToHex(hue, 14, 22), "Divisores"), c("Texto", hslToHex(hue, 15, 95), "Texto principal"), c("Texto secundário", hslToHex(hue, 10, 68), "Texto de apoio")]
    : [c("Fundo", hslToHex(hue, 30, 98), "Fundo principal"), c("Superfície", "#ffffff", "Cartões"), c("Superfície alternativa", hslToHex(hue, 25, 95), "Seções"), c("Borda", hslToHex(hue, 15, 87), "Divisores"), c("Texto", hslToHex(hue, 30, 12), "Texto principal"), c("Texto secundário", hslToHex(hue, 12, 40), "Texto de apoio")];
  const semantic = [c("Sucesso", dark ? "#34d399" : "#15803d", "Confirmações"), c("Aviso", dark ? "#fbbf24" : "#b45309", "Alertas"), c("Erro", dark ? "#f87171" : "#b91c1c", "Erros"), c("Informação", dark ? "#60a5fa" : "#1d4ed8", "Informações")];
  const name = spec.vision.name || "Produto";
  return identitySchema.parse({
    mode: "generated",
    visualName: name,
    concept: `Identidade proposta para ${name}: ${arch.style.charAt(0).toLowerCase()}${arch.style.slice(1)} Pensada para ${spec.vision.audience || "o público do produto"}.`,
    personality: hints.personality?.length ? hints.personality : arch.personality,
    positioning: spec.vision.differentiators || spec.vision.mainGoal || "",
    audience: spec.vision.audience,
    graphicStyle: arch.style,
    primary,
    secondary,
    accent,
    neutral,
    semantic,
    headingFont: arch.heading,
    bodyFont: arch.body,
    monoFont: "JetBrains Mono",
    typographyNotes: `Títulos em ${arch.heading}, textos em ${arch.body}. Escala tipográfica 1,25 com base de 16 px.`,
    iconStyle: arch.icon,
    illustrationStyle: arch.illustration,
    componentStyle: `${dark ? "Superfícies escuras" : "Superfícies claras"} com raio de ${arch.radius} px e bordas de 1 px.`,
    buttonStyle: `Botão primário preenchido na cor primária com texto em ${readableOn(primary[0].hex)}; secundário com contorno; raio de ${arch.radius} px.`,
    cardStyle: `Cartões com raio de ${arch.radius} px, borda sutil e sombra suave em elevação.`,
    radius: arch.radius,
    borderStyle: "1 px na cor de borda; 2 px na cor primária quando focado.",
    shadowStyle: dark ? "Sombras escuras longas e brilho sutil na cor primária." : "Sombras suaves e difusas com leve tom da cor primária.",
    gradients: `Gradiente linear da primária para a secundária em destaques pontuais.`,
    textures: "Nenhuma textura obrigatória; usar com moderação.",
    decorativeElements: arch.key === "kids" ? "Formas orgânicas, estrelas e personagens." : "Formas geométricas simples alinhadas ao grid.",
    motionStyle: arch.motion,
    backgroundStyle: arch.background,
    artDirection: `${arch.style} Consistência acima de novidade: os mesmos tokens em todas as telas.`,
    logoRules: ["Usar o logotipo apenas a partir dos arquivos fornecidos.", "Não distorcer, rotacionar ou recolorir fora da paleta.", "Manter área de respiro mínima ao redor."],
    mandatoryElements: ["Paleta e tipografia definidas", "Contraste AA em textos"],
    forbiddenElements: ["Cores fora da paleta", "Mais de duas famílias tipográficas", "Efeitos que prejudiquem a legibilidade"],
    applicationExamples: ["Tela inicial", "Cartões de conteúdo", "Botões e formulários"],
    consistencyRules: ["A cor de destaque é usada em no máximo 10% da tela.", "Uma ação primária por contexto."],
    characters: spec.identity.characters,
    referenceAssetIds: spec.identity.referenceAssetIds,
    logoAssetIds: spec.identity.logoAssetIds,
    approved: false,
  });
}

export function designTokens(identity: Identity) {
  const pick = (list: Color[], i = 0, fallback = "#888888") => list[i]?.hex ?? fallback;
  const dark = contrastRatio(pick(identity.neutral, 0, "#ffffff"), "#000000") < 5;
  return {
    $schema: "https://design-tokens.github.io/community-group/format/",
    name: identity.visualName || "identity",
    mode: dark ? "dark" : "light",
    color: {
      primary: Object.fromEntries(identity.primary.map((x, i) => [i === 0 ? "base" : `variant-${i}`, { $value: x.hex, $description: x.role }])),
      secondary: Object.fromEntries(identity.secondary.map((x, i) => [i === 0 ? "base" : `variant-${i}`, { $value: x.hex, $description: x.role }])),
      accent: Object.fromEntries(identity.accent.map((x, i) => [i === 0 ? "base" : `variant-${i}`, { $value: x.hex, $description: x.role }])),
      neutral: Object.fromEntries(identity.neutral.map((x) => [normalizeText(x.name).replace(/[^a-z0-9]+/g, "-"), { $value: x.hex, $description: x.role }])),
      semantic: Object.fromEntries(identity.semantic.map((x) => [normalizeText(x.name).replace(/[^a-z0-9]+/g, "-"), { $value: x.hex, $description: x.role }])),
    },
    typography: {
      heading: { fontFamily: { $value: identity.headingFont || "system-ui" } },
      body: { fontFamily: { $value: identity.bodyFont || "system-ui" } },
      mono: { fontFamily: { $value: identity.monoFont || "monospace" } },
      scale: { $value: [12, 14, 16, 20, 25, 31, 39, 49] },
    },
    radius: { sm: { $value: `${Math.max(2, Math.round(identity.radius / 2))}px` }, md: { $value: `${identity.radius}px` }, lg: { $value: `${Math.round(identity.radius * 1.5)}px` }, pill: { $value: "999px" } },
    spacing: { $value: [4, 8, 12, 16, 24, 32, 48, 64] },
    shadow: { description: { $value: identity.shadowStyle } },
    motion: { easing: { $value: "cubic-bezier(0.22, 0.8, 0.2, 1)" }, duration: { fast: { $value: "150ms" }, base: { $value: "250ms" }, slow: { $value: "400ms" } }, description: { $value: identity.motionStyle } },
  };
}

export function identityContrastIssues(identity: Identity): string[] {
  const bg = identity.neutral[0]?.hex;
  const text = identity.neutral.find((x) => /texto/i.test(x.name) && !/secund/i.test(x.name))?.hex;
  const out: string[] = [];
  if (bg && text && contrastRatio(bg, text) < 4.5) out.push(`Contraste entre texto (${text}) e fundo (${bg}) é ${contrastRatio(bg, text)}:1, abaixo de 4,5:1.`);
  const p = identity.primary[0]?.hex;
  if (p && contrastRatio(p, readableOn(p)) < 4.5) out.push(`Texto sobre a cor primária (${p}) tem contraste ${contrastRatio(p, readableOn(p))}:1.`);
  return out;
}
