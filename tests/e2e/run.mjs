import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const shots = process.env.E2E_SHOTS || "";
const port = 18000 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${port}`;
const dir = mkdtempSync(join(tmpdir(), "ckpm-e2e-"));

if (!existsSync(join(root, "dist-server", "index.mjs"))) {
  console.error("Execute npm run build antes do e2e.");
  process.exit(1);
}

const env = { ...process.env, NODE_ENV: "production", PORT: String(port), HOST: "127.0.0.1", SQLITE_PATH: join(dir, "e2e.db"), APP_SECRET: "e2e-secret-0123456789-abcdef", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "", GEMINI_API_KEY: "", OPENROUTER_API_KEY: "", DATABASE_URL: "" };
const server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", join(root, "dist-server", "index.mjs")], { env, stdio: ["ignore", "ignore", "inherit"] });

async function waitHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("servidor não respondeu");
}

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
  await waitHealth();
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => sessionStorage.setItem("ckpm:vinheta:sessao", "1"));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const shot = async (n) => { if (shots) await page.screenshot({ path: join(shots, `${n}.png`) }); };
  const confirmIfAsked = async () => {
    const c = page.getByRole("button", { name: "Continuar" });
    if (await c.count()) await c.click();
  };
  let projectUrl = "";

  await step("cadastro do administrador", async () => {
    await page.goto(base + "/");
    await page.getByLabel("Nome").fill("Admin E2E");
    await page.getByLabel("E-mail").fill("admin@example.com");
    await page.getByLabel("Senha").fill("senha-forte-123");
    await page.getByRole("button", { name: /Criar administrador/ }).click();
    await page.getByRole("heading", { name: /Especifique antes de/ }).waitFor({ timeout: 15000 });
    await shot("01-dashboard");
  });

  await step("novo projeto pelo assistente", async () => {
    await page.goto(base + "/novo");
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
    await page.getByRole("button", { name: "Aprovar" }).first().click();
    await page.getByText("Salvo").first().waitFor({ timeout: 10000 });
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

  await step("layout móvel", async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await m.addCookies(await ctx.cookies());
    await m.addInitScript(() => sessionStorage.setItem("ckpm:vinheta:sessao", "1"));
    const mp = await m.newPage();
    await mp.goto(`${projectUrl}/funcionalidades`);
    await mp.getByText("Gerenciar matrículas").first().waitFor({ timeout: 10000 });
    const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow <= 1, `rolagem horizontal de ${overflow}px no celular`);
    if (shots) await mp.screenshot({ path: join(shots, "09-mobile.png") });
    await m.close();
  });

  await step("sem erros no console", async () => {
    expect(errors.length === 0, errors.join(" | "));
  });
} catch (e) {
  failed = true;
} finally {
  await browser?.close();
  server.kill();
  rmSync(dir, { recursive: true, force: true });
  console.log(steps.join("\n"));
  console.log(failed ? "\nE2E falhou." : `\nE2E concluído: ${steps.length} etapas.`);
  process.exit(failed ? 1 : 0);
}
