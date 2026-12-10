# Configurador de entrada — BEST Pokédex

## Preparar e publicar

1. No SQL Editor do projeto de treinamento, executar uma única vez o conteúdo de `supabase/migrations/202612100002_form_settings.sql`.
2. Incorporar os arquivos da interface na branch main. O Pages já configurado para main /docs publica as alterações.
3. Entrar na aplicação, abrir Configurar formulário, adicionar campos, definir nomes técnicos e opções.
4. Salvar a configuração. Ela fica vinculada ao usuário autenticado, com políticas de RLS para leitura, inclusão e alteração.

Se a tabela ainda não existir, a coleção continua disponível. O configurador mostra um aviso e um botão para tentar carregar novamente após a execução do SQL.

## O que está disponível

- Componentes de texto, número e seleção, adicionados a partir dos seis campos sugeridos do case.
- Rótulo, nome técnico, valor inicial, obrigatoriedade e opções de seleção editáveis.
- Adição, remoção e ordenação por arrastar ou por setas; até 20 componentes como limite técnico desta versão.
- Configuração inicialmente vazia por participante; formulário de referência carregado somente por escolha explícita e após confirmação.
- URL HTTPS do webhook individual, salva na configuração privada do participante.
- Token X-CSRF-TOKEN opcional, apenas em memória na sessão; não é salvo no banco nem enviado ao receptor da Pokédex.
- Prévia do JSON e retorno estruturado por item.

O nome técnico define a propriedade enviada ao Tray. request_id é reservado. Componentes numéricos enviam números; textos permanecem como foram informados. Campos opcionais vazios são omitidos. Não há campos condicionais nesta versão: quantidade e tipo podem ser opcionais no formulário e precisam ser validados no Tray conforme a modalidade.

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

Exemplo com campos de referência:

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
