import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, dirname, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dist = join(root, "dist");
const shots = process.env.E2E_SHOTS || "";
const prefix = "/ck-product-maker/";

if (!existsSync(join(dist, "index.html"))) {
  console.error("Execute npm run build antes do e2e.");
  process.exit(1);
}

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (!url.pathname.startsWith(prefix)) {
    res.writeHead(404).end("not found");
    return;
  }
  const rel = normalize(decodeURIComponent(url.pathname.slice(prefix.length)) || "index.html").replace(/^(\.\.[/\\])+/, "");
  const file = join(dist, rel);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404).end("not found");
    return;
  }
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}${prefix}`;
const app = `${base}app.html`;
const at = (path) => `${app}#${path}`;

const steps = [];
async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    steps.push(`ok   ${name} (${Date.now() - t} ms)`);
  } catch (e) {
    steps.push(`FAIL ${name}: ${e.message}`);
    throw e;
  }
}

function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

let browser;
let failed = false;
try {
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => sessionStorage.setItem("ckpm:vinheta:sessao", "1"));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  page.on("request", (r) => { if (!r.url().startsWith(base) && !/^(blob|data):/.test(r.url()) && !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(r.url())) errors.push(`requisição externa: ${r.url()}`); });
  const shot = async (n) => { if (shots) await page.screenshot({ path: join(shots, `${n}.png`) }); };
  const confirmIfAsked = async () => {
    const c = page.getByRole("button", { name: "Continuar" });
    if (await c.count()) await c.click();
  };
  let projectUrl = "";
  let tccUrl = "";

  await step("página inicial leva ao app", async () => {
    await page.goto(base);
    await page.locator("#heroTitulo").waitFor({ timeout: 15000 });
    const comecar = page.locator(".hero .btn-roxo");
    expect((await comecar.getAttribute("href")) === "app.html#/novo", "Começar um projeto deveria abrir app.html#/novo");
    await page.goto(`${base}#/projetos`);
    await page.waitForURL(/app\.html#\/projetos$/, { timeout: 10000 });
  });

  await step("abre direto no painel, sem login", async () => {
    await page.goto(app);
    await page.getByRole("heading", { name: /Especifique antes de/ }).waitFor({ timeout: 15000 });
    expect(!(await page.getByLabel("Senha").count()), "tela de login não deveria existir");
    await shot("01-dashboard");
  });

  await step("novo projeto pelo assistente", async () => {
    await page.goto(at("/novo"));
    await page.getByPlaceholder(/Agenda Clínica/).fill("Escola Digital");
    await page.getByPlaceholder(/pequenas clínicas/).fill("Sistema web para escolas gerenciarem matrículas, notas e frequência. Cada escola terá seus próprios dados.");
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: /Avançar/ }).click();
    await page.getByRole("button", { name: /Criar e iniciar descoberta/ }).click();
    await page.waitForURL(/\/descoberta$/, { timeout: 15000 });
    projectUrl = page.url().replace(/\/descoberta$/, "");
    await page.getByLabel("Sua resposta").waitFor();
  });

  await step("conversa de descoberta", async () => {
    const before = await page.locator('[aria-live="polite"] .whitespace-pre-wrap').count();
    await page.getByLabel("Sua resposta").fill("Diretores, secretaria, professores e pais.");
    await page.getByRole("button", { name: "Enviar resposta" }).click();
    await page.waitForFunction((n) => document.querySelectorAll('[aria-live="polite"] .whitespace-pre-wrap').length >= n + 2, before, { timeout: 10000 });
    await shot("02-discovery");
  });

  await step("consolidação gera funcionalidades", async () => {
    await page.getByRole("button", { name: "Consolidar descoberta" }).click();
    await confirmIfAsked();
    await page.getByText(/Itens novos ficam como sugestão/).first().waitFor({ timeout: 10000 });
    await page.getByRole("link", { name: /Funcionalidades/ }).click();
    await page.getByText("Gerenciar matrículas").first().waitFor({ timeout: 10000 });
    await shot("03-features");
  });

  await step("aprovação de funcionalidade", async () => {
    await page.getByRole("button", { name: "Aprovar", exact: true }).first().click();
    await page.getByText("Salvo").first().waitFor({ timeout: 10000 });
  });

  await step("cria funcionalidades em modal, sem rolar a página", async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: "Adicionar funcionalidade" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await dialog.getByLabel("Nome", { exact: true }).fill("Emitir boletim escolar");
    await dialog.getByRole("button", { name: "Salvar e criar outro" }).click();
    await page.waitForFunction(() => { const d = document.querySelector('[role="dialog"]'); const i = d?.querySelector("input:not([type=checkbox])"); return d && i && i.value !== "Emitir boletim escolar"; }, null, { timeout: 10000 });
    await dialog.getByLabel("Nome", { exact: true }).fill("Exportar histórico do aluno");
    await shot("05-modal");
    await dialog.getByRole("button", { name: "Adicionar funcionalidade" }).click();
    await dialog.waitFor({ state: "detached", timeout: 10000 });
    await page.getByText("Emitir boletim escolar").first().waitFor({ timeout: 10000 });
    await page.getByText("Exportar histórico do aluno").first().waitFor({ timeout: 10000 });
  });

  for (const [path, label, check, tab] of [["arquitetura", "Propor arquitetura", /Monólito modular/], ["modelagem", "Propor modelo", /ENT-\d+/], ["ux", "Propor telas e diretrizes", /TEL-\d+/], ["regras", "Propor fluxos e regras", /FL-\d+/, "Fluxos"], ["planejamento", "Gerar roadmap", /EP-\d+/]]) {
    await step(`gerador: ${path}`, async () => {
      await page.goto(`${projectUrl}/${path}`);
      await page.getByRole("button", { name: label }).click();
      await confirmIfAsked();
      await page.getByText(/Itens novos ficam como sugestão/).first().waitFor({ timeout: 10000 });
      if (tab) await page.getByRole("tab", { name: new RegExp(`^${tab}`) }).click();
      await page.getByText(check).first().waitFor({ timeout: 10000 });
      await shot(`04-${path}`);
    });
  }

  await step("diagrama ER renderiza", async () => {
    await page.goto(`${projectUrl}/modelagem`);
    await page.getByRole("tab", { name: /Diagrama ER/ }).click();
    await page.locator(".mermaid-box svg").first().waitFor({ timeout: 20000 });
  });

  await step("identidade visual gerada", async () => {
    await page.goto(`${projectUrl}/identidade`);
    await page.getByRole("button", { name: /Gerar nova identidade/ }).click();
    await page.getByRole("button", { name: "Gerar identidade" }).click();
    await confirmIfAsked();
    await page.getByText(/Itens novos ficam como sugestão/).first().waitFor({ timeout: 10000 });
    await shot("05-identity");
  });

  await step("validação executada", async () => {
    await page.goto(`${projectUrl}/validacao`);
    await page.getByRole("button", { name: "Executar validação" }).click();
    await page.getByText(/apontamento\(s\)/).waitFor({ timeout: 10000 });
    await shot("06-validation");
  });

  await step("entrega: documento e download do ZIP", async () => {
    await page.goto(`${projectUrl}/entrega`);
    await page.getByText("project/01-project-vision.md").first().waitFor({ timeout: 10000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Baixar pacote ZIP/ }).click()]);
    expect(/\.zip$/.test(download.suggestedFilename()), `nome inesperado: ${download.suggestedFilename()}`);
    await page.getByRole("tab", { name: /Prompts por destino/ }).click();
    await page.getByText(/CLAUDE\.md/).first().waitFor({ timeout: 10000 });
    await shot("07-delivery");
  });

  await step("histórico e comparação", async () => {
    await page.goto(`${projectUrl}/historico`);
    await page.getByRole("button", { name: /Ver mudanças/ }).first().click();
    await page.getByText(/Seções alteradas/).waitFor({ timeout: 10000 });
    await shot("08-history");
  });

  await step("aceitar todos de uma vez", async () => {
    const open = page.getByRole("button", { name: /^Aceitar todos/ });
    await open.waitFor({ timeout: 10000 });
    await open.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Funcionalidades").waitFor();
    await shot("06-aceitar-todos");
    await dialog.getByRole("button", { name: /^Aceitar \d+/ }).click();
    await open.waitFor({ state: "detached", timeout: 10000 });
    await page.goto(`${projectUrl}/funcionalidades`);
    await page.getByText("Emitir boletim escolar").first().waitFor({ timeout: 10000 });
    expect(!(await page.getByRole("button", { name: /^Aprovar todos/ }).count()), "ainda há funcionalidades pendentes");
  });

  await step("projeto TCC com custo zero", async () => {
    await page.goto(at("/novo"));
    await page.getByPlaceholder(/Agenda Clínica/).fill("TCC Biblioteca");
    await page.getByPlaceholder(/pequenas clínicas/).fill("Meu TCC: sistema para a biblioteca da faculdade controlar empréstimos e avisar atrasos por e-mail.");
    await page.getByRole("button", { name: /Usar o modo TCC/ }).click();
    expect(await page.getByRole("checkbox", { name: /Custo zero/ }).isChecked(), "custo zero deveria vir marcado no TCC");
    await page.getByLabel("Curso").fill("Sistemas de Informação");
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: /Avançar/ }).click();
    await page.getByText(/TCC \/ acadêmico, custo zero/).waitFor();
    await page.getByRole("button", { name: /Criar e iniciar descoberta/ }).click();
    await page.waitForURL(/\/descoberta$/, { timeout: 15000 });
    const url = page.url().replace(/\/descoberta$/, "");
    tccUrl = url;
    await page.goto(`${url}/arquitetura`);
    await page.getByRole("button", { name: "Propor arquitetura" }).click();
    await confirmIfAsked();
    await page.getByText(/Itens novos ficam como sugestão/).first().waitFor({ timeout: 10000 });
    await page.getByRole("tab", { name: /^Stack/ }).click();
    await page.getByText(/GitHub Pages ou Vercel/).first().waitFor({ timeout: 10000 });
    await page.goto(url);
    await page.getByRole("tab", { name: "Tipo de projeto" }).click();
    await page.getByText(/Custo zero: usar apenas ferramentas/).first().waitFor({ timeout: 10000 });
    await shot("07-tcc");
  });

  await step("dados persistem após recarregar", async () => {
    await page.goto(at("/projetos"));
    await page.reload();
    await page.getByText("Escola Digital").first().waitFor({ timeout: 10000 });
  });

  await step("backup completo exportado", async () => {
    await page.goto(at("/configuracoes"));
    await page.getByRole("button", { name: "Exportar backup" }).waitFor({ timeout: 10000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar backup" }).click()]);
    expect(/^ck-product-maker-backup-.*\.json$/.test(download.suggestedFilename()), `nome inesperado: ${download.suggestedFilename()}`);
    const body = JSON.parse(readFileSync(await download.path(), "utf8"));
    expect(body.format === "ck-product-maker/backup" && body.projects.length === 2, "backup sem os projetos");
    await shot("09-backup");
  });

  await step("projeto com ideia longa em Markdown", async () => {
    const block = "## Visão de longo prazo\n\nTransformar a plataforma em uma experiência que acompanha o estudante em diferentes etapas da formação.\n\n**A escola ensina. A plataforma organiza, orienta e conecta.**\n\n";
    const idea = block.repeat(160);
    await page.goto(at("/novo"));
    await page.getByPlaceholder(/Agenda Clínica/).fill("Ideia Longa");
    await page.getByPlaceholder(/pequenas clínicas/).fill(idea);
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: /Avançar/ }).click();
    await page.getByRole("heading", { name: "Visão de longo prazo" }).first().waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: /Criar e iniciar descoberta/ }).click();
    await page.waitForURL(/\/descoberta$/, { timeout: 20000 });
    await page.getByLabel("Sua resposta").waitFor();
  });

  await step("layout móvel", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${projectUrl}/funcionalidades`);
    await page.getByText("Gerenciar matrículas").first().waitFor({ timeout: 10000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow <= 1, `rolagem horizontal de ${overflow}px no celular`);
    await shot("10-mobile");
    await page.goto(`${tccUrl}/requisitos`);
    await page.getByRole("button", { name: /^Aceitar \(\d+\)/ }).waitFor({ timeout: 10000 });
    const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow2 <= 1, `rolagem horizontal de ${overflow2}px no celular com o botão de aceitar`);
    await shot("11-mobile-aceitar");
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await step("sem erros no console", async () => {
    expect(errors.length === 0, errors.join(" | "));
  });
} catch (e) {
  failed = true;
} finally {
  await browser?.close();
  server.close();
  console.log(steps.join("\n"));
  console.log(failed ? "\nE2E falhou." : `\nE2E concluído: ${steps.length} etapas.`);
  process.exit(failed ? 1 : 0);
}
