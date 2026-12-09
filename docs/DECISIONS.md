# Decisões técnicas

Registro das escolhas que moldam o CK Product Maker e o motivo de cada uma.

## D01. Somente GitHub Pages

O produto é um site estático, sem servidor próprio. Publicar é só fazer push: o GitHub Actions testa, constrói e publica. Não há custo de hospedagem, banco ou manutenção de infraestrutura.

## D02. Núcleo local com o mesmo contrato da API

A lógica que antes vivia num servidor virou `src/core`, que roda no navegador e responde aos mesmos caminhos `/api/...`. O cliente quase não mudou, e os testes de integração exercitam o mesmo contrato sem precisar de navegador.

## D03. Dados no IndexedDB, com backup

Sem servidor, os dados ficam no navegador de quem usa. IndexedDB suporta grandes volumes e arquivos binários. Como limpar o navegador apaga tudo, a tela de dados oferece exportação e importação de backup completo e pede armazenamento persistente ao navegador.

## D04. Sem login

Num app estático cada navegador já é um espaço isolado, então contas e senhas não protegeriam nada. Há apenas um perfil local com o nome que aparece como autor das versões.

## D05. Chave de IA própria, só no navegador

Cada pessoa cadastra a sua chave. Ela é cifrada com AES-GCM usando uma `CryptoKey` não exportável do próprio navegador e é enviada apenas ao provedor escolhido. Nenhuma chave existe no código, no build, no repositório ou no backup. Quem usar o produto sem chave tem o fluxo completo pelo motor local.

## D06. Funcionar sem IA

O motor local cobre descoberta, síntese, sugestões e todos os documentos. Quando a IA falha ou não está configurada, o sistema volta ao motor local e informa a origem do resultado.

## D07. Domínio compartilhado e puro

Metodologia, validação e geradores ficam em `src/shared`, sem dependência de ambiente. A pré-visualização e o arquivo exportado saem do mesmo código.

## D08. Especificação como documento versionado

O projeto inteiro é um `ProjectSpec` validado por Zod. Cada gravação cria uma versão imutável com o `spec` completo, o que torna comparação, restauração e exportação operações diretas.

## D09. Revisão otimista entre abas

Toda gravação informa a revisão de origem e passa por um bloqueio exclusivo (Web Locks API). Se outra aba salvou antes, a gravação é recusada com `revision_conflict` e o usuário recarrega, sem sobrescrever nada.

## D10. Proteção de itens aprovados

Alterar ou remover algo aprovado exige justificativa, registrada na versão. Propostas de IA nunca alteram itens aprovados diretamente.

## D11. Identificadores estáveis e legíveis

Requisitos, funcionalidades, entidades e tarefas usam prefixos (`RF-001`, `FT-001`, `ENT-01`, `T-001`) que nunca são reaproveitados, para que documentos e agentes possam referenciá-los entre versões.

## D12. HashRouter e caminhos relativos

O GitHub Pages não reescreve rotas de SPA. Com `HashRouter` e `base: "./"`, atualizar a página e abrir links diretos funciona em qualquer subcaminho, sem `404.html` nem configuração extra.

## D13. Identidade CK fiel à fonte oficial

Logo Totem, vinheta e paleta são sincronizados do site oficial da CK Group (`npm run brand:sync`). Variantes que a fonte não oferece não são inventadas; podem ser importadas nas configurações.

## D14. Recursos pesados sob demanda

Three.js, Mermaid, o emblema 3D e o SDK da Anthropic carregam apenas quando usados, e a vinheta respeita `prefers-reduced-motion`.

## D15. Testes sem servidor

Os testes de integração rodam o núcleo sobre `fake-indexeddb`. O E2E serve `dist` num subcaminho igual ao do Pages e falha com erro de console, resposta 404 ou requisição externa inesperada.

## D16. Perfil do projeto em vez de um template de TCC

TCC e custo zero são um perfil (`spec.profile`) que vale para qualquer template, e não um template à parte, porque um TCC pode ser de clínica, escola ou finanças. O perfil entra nos sinais da descoberta, nos geradores locais, na auditoria, nos documentos e no contexto enviado à IA. Como os geradores só preenchem campos vazios, mudar o perfil não sobrescreve o que já foi escrito; a visão geral avisa quando a arquitetura cita serviços que costumam ser pagos.

## D17. Aceitar todos com regra única

A regra de quais status podem ser aceitos fica em `src/shared/acceptance.ts` e é usada tanto pelo botão de cada lista quanto pelo botão geral. Conhecimento pendente (tópico a definir) não é confirmado em lote, porque confirmaria um "a definir". A aceitação passa pelo salvamento normal, então gera versão no histórico e pode ser restaurada.
