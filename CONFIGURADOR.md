# Configurador de entrada — BEST Pokédex

## Preparar e publicar

1. No SQL Editor do projeto de treinamento, executar uma única vez o conteúdo de `supabase/migrations/202612100002_form_settings.sql`.
2. Incorporar os arquivos da interface na branch main. O Pages já configurado para main /docs publica as alterações.
3. Entrar na aplicação, abrir Configurações, adicionar componentes, definir seus tipos, nomes técnicos e opções.
4. Salvar a configuração. Ela fica vinculada ao usuário autenticado, com políticas de RLS para leitura, inclusão e alteração.

Se a tabela ainda não existir, a coleção continua disponível. O configurador mostra um aviso e um botão para tentar carregar novamente após a execução do SQL.

## O que está disponível

- Componentes genéricos de texto, número, lista de opções e texto informativo.
- Tipo do componente, rótulo, nome técnico, valor inicial, obrigatoriedade e opções de lista editáveis.
- Adição, remoção e ordenação por arrastar ou por setas; até 20 componentes como limite técnico desta versão.
- Configuração inicialmente vazia por participante, sem campos do case ou formulário de referência prontos.
- Endpoint URL HTTPS do webhook individual, salvo na configuração privada do participante.
- Token X-CSRF-TOKEN opcional, apenas em memória na sessão; não é salvo no banco nem enviado ao receptor da Pokédex.
- Prévia do JSON e retorno estruturado por item.

O nome técnico define a propriedade enviada ao endpoint. request_id é reservado. Componentes numéricos enviam números; textos permanecem como foram informados. Campos opcionais vazios são omitidos. Textos informativos aparecem como título e observação, preservam quebras de linha e não geram propriedades no JSON. Eles podem explicar separadores ou outras instruções definidas pelo participante.

Não há campos condicionais nesta versão: regras de obrigatoriedade que dependem de outros campos devem ser validadas na integração. Cada componente pode ter seu tipo alterado. Listas novas começam sem opções para que o participante as defina. Formulários já salvos continuam carregando e não são apagados.

A API Key e a URL da API receptora ficam em Configurações, junto do webhook e do construtor. A coleção oferece também ordenação Tipo A–Z / Z–A, comparando alfabeticamente o texto completo de tipos, incluindo combinações, com desempate por ID crescente. Essa ordenação visual não muda as regras de seleção da integração.

Editar um formulário não cria nem altera os Pokémon. Uma alteração de configuração precisa ser salva antes de permitir novo envio. Uma configuração carregada com erro não é substituída silenciosamente por um formulário vazio.

## Comunicação com o Tray

O navegador faz um POST diretamente à URL configurada, com Content-Type: application/json. Nenhum JWT, publishable key ou API Key da Pokédex é enviado ao webhook por esta funcionalidade. Só o token opcional é enviado como X-CSRF-TOKEN.

No Webhook Trigger:

1. Selecionar **Await workflow and respond**.
2. Nas propriedades avançadas, habilitar **Allow webhooks from browsers?** para o preflight CORS.
3. Se configurado um CSRF token, informar o mesmo token na tela de execução do formulário.
4. Responder ao final por **Trigger Event Reply**.
5. Na resposta, definir **Content-Type: application/json** e **Access-Control-Allow-Origin: https://feepa7.github.io**. No desenvolvimento local, usar o Origin correspondente ao servidor local.
6. Ajustar a espera do webhook ao tempo esperado do exercício. Esta interface espera até **120 segundos**, sem repetição automática.

Fontes oficiais: https://tray.ai/documentation/connectors/trigger/webhook-trigger e https://tray.ai/documentation/connectors/core/trigger-event-reply.

O retorno automático 200 do gatilho não confirma que os Pokémon foram gravados. Se a resposta não atender ao contrato, a interface mostra o problema e permite inspecionar o texto recebido. Falha de rede, CORS ou timeout pode ocorrer depois de o workflow começar a executar; conferir logs e coleção antes de reenviar.

## Contrato de entrada

request_id é gerado a cada envio. Os demais campos são definidos pelo participante no configurador. A aplicação não separa nomes, consulta a PokéAPI, converte medidas nem escolhe Pokémon.

Exemplo ilustrativo de um mapeamento escolhido pelo participante (não é carregado pela aplicação):

```json
{
  "request_id": "uuid-da-solicitacao",
  "modalidade": "nome_id",
  "pokemons": "pikachu, charizard, 7, inexistente",
  "ordenar_por": "id",
  "direcao": "asc"
}
```

## Contrato de retorno

```json
{
  "request_id": "uuid-da-solicitacao",
  "message": "1 cadastrado, 1 já existente e 1 não encontrado.",
  "summary": {
    "total": 3,
    "created": 1,
    "ignored": 1,
    "not_found": 1,
    "error": 0
  },
  "results": [
    {"input": "charizard", "pokemon_id": 6, "name": "charizard", "status": "created", "message": "Cadastrado."},
    {"input": "pikachu", "pokemon_id": 25, "name": "pikachu", "status": "ignored", "message": "Já existe; registro mantido."},
    {"input": "inexistente", "pokemon_id": null, "name": null, "status": "not_found", "message": "Pokémon não encontrado."}
  ]
}
```

- request_id: deve corresponder ao valor recebido pelo webhook.
- message: mensagem geral da execução; manter a mensagem exata do case quando nenhum Pokémon for encontrado.
- summary: inteiros não negativos. total é a quantidade de itens de results; os quatro contadores devem corresponder aos status.
- results: lista consolidada pelo Tray. Cada item tem input, status e message; pokemon_id e name são opcionais ou null quando indisponíveis.
- status: created, ignored, not_found ou error. Falhas técnicas devem usar error, não not_found.

Este é o contrato da resposta do workflow para o formulário. O contrato do receptor permanece: um Pokémon por POST, API Key individual e retorno created ou ignored.

## Validação antes do treinamento

1. Conferir que dois usuários salvam formulários e URLs independentes.
2. Adicionar, editar, remover e reordenar componentes; salvar e recarregar.
3. Conferir que campo numérico chega como número e lista de nomes chega como texto bruto.
4. Usar um workflow mínimo com Trigger Event Reply para validar CORS e correlação request_id.
5. Validar visualização dos quatro status e contagens.
6. Validar mensagem para retorno inválido e indisponibilidade do workflow.
7. Só então ligar a consulta à PokéAPI e o cadastro no receptor, dentro do exercício de desenvolvimento.

Os testes locais de contrato e a prévia com workflow simulado não substituem essa validação com o Tray real.
# Histórico das solicitações

A aba Histórico registra os envios feitos pelo formulário da aplicação, por participante. A tabela `public.request_history` tem RLS e permissões de leitura, inclusão e atualização somente para o próprio usuário. O SQL de referência está em `supabase/request_history.sql`; já foi aplicado ao projeto do treinamento como `create_request_history`.

Cada tentativa guarda request_id, data, duração, endpoint sem query string, dados enviados, status HTTP, classificação e resposta. Headers e campos com nomes de credenciais são ocultados; formatos conhecidos de chaves também são mascarados. Evite inserir credenciais em campos de texto livre, pois segredos arbitrários não podem ser identificados com segurança. Retornos grandes podem ser limitados no registro.

O envio do webhook não espera a gravação do histórico. Se a gravação falhar, a aplicação avisa e não repete o envio. Uma tentativa iniciada sem resposta confirmada pode ter executado na integração, inclusive após timeout, fechamento da página ou saída da conta. HTTP 200 sozinho não comprova cadastro. Não há captura retroativa ou registro de chamadas feitas diretamente por Postman/Tray.

O retorno atual fica na coluna da direita, abaixo de Como preparar o retorno; em telas menores, a coluna aparece após o formulário.

