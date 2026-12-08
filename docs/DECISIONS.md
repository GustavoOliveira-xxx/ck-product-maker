# Decisões técnicas

Registro das escolhas que moldam o CK Product Maker e o motivo de cada uma.

## D01. Uma aplicação, um processo

Cliente e API são servidos pelo mesmo processo Node. Isso elimina CORS, simplifica o cookie de sessão e permite publicar em qualquer plataforma com um único serviço.

## D02. Domínio compartilhado entre cliente e servidor

Metodologia, validação e geradores ficam em `src/shared`. A pré-visualização na tela e o arquivo exportado saem do mesmo código, então não existe divergência entre o que se revisa e o que se entrega.

## D03. Funcionar sem IA

O motor local cobre descoberta, síntese, sugestões e todos os documentos. A IA é uma camada opcional: quando falha ou não está configurada, o sistema volta ao motor local e informa a origem do resultado. Nenhum fluxo depende de uma chave.

## D04. Chaves de IA somente no servidor

As chaves vêm de variáveis de ambiente ou são cadastradas pela interface e guardadas cifradas com AES-256-GCM derivado de `APP_SECRET`. A API nunca devolve a chave, apenas um prefixo mascarado. O navegador só conhece identificadores de provedor.

## D05. SQLite por padrão, PostgreSQL em produção

`node:sqlite` dispensa dependências nativas e deixa o ambiente local pronto com `npm install`. Com `DATABASE_URL`, o mesmo código usa PostgreSQL. As migrações são escritas uma vez e adaptadas por dialeto.

## D06. Especificação como documento JSON versionado

O projeto inteiro é um `ProjectSpec` validado por Zod e salvo como JSON com número de revisão. Cada gravação cria uma versão imutável. Isso torna comparação, restauração e exportação operações diretas sobre o mesmo objeto.

## D07. Revisão otimista contra perda de trabalho

Toda gravação informa a revisão de origem. Se outra aba ou pessoa salvou antes, o servidor responde `409 revision_conflict` e o cliente oferece recarregar, sem sobrescrever nada.

## D08. Proteção de itens aprovados

Alterar ou remover algo marcado como aprovado exige justificativa. O servidor detecta as violações comparando o `spec` recebido com o salvo e responde `409 approval_reason_required`; o motivo fica registrado na versão. Propostas de IA nunca alteram itens aprovados diretamente.

## D09. Identificadores estáveis e legíveis

Requisitos, funcionalidades, entidades e tarefas usam prefixos (`RF-001`, `FT-001`, `ENT-01`, `T-001`) que nunca são reaproveitados. Os documentos e os agentes de IA podem referenciá-los com segurança entre versões.

## D10. Identidade CK fiel à fonte oficial

Logo Totem, vinheta e paleta são sincronizados do site oficial da CK Group (`npm run brand:sync`). Variantes que a fonte não oferece não são inventadas; podem ser importadas pela tela de configurações.

## D11. Recursos pesados sob demanda

Three.js, Mermaid e o emblema 3D carregam apenas quando usados, e a vinheta respeita `prefers-reduced-motion`. A primeira tela continua leve mesmo com a experiência visual completa.

## D12. Proteção CSRF por cabeçalho

Em vez de tokens por formulário, toda escrita na API exige `x-ckpm: 1`. Navegadores não permitem que outros sites enviem esse cabeçalho sem CORS, e a API não habilita CORS.

## D13. Arquivos no banco

Imagens enviadas ficam no próprio banco. Backups e isolamento por usuário vêm de graça, e o serviço não precisa de disco persistente nem de armazenamento externo.

## D14. Testes de ponta a ponta sem dependências extras

O teste E2E usa o Playwright já disponível, sobe o servidor construído com banco temporário e chaves de IA vazias, e verifica também ausência de erros no console e de rolagem horizontal no celular.
