# Arquitetura do CK Product Maker

## Visão geral

O CK Product Maker é uma aplicação web única: um servidor Fastify serve a API em `/api` e, em produção, os arquivos estáticos do cliente React gerados pelo Vite. Todo o domínio (metodologia, descoberta, engenharia, validação e geração de documentos) vive em `src/shared` e é usado pelos dois lados, o que garante que o que o usuário vê na tela é exatamente o que será exportado.

```
navegador (React 19, Tailwind v4)
   │  cookie httpOnly + cabeçalho x-ckpm
   ▼
Fastify 5 (src/server)
   ├── rotas: auth, projects, assets, ai, library
   ├── serviços: projetos, versões, atividade, arquivos, motor
   ├── IA: Anthropic, OpenAI, Gemini, OpenRouter (opcional)
   └── banco: SQLite (node:sqlite) ou PostgreSQL (pg)
```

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

### `src/server`

* `app.ts` monta o Fastify com cookies, multipart, limite de taxa, cabeçalhos de segurança, verificação CSRF e tratamento de erros padronizado (`{ error: { code, message, details } }`).
* `config.ts` lê o ambiente e um `.env` local. Sem `APP_SECRET` em desenvolvimento, gera `data/.secret` com permissão 600.
* `db/` abstrai SQLite e PostgreSQL com a mesma interface (`get`, `all`, `run`, `tx`) e aplica migrações versionadas em `schema_migrations`.
* `crypto.ts` contém hash de senha (scrypt), tokens de sessão e o cofre AES-256-GCM das chaves de IA.
* `services/engine.ts` decide entre motor local e IA (`auto`, `local`, `ai`) e sempre recorre ao motor local quando a IA falha ou não está configurada.
* `ai/` implementa os provedores com uma interface única de chat, catálogo de modelos e teste de conexão, além dos agentes especializados por tarefa.

### `src/client`

* `lib/api.ts` encapsula `fetch` com o cabeçalho CSRF e erros tipados.
* `lib/app-state.tsx` mantém usuário, configurações e marca.
* `project/ProjectContext.tsx` carrega o projeto, faz salvamento automático com revisão otimista, trata conflitos (`409 revision_conflict`) e abre o pedido de justificativa quando um item aprovado seria alterado (`409 approval_reason_required`).
* `project/sections/` contém as 13 seções do espaço de trabalho.
* `components/brand` concentra logo Totem, vinheta, emblema 3D (carregado sob demanda) e fundos; `components/ui` traz o kit de componentes.

## Modelo de dados

| Tabela | Conteúdo |
| --- | --- |
| `users`, `sessions` | Contas, papéis (`admin`, `member`) e sessões com expiração. |
| `projects` | Metadados e o `spec` JSON atual com número de revisão. |
| `project_versions` | Versões imutáveis com resumo, motivo e autor. |
| `activity` | Linha do tempo de eventos por projeto. |
| `assets` | Imagens e vídeos enviados, guardados no banco (BLOB ou BYTEA) com tipo validado. |
| `ai_providers`, `settings`, `ai_logs` | Provedores por usuário (chave cifrada), preferências e registro de uso. |
| `identities` | Biblioteca de identidades visuais reutilizáveis. |

Toda consulta de projeto, arquivo, provedor e identidade filtra pelo dono, então um usuário nunca enxerga dados de outro.

## Fluxos principais

1. **Descoberta.** `discovery/start` cria a conversa; cada `discovery/answer` registra a resposta, extrai conhecimento e escolhe a próxima pergunta. `discovery/synthesize` consolida tudo no `spec`.
2. **Edição.** O cliente envia o `spec` completo via `PUT /spec` com `baseRevision`. O servidor compara com a versão salva, recusa alterações silenciosas em itens aprovados e grava uma nova versão.
3. **Geração.** `generate/:kind` e `documents/:key/revise` usam o motor escolhido. Propostas de IA voltam como sugestão com diff, nunca sobrescrevem conteúdo aprovado sem confirmação.
4. **Entrega.** `documents` lista os arquivos gerados com sobrescritas manuais; `export?format=zip|json|md` produz o pacote final com referências visuais.
5. **Histórico.** `versions`, `compare` e `versions/:v/restore` permitem comparar qualquer par de versões e restaurar com motivo obrigatório.

## Segurança

* Sessão em cookie `httpOnly`, `SameSite=Lax` e `Secure` em produção.
* Toda escrita exige o cabeçalho `x-ckpm: 1`, o que bloqueia formulários de outros sites.
* Limite de taxa global na API e limite reforçado em cadastro, login e troca de senha.
* Uploads aceitam apenas imagens (e vídeo para a vinheta), com tipo conferido pelo conteúdo e tamanho limitado por `MAX_UPLOAD_MB`. SVG é servido com política de conteúdo restritiva.
* Markdown renderizado passa por DOMPurify.
* Chaves de IA nunca chegam ao navegador; as respostas mostram apenas um prefixo mascarado, e os logs ocultam cookies, senhas e chaves.

## Testes

* `tests/unit`: descoberta, engenharia, proteção, diff e auditoria de documentos.
* `tests/integration`: API completa com banco temporário, incluindo autenticação, isolamento, versões, entrega, arquivos e IA simulada.
* `tests/e2e/run.mjs`: sobe o servidor construído e percorre a aplicação no Chromium, inclusive em tela de celular.
