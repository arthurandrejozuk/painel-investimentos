# Painel de investimentos

Um painel que junta, em uma tela só, cotações da bolsa, moedas, criptomoedas, taxas de juros, inflação e
notícias do mercado brasileiro. Tem também uma IA que tira dúvidas sobre o que aparece na tela e sobre o que
cada empresa faz.

Tudo roda no seu computador, de graça. A IA é opcional: sem ela, o resto do painel funciona normalmente.

## Instalar

### 1. Instale o Node.js

Baixe a versão LTS em [nodejs.org](https://nodejs.org). O painel precisa do Node 22.18 ou mais novo.
Para conferir a sua versão, abra o terminal e digite:

    node --version

### 2. Baixe o painel

Na página do projeto no GitHub, clique em **Code** e depois em **Download ZIP**. Extraia o arquivo e abra o
terminal dentro da pasta extraída. No Windows, clique com o botão direito dentro da pasta e escolha
**Abrir no Terminal**.

Se você usa Git, pode clonar o repositório.

### 3. Abra o painel

    npm install
    npm run dev

O terminal mostra um endereço, normalmente http://localhost:5173. Abra no navegador.

Nas próximas vezes, basta o `npm run dev`. Para desligar, aperte `Ctrl + C` no terminal.

## Ligar a IA (opcional)

A IA usa o [Ollama](https://ollama.com), um programa gratuito que roda modelos de IA no próprio computador.
O modelo não vem junto com o projeto porque é grande demais; o Ollama baixa para você.

1. Instale o Ollama por [ollama.com/download](https://ollama.com/download) e deixe-o aberto.
2. Baixe **um** dos modelos, conforme o seu computador:

   | Seu computador | Modelo | Download | Comando |
   |---|---|---|---|
   | Placa de vídeo com 16 GB de memória | `gpt-oss:20b` | 13 GB | `ollama pull gpt-oss:20b` |
   | Placa menor ou sem placa | `qwen3.5:4b` | 3,3 GB | `ollama pull qwen3.5:4b` |

3. No painel, clique em **Tirar dúvida**.

O painel encontra o modelo sozinho e, se você tiver os dois, usa o `gpt-oss:20b`. O `qwen3.5:4b` é mais leve,
mas nos nossos testes errou mais, inclusive trocando números entre empresas. Sem placa de vídeo, as respostas
podem demorar bastante.

São modelos prontos, sem treinamento extra. A cada pergunta, o painel entrega a eles os números da tela, um
[glossário](server/glossario.ts) e a descrição da empresa. Mesmo assim, **a IA pode errar**.

## Liberar todos os gráficos (opcional)

Sem cadastro, a brapi.dev só libera o gráfico de PETR4, VALE3, ITUB4 e MGLU3, e o Ibovespa aparece pelo preço
do BOVA11, um fundo que acompanha o índice. Com um token gratuito, dá para abrir os outros:

1. Crie o token em [brapi.dev](https://brapi.dev).
2. Na pasta do painel, copie o arquivo `.env.example` e chame a cópia de `.env`.
3. Cole o token depois de `BRAPI_TOKEN=` e salve.
4. Desligue o painel com `Ctrl + C` e rode `npm run dev` de novo.

O plano gratuito pode não cobrir todos os períodos. O token é pessoal: não compartilhe o arquivo `.env`.
Ele já está fora do Git.

## Problemas comuns

| O que aparece | O que fazer |
|---|---|
| `npm` não é reconhecido | Instale o Node.js, feche o terminal e abra de novo. |
| "A IA está desligada" | Abra o Ollama e clique em **Tentar de novo**. |
| "Baixe um modelo para usar a IA" | Rode um dos comandos `ollama pull` acima. |
| A primeira resposta demora | É o modelo sendo carregado. As próximas são mais rápidas. |
| "Limite de consultas atingido" | Espere um minuto. As fontes gratuitas limitam o número de consultas. |
| O gráfico pede um token | Veja [Liberar todos os gráficos](#liberar-todos-os-gráficos-opcional). |

## Privacidade

- As perguntas feitas à IA não saem do seu computador.
- Os favoritos ficam salvos só no seu navegador.
- O painel consulta as fontes abaixo pela internet. Para descrever uma empresa, envia só o código ou o nome dela.

## De onde vêm os dados

| Dado | Fonte | Atualização |
|---|---|---|
| Ações, fundos e BDRs | [brapi.dev](https://brapi.dev) | 5 min; gráficos, 10 min |
| Moedas | [AwesomeAPI](https://docs.awesomeapi.com.br) | 2 min; gráficos, 30 min |
| Criptomoedas | [CoinGecko](https://www.coingecko.com) | 2 min; gráficos, 5 a 30 min |
| Selic, CDI e IPCA | [Banco Central](https://dadosabertos.bcb.gov.br) | 3 h |
| Notícias | RSS de Valor, InfoMoney, Money Times, G1, Agência Brasil e Brazil Journal | 2 min |
| Descrição das empresas | brapi.dev e [Wikipédia](https://pt.wikipedia.org) | 24 h |

As cotações da bolsa podem ter atraso. O conteúdo é informativo e não é recomendação de investimento.

## Para quem vai mexer no código

- `server/fontes/`: um arquivo por fonte. Cada um converte os dados para os tipos de `shared/tipos.ts`.
- `server/dados.ts`: junta as fontes. `server/api.ts`: endereços `/api/*` usados pela tela.
- `server/ia.ts`: conversa com o Ollama. As regras de resposta ficam na função `instrucoes`.
- `src/`: a tela, em TypeScript, com gráficos da [Lightweight Charts](https://github.com/tradingview/lightweight-charts).

Para gerar e rodar a versão final em http://localhost:3000:

    npm run build
    npm start

## Licença

O código usa a [licença MIT](LICENSE): você pode usar, modificar e distribuir, mantendo o aviso de autoria.
Os dados, as notícias e os modelos de IA pertencem às suas fontes e seguem as regras de cada uma.
