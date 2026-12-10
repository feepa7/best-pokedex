# BEST Pokédex — interface

Frontend estático em HTML, CSS e JavaScript. Publicação pelo GitHub Pages a partir de `main /docs`.

## O que já está configurado

- URL pública do Supabase e publishable key em `docs/config.js`.
- Login com e-mail e senha de usuário criado no Supabase Auth.
- Leitura de `public.pokedex_entries`, respeitando as políticas de RLS do banco.
- Busca por nome ou ID na coleção e ordenação numérica por ID, peso ou altura. Empates por ID crescente.
- Peso e altura exibidos com três casas decimais.
- Geração e cópia da chave individual pela função `pokedex-api-key`.
- Chave individual somente em memória e no campo visível: removida ao sair, trocar de conta ou recarregar.
- Endpoint receptor exibido para copiar e usar no Tray.
- Imagens opcionais do repositório público PokeAPI/sprites, com identificação por ID caso a imagem não carregue.

## Dependências de infraestrutura

As tabelas `pokedex_entries` e `integration_keys` e as duas funções foram criadas manualmente no Supabase durante a preparação. A presença da interface no GitHub não publica nem altera essas funções ou tabelas.

`pokedex-api-key` recebe a sessão do usuário em Authorization. `pokedex-receiver` recebe a chave individual no header X-API-Key e deve ter Verify JWT desativado; a autenticação é feita dentro do código do receptor.

Não incluir senhas, chaves secretas do projeto, tokens de usuário ou chaves individuais no repositório.

## Publicar

1. Revisar e incorporar a branch da interface em `main`.
2. Abrir Settings → Pages no repositório.
3. Em Source, selecionar Deploy from a branch.
4. Selecionar `main` e `/docs`; clicar em Save.
5. Aguardar a publicação. A URL esperada é https://feepa7.github.io/best-pokedex/.

## Validação com a conta do facilitador

1. Entrar com o usuário já criado em Authentication → Users.
2. Verificar que a coleção vazia é exibida sem erro.
3. Gerar uma chave e copiá-la. Não enviar essa credencial no chat.
4. Fazer POST no receptor com X-API-Key e Content-Type: application/json, enviando um Pokémon.
5. Conferir HTTP 201 / status created. Atualizar a coleção e conferir os cinco campos.
6. Repetir a chamada e conferir HTTP 200 / status ignored, sem alteração do registro anterior.
7. Validar com um segundo usuário que a coleção e a chave são independentes.
8. Gerar outra chave e conferir que a antiga recebe HTTP 401 no receptor.

As credenciais do facilitador não estão disponíveis no ambiente de desenvolvimento. Publicação das funções não comprova o fluxo completo: login, geração de chave, cadastro, duplicidade e isolamento precisam ser conferidos no ambiente real.

## Desenvolvimento local

Servir a pasta `docs` por um servidor HTTP local e abrir a URL fornecida pelo servidor. O navegador precisa acessar Supabase e esm.sh para carregar o cliente JavaScript; fontes Google e sprites são opcionais. Não abrir o HTML diretamente por file://, pois usa módulos JavaScript.

Após editar o frontend e antes de criar o commit, executar `node scripts/version-assets.cjs`. O script atualiza as URLs de CSS e módulos JavaScript com hashes de conteúdo, incluindo as dependências importadas, para evitar que a publicação nova carregue arquivos antigos do cache.

## Limites desta entrega

Esta entrega cobre somente a interface da aplicação receptora. Documentação OpenAPI, workflow do Tray, Postman, gabaritos e materiais da sessão continuam nas próximas etapas do planejamento.
