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
- **IA opcional, com a sua chave.** Anthropic, OpenAI, Gemini e OpenRouter atrás de uma camada única. Sem provedor configurado, todo o fluxo funciona com o motor local determinístico. Em caso de falha da IA, o motor local assume (configurável) e o usuário é avisado.
- **Modo TCC e custo zero.** Na criação do projeto, ou na aba Tipo de projeto da visão geral, escolha entre produto real e TCC / acadêmico e marque Custo zero. A descoberta pula o modelo de negócio e pergunta sobre banca, prazo e equipe; a arquitetura recomenda só planos gratuitos sem cartão de crédito (GitHub Pages, Vercel, Netlify, Render, Neon, Supabase) e simula ou usa em modo de teste pagamento, WhatsApp e outros serviços pagos; riscos, roadmap, requisitos, auditoria, documentos e prompts para o agente levam o perfil junto.
- **Cadastro rápido e aceitar todos.** Novos itens são criados num modal na própria tela, com "Salvar e criar outro" e Ctrl + Enter. Cada lista tem "Aprovar todos" e a barra do projeto tem "Aceitar todos", que aprova de uma vez rascunhos, sugestões, conhecimento a validar e decisões propostas, com escolha por grupo. Descartados e tópicos a definir não mudam.
- **Backup.** Exporta todos os projetos, versões, identidades, arquivos e preferências num único JSON e importa em qualquer navegador.

## Como funciona no GitHub Pages

O Product Maker é um site 100% estático. Não existe servidor, banco remoto nem login:

- **Dados no navegador.** Projetos, versões, arquivos e preferências ficam no IndexedDB do navegador de quem usa. Cada navegador tem o seu próprio espaço; nada é enviado para o GitHub nem para outro servidor.
- **Backup é responsabilidade de quem usa.** Limpar os dados do site apaga os projetos. Em Configurações > Perfil e dados há exportação e importação de backup, pedido de armazenamento persistente e a opção de apagar tudo.
- **Chave de IA própria.** Cada pessoa cadastra a sua chave em Configurações > Inteligência artificial. A chave fica criptografada no IndexedDB com uma chave AES-GCM não exportável do próprio navegador e só é enviada diretamente ao provedor escolhido. Nenhuma chave existe no código, no build ou no repositório, e o backup nunca inclui chaves.
- **Página inicial e app.** O endereço raiz abre a página inicial (`public/index.html`, com os arquivos em `public/inicio`), estática e copiada para o `dist` sem passar pelo bundler. O app fica em `app.html`.
- **Rotas com `#`.** O app usa rotas no fragmento da URL (`app.html#/projetos/...`), então atualizar a página ou abrir um link direto funciona sem configuração extra no Pages. Links antigos no formato `/#/projetos/...` são encaminhados para `app.html`.

## Como rodar localmente

```bash
npm install
```

```bash
npm run dev
```

Abre em `http://localhost:5173` (página inicial); o app fica em `http://localhost:5173/app.html`. Para conferir o build de produção:

```bash
npm run build
```

```bash
npm run preview
```

## Publicação no GitHub Pages

O workflow `.github/workflows/pages.yml` verifica tipos, roda os testes, constrói e publica a pasta `dist` a cada push em `main` ou na branch de desenvolvimento. Para ativar uma única vez:

1. No repositório, abra Settings > Pages.
2. Em "Build and deployment", escolha **GitHub Actions** como fonte.
3. Rode o workflow (push ou "Run workflow" na aba Actions).

O site fica em `https://<usuario>.github.io/<repositorio>/`. O build usa caminhos relativos, então funciona com qualquer nome de repositório.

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

- `tests/unit`: modo TCC e custo zero, aceitar todos, motor de descoberta, léxico, consolidação, geradores, dependências circulares, proteção de aprovados, diff, auditoria, documentos, prompts de entrega, padrões e identidade.
- `tests/integration`: núcleo local completo sobre IndexedDB (simulado com `fake-indexeddb`): perfil local, concorrência por revisão entre abas, motivo obrigatório para aprovados, descoberta, geradores, validação, versões e restauração, documentos, exportação ZIP, JSON e Markdown, uploads (tipo real, SVG com script), backup e importação, apagar dados, e IA simulada (sucesso, sugestões não aprovadas, fallback local, falha sem fallback, chave cifrada e fora do backup).
- `tests/e2e/run.mjs`: serve o `dist` num subcaminho igual ao do GitHub Pages e percorre no Chromium o painel, o assistente, a descoberta, os geradores, o diagrama ER, a identidade, a validação, o download do ZIP, o histórico, a criação em modal, o aceitar todos, um projeto TCC com custo zero, a persistência após recarregar, o backup e o layout móvel. Falha em qualquer erro de console, resposta 404 ou requisição externa inesperada. Defina `E2E_SHOTS=pasta` para salvar capturas.

## Marca CK

Os materiais oficiais (logo Totem, ícones, vinheta, emblema 3D e fontes) vêm do site do CK Group e ficam em `public/brand` e `public/fonts`. Para atualizar a partir de um clone do repositório `ck-group` ao lado deste:

```bash
npm run brand:sync
```

Variações de logotipo que não existem oficialmente (monocromática, clara, escura) não foram criadas: podem ser importadas em Configurações > Marca e vinheta, assim como uma vinheta personalizada.

## Estrutura

```
src/
  shared/    domínio: esquema, metodologia, descoberta, engenharia, auditoria, documentos, entrega, identidade, padrões
  core/      núcleo local que roda no navegador: IndexedDB, rotas internas, projetos, versões, arquivos, backup, cofre de chaves, camada de IA e agentes
  client/    React: páginas, workspace do projeto (13 seções), componentes, marca CK
tests/       unit, integration, e2e
scripts/     sincronização da marca
docs/        arquitetura e decisões
```

Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) e [docs/DECISIONS.md](docs/DECISIONS.md).
