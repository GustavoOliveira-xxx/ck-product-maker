# CK Product Maker

Plataforma do CK Group que transforma uma ideia em um projeto completamente especificado e pronto para ser implementado por agentes de IA como o Claude Code.

O Product Maker conduz uma descoberta conversacional, organiza o conhecimento pelo **CK Product Engineering Framework** (10 fases), gera a documentação técnica, cuida da identidade visual e entrega um pacote com instruções, prompts e tarefas para agentes de desenvolvimento e de design.

## O que ele faz

- **Descoberta contextual.** Cada resposta gera a próxima pergunta, registra conhecimento, detecta lacunas, contradições e riscos e sugere funcionalidades. Respostas livres sempre; opções são apenas atalhos. Tópicos podem ser pulados e revisitados.
- **Status do conhecimento.** Confirmado, sugerido pela IA, pendente, descartado e exige validação. Nada sugerido é aprovado sozinho.
- **Framework de 10 fases.** Concepção, descoberta e requisitos, escopo, arquitetura, modelagem, UX/UI, regras e fluxos, planejamento, validação e pacote final, com progresso por fase.
- **Geradores.** Consolidação da descoberta, arquitetura com stack justificada, modelo de dados com diagrama ER e SQL inicial, telas e diretrizes de UX, fluxos, regras e máquinas de estado, critérios de aceite, roadmap com épicos, histórias e tarefas, auditoria de prontidão.
- **Identity Studio.** Identidade própria, identidade CK ou proposta gerada; paleta, tipografia, estilo, regras, pré-visualização ao vivo, verificação de contraste WCAG, logotipos e referências enviados pelo usuário, fichas técnicas de personagens e mascotes. O Product Maker não gera imagens: ele produz briefings e prompts para ferramentas especializadas.
- **AI Delivery Center.** 19 documentos (01-project-vision.md a 10-validation-report.md, VISUAL_IDENTITY_BRIEF.md, VISUAL_DESIGN_AI_PROMPT.md, design-tokens.json, CLAUDE.md, AGENTS.md, IMPLEMENTATION_GUIDE.md, TASKS.md, prompt de desenvolvimento e README), prompts para Claude Code, Codex, agentes genéricos, IA de design e IA de imagem, edição manual com comparação e revisão por IA com proposta antes de aplicar. Exportação em ZIP, JSON e Markdown.
- **Proteção e histórico.** Cada salvamento gera uma versão com autor, seções alteradas e motivo. Alterar algo aprovado exige motivo. Restaurar cria uma nova versão; nada é apagado. Comparação entre versões por documento.
- **IA opcional.** Anthropic, OpenAI, Gemini e OpenRouter atrás de uma camada única. Sem provedor configurado, todo o fluxo funciona com o motor local determinístico. Em caso de falha da IA, o motor local assume (configurável) e o usuário é avisado.

## Requisitos

- Node.js 22.13 ou superior (usa `node:sqlite`).
- Opcional: PostgreSQL 14+ via `DATABASE_URL`. Sem ele, os dados ficam em SQLite local.

## Como rodar

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run dev
```

O cliente abre em `http://localhost:5173` e a API roda em `http://localhost:8787`. A primeira conta criada é a de administrador.

Produção local:

```bash
npm run build
```

```bash
npm start
```

## Variáveis de ambiente

| Variável | Uso |
| --- | --- |
| `PORT`, `HOST` | Porta e interface do servidor (padrão 8787 e 0.0.0.0). |
| `DATABASE_URL` | PostgreSQL. Vazio usa SQLite em `SQLITE_PATH`. |
| `SQLITE_PATH` | Arquivo SQLite (padrão `./data/product-maker.db`). |
| `APP_SECRET` | Segredo para criptografar chaves de IA. Obrigatório em produção; em desenvolvimento é gerado em `data/.secret`. |
| `COOKIE_SECURE` | `true` em produção com HTTPS. |
| `ALLOW_REGISTRATION` | `first-user` (padrão: só a primeira conta se cadastra), `open` ou `closed`. |
| `MAX_UPLOAD_MB` | Limite de upload de imagens (padrão 10). |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` | Opcionais. Disponibilizam provedores para todos os usuários sem expor a chave. |
| `ANTHROPIC_MODEL`, `OPENAI_MODEL`, `GEMINI_MODEL`, `OPENROUTER_MODEL` | Opcionais. Modelo usado com a chave de ambiente correspondente. OpenAI só é ativada com `OPENAI_MODEL` definido. |

Chaves de IA nunca vão para o navegador nem para o repositório. Chaves cadastradas pela interface ficam criptografadas (AES-256-GCM) no banco e as respostas da API mostram apenas um prefixo mascarado.

## Testes

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run build && npm run e2e
```

- `tests/unit`: motor de descoberta, léxico, consolidação, geradores, dependências circulares, proteção de aprovados, diff, auditoria, documentos, prompts de entrega, padrões e identidade.
- `tests/integration`: API completa com banco em memória: autenticação, CSRF, isolamento entre usuários, concorrência por revisão, motivo obrigatório para aprovados, descoberta, geradores, validação, versões e restauração, documentos, exportação ZIP, uploads (tipo real, SVG com script, isolamento) e IA simulada (sucesso, sugestões não aprovadas, fallback local, falha sem fallback, chave nunca devolvida).
- `tests/e2e/run.mjs`: navegador real (Playwright) percorrendo cadastro, assistente, descoberta, geradores, diagrama ER, identidade, validação, download do ZIP, histórico e layout móvel, falhando em qualquer erro de console. Defina `E2E_SHOTS=pasta` para salvar capturas.

Para rodar os testes de integração contra PostgreSQL, defina `TEST_DATABASE_URL` (o esquema `public` desse banco é recriado).

## Marca CK

Os materiais oficiais (logo Totem, ícones, vinheta, emblema 3D e fontes) vêm do site do CK Group e ficam em `public/brand` e `public/fonts`. Para atualizar a partir de um clone do repositório `ck-group` ao lado deste:

```bash
npm run brand:sync
```

Variações de logotipo que não existem oficialmente (monocromática, clara, escura) não foram criadas: o administrador pode importá-las em Configurações > Marca CK, assim como uma vinheta personalizada.

## Estrutura

```
src/
  shared/    domínio usado por cliente e servidor: esquema, metodologia, descoberta, engenharia, auditoria, documentos, entrega, identidade, padrões
  server/    Fastify: rotas, serviços, banco (SQLite ou PostgreSQL), autenticação, cofre de chaves, camada de IA e agentes
  client/    React: páginas, workspace do projeto (13 seções), componentes, marca CK
tests/       unit, integration, e2e
scripts/     dev, build do servidor e sincronização da marca
docs/        arquitetura e decisões
```

Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) e [docs/DECISIONS.md](docs/DECISIONS.md).

## Deploy

`render.yaml` descreve um serviço web Node com PostgreSQL gerenciado no Render. Qualquer plataforma que rode Node 22 serve: `npm ci && npm run build` para construir e `npm start` para iniciar, com `APP_SECRET`, `DATABASE_URL` e `COOKIE_SECURE=true` definidos.
