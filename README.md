# Painel de investimentos

Um painel que junta, em uma tela só, cotações da bolsa, moedas, criptomoedas, taxas de juros, inflação e
notícias do mercado brasileiro. Tem também uma IA que tira dúvidas sobre o que aparece na tela e sobre o que
cada empresa faz.

Tudo roda no seu computador, de graça. A IA é opcional: sem ela, o resto do painel funciona normalmente.

## Abrir o painel

### Windows

1. Nesta página, clique em **Code** e depois em **Download ZIP**.
2. Extraia o arquivo: botão direito, **Extrair tudo**.
3. Na pasta extraída, clique duas vezes em **Iniciar painel**.

Só isso. Na primeira vez, ele leva alguns minutos para se preparar e precisa de internet; depois, abre em
segundos. O painel aparece no navegador. Deixe a janela preta aberta enquanto usa e feche-a para desligar.

Se o Windows mostrar um aviso de segurança, é porque o arquivo veio da internet. Clique em **Mais informações** e
**Executar assim mesmo**, ou em **Executar**. Se preferir, leia antes o que ele faz em
[instalador/iniciar.ps1](instalador/iniciar.ps1).

O iniciador não pede senha de administrador. Se faltar o Node.js, ele baixa a versão oficial de nodejs.org para
dentro da própria pasta. Para desinstalar, apague a pasta.

### Mac e Linux

Instale o [Node.js](https://nodejs.org) 22.18 ou mais novo, abra o terminal na pasta do projeto e rode:

    npm install
    npm start

## Ligar a IA (opcional)

A IA usa o [Ollama](https://ollama.com), um programa gratuito que roda modelos no próprio computador. Você escolhe
o modelo.

1. Instale o Ollama por [ollama.com/download](https://ollama.com/download) e deixe-o aberto.
2. Baixe um modelo pelo terminal. Os dois que testamos:

   | Seu computador | Comando | Download |
   |---|---|---|
   | Placa de vídeo com 16 GB de memória | `ollama pull gpt-oss:20b` | 13 GB |
   | Placa menor ou sem placa | `ollama pull qwen3.5:4b` | 3,3 GB |

3. No painel, clique em **Tirar dúvida**.

Qualquer [modelo de conversa do Ollama](https://ollama.com/search) deve funcionar. Se você tiver mais de um, escolha
na lista **Modelo**, dentro da conversa. Em geral, modelos maiores erram menos, mas pedem mais memória: nos nossos
testes, o `qwen3.5:4b` chegou a trocar números entre empresas. Sem placa de vídeo, as respostas podem demorar.

São modelos prontos, sem treinamento extra. A cada pergunta, o painel entrega a eles os números da tela, um
[glossário](server/glossario.ts) e a descrição da empresa. Mesmo assim, **a IA pode errar**.

## Liberar todos os gráficos (opcional)

Sem cadastro, a brapi.dev só libera o gráfico de PETR4, VALE3, ITUB4 e MGLU3, e o Ibovespa aparece pelo preço
do BOVA11, um fundo que acompanha o índice. Com um token gratuito, dá para abrir os outros:

1. Crie o token em [brapi.dev](https://brapi.dev).
2. Na pasta do painel, copie o arquivo `.env.example` e chame a cópia de `.env`.
3. Cole o token depois de `BRAPI_TOKEN=` e salve.
4. Feche o painel e abra de novo.

O plano gratuito pode não cobrir todos os períodos. O token é pessoal: não compartilhe o arquivo `.env`.
Ele já está fora do Git.

## Problemas comuns

| O que aparece | O que fazer |
|---|---|
| A janela preta fecha ou mostra "Não deu certo" | Confira a internet e se você extraiu o ZIP antes de abrir. |
| "Outro programa está usando a porta" | Crie o arquivo `.env`, como acima, com a linha `PORT=4600`. |
| A conversa pede para instalar ou abrir o Ollama | Abra o Ollama e clique em **Tentar de novo**. |
| "Ainda sem modelo" | Rode um dos comandos `ollama pull` acima. |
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

Para desenvolver, com a tela se atualizando a cada mudança:

    npm install
    npm run dev

## Licença

O código usa a [licença MIT](LICENSE): você pode usar, modificar e distribuir, mantendo o aviso de autoria.
Os dados, as notícias e os modelos de IA pertencem às suas fontes e seguem as regras de cada uma.
