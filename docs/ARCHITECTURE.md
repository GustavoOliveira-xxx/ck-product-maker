# Arquitetura do CK Product Maker

## Visão geral

O CK Product Maker é um site estático publicado no GitHub Pages. Tudo roda no navegador: a interface React, o domínio da metodologia e um núcleo local que faz o papel que antes era de um servidor, guardando os dados no IndexedDB.

```
navegador
├── client (React 19, Tailwind v4, HashRouter)
│     └── lib/api.ts  ──chama──▶  core.handle(método, "/api/...", corpo)
├── core (núcleo local)
│     ├── router: as mesmas rotas /api/... de antes, sem rede
│     ├── serviços: projetos, versões, atividade, arquivos, motor, backup
│     ├── vault: AES-GCM com chave não exportável do navegador
│     └── IA: Anthropic, OpenAI, Gemini, OpenRouter (opcional, chave própria)
├── shared (domínio puro)
└── IndexedDB "ck-product-maker"
```

O cliente continua falando "HTTP" com caminhos `/api/...`, mas `lib/api.ts` entrega cada chamada ao roteador interno do núcleo em vez de usar `fetch`. Assim as telas não precisaram mudar e o contrato fica testável fora do navegador.

## Camadas

### `src/shared`

| Módulo | Responsabilidade |
| --- | --- |
| `schema.ts` | Esquema Zod do `ProjectSpec`, a fonte única da verdade de um projeto. |
| `methodology.ts` | As 10 fases do CK Product Engineering Framework e seus entregáveis. |
| `discovery/` | Dimensões, léxico e motor da descoberta conversacional local. |
| `engineering.ts` | Síntese da descoberta em requisitos, funcionalidades, módulos e plano. |
| `audit.ts`, `progress.ts` | Validação, pendências críticas e prontidão por fase. |
| `protection.ts` | Detecção de alterações em itens aprovados. |
| `docs/` | Geradores de todos os documentos Markdown, diagramas Mermaid e DDL. |
| `delivery.ts` | Montagem do pacote para agentes (CLAUDE.md, AGENTS.md, guias e prompts). |
| `identity.ts` | Identidade visual, contraste e geração de paletas. |
| `diff.ts`, `ids.ts`, `patterns.ts`, `templates.ts`, `search.ts` | Utilitários de domínio. |

### `src/core`

* `db.ts` abre o IndexedDB e expõe tabelas simples (`get`, `all`, `where`, `put`, `delete`). `exclusive()` serializa gravações com a Web Locks API, inclusive entre abas.
* `router.ts` casa método e caminho com parâmetros (`/api/projects/:id`) e repassa corpo e query.
* `routes/` reúne projetos, biblioteca e configurações, arquivos, IA e dados (perfil, backup, importação, apagar tudo).
* `services/projects.ts` grava o `spec`, cria versões imutáveis, aplica a revisão otimista e recusa alterações silenciosas em itens aprovados.
* `services/assets.ts` valida o tipo real pelo conteúdo, recusa SVG com scripts e guarda metadados e bytes em tabelas separadas; a interface recebe URLs `blob:` criadas sob demanda.
* `services/engine.ts` decide entre motor local e IA (`auto`, `local`, `ai`) e recorre ao motor local quando a IA falha ou não está configurada.
* `vault.ts` cifra as chaves de IA com AES-GCM usando uma `CryptoKey` não exportável gravada no próprio IndexedDB.
* `ai/` implementa os provedores com chamadas diretas do navegador. O SDK da Anthropic é carregado apenas quando usado.

### `src/client`

* `lib/api.ts` abre o núcleo uma vez, converte erros em `ApiError` e transforma respostas de arquivo em downloads.
* `lib/app-state.tsx` mantém o perfil local, as configurações e a marca.
* `project/ProjectContext.tsx` faz salvamento automático com revisão otimista, trata conflitos (`revision_conflict`) e pede justificativa quando um item aprovado seria alterado (`approval_reason_required`).
* `project/sections/` contém as 13 seções do espaço de trabalho.
* `components/brand` concentra logo Totem, vinheta, emblema 3D (sob demanda) e fundos. Os arquivos públicos são referenciados com `import.meta.env.BASE_URL`, que é relativo (`./`).

## Armazenamento

| Tabela | Conteúdo |
| --- | --- |
| `projects` | Metadados, status, progresso, revisão e o `spec` atual. |
| `versions` | Versões imutáveis com resumo, seções, motivo, autor e `spec` completo. Índice por projeto. |
| `activity` | Linha do tempo de eventos. |
| `assets`, `assetData` | Metadados dos arquivos e seus bytes, separados para listar sem carregar conteúdo. |
| `identities` | Biblioteca de identidades visuais reutilizáveis. |
| `providers`, `aiLogs` | Provedores de IA (chave cifrada) e registro de uso. |
| `settings` | Preferências, perfil e marca. |
| `meta` | Chave do cofre (`CryptoKey` não exportável). |

## Fluxos principais

1. **Descoberta.** `discovery/start` cria a conversa; cada `discovery/answer` registra a resposta, extrai conhecimento e escolhe a próxima pergunta. `discovery/synthesize` consolida tudo no `spec`.
2. **Edição.** O cliente envia o `spec` completo via `PUT /spec` com `baseRevision`. O núcleo compara com a versão salva, recusa alterações silenciosas em itens aprovados e grava uma nova versão.
3. **Geração.** `generate/:kind` e `documents/:key/revise` usam o motor escolhido. Propostas de IA voltam como sugestão com diff e nunca sobrescrevem conteúdo aprovado sem confirmação.
4. **Entrega.** `documents` lista os arquivos gerados com sobrescritas manuais; `export?format=zip|json|md` produz o pacote final, baixado direto pelo navegador.
5. **Histórico.** `versions`, `compare` e `versions/:v/restore` comparam qualquer par de versões e restauram com motivo obrigatório.
6. **Backup.** `data/export` gera um JSON com projetos, versões, atividade, identidades, preferências e arquivos em base64. `data/import` mescla por identificador. Chaves de IA ficam de fora.

## Segurança

* Não há chaves no código, no build nem no repositório. Cada pessoa usa a própria chave, guardada cifrada só no seu navegador e enviada apenas ao provedor escolhido.
* Uploads têm tipo conferido pelo conteúdo e tamanho limitado; SVG com scripts ou elementos ativos é recusado.
* Markdown renderizado passa por DOMPurify.
* Gravações concorrentes entre abas são serializadas e verificadas pela revisão.

## Publicação

`.github/workflows/pages.yml` instala dependências, verifica tipos, roda os testes, executa `vite build` e publica `dist` com `actions/deploy-pages`. O build usa `base: "./"` e `HashRouter`, então funciona em qualquer subcaminho e com links diretos.

## Testes

* `tests/unit`: descoberta, engenharia, proteção, diff e auditoria de documentos.
* `tests/integration`: o núcleo completo sobre `fake-indexeddb`, incluindo versões, entrega, arquivos, backup e IA simulada.
* `tests/e2e/run.mjs`: serve `dist` num subcaminho como o do Pages e percorre a aplicação no Chromium.
