import type { Cotacao, Historico, ItemBusca, Periodo, Ponto } from '../shared/tipos.ts'
import { historicoTaxa, TAXAS } from './fontes/bcb.ts'
import * as brapi from './fontes/brapi.ts'
import { cotarMoeda, historicoMoeda, MOEDAS } from './fontes/cambio.ts'
import { cotarCripto, CRIPTOS, historicoCripto } from './fontes/cripto.ts'
import { ErroFonte } from './http.ts'

const ID = /^(acao:[A-Z0-9]{4,8}|moeda:[A-Z]{3}|cripto:[a-z-]{2,30}|taxa:[a-z]{2,10}|indice:IBOV)$/
const PERIODOS: Record<string, Periodo[]> = {
  acao: ['1d', '1s', '1m', '6m', '1a'],
  indice: ['1d', '1s', '1m', '6m', '1a'],
  cripto: ['1d', '1s', '1m', '6m', '1a'],
  moeda: ['1m', '6m', '1a'],
  taxa: ['1a', '5a'],
}
const FONTES: Record<string, string> = {
  acao: 'brapi.dev',
  indice: 'brapi.dev',
  cripto: 'CoinGecko',
  moeda: 'AwesomeAPI',
  taxa: 'Banco Central',
}

function separar(id: string): [tipo: string, chave: string] {
  if (!ID.test(id)) throw new ErroFonte('Ativo inválido', 400)
  return id.split(':') as [string, string]
}

export const mensagem = (erro: unknown) => (erro instanceof ErroFonte ? erro.message : 'Erro inesperado no servidor')

export async function cotar(id: string): Promise<Cotacao> {
  const [tipo, chave] = separar(id)
  if (tipo === 'moeda') return cotarMoeda(chave)
  if (tipo === 'cripto') return cotarCripto(chave)
  if (tipo === 'taxa') return (await historicoTaxa(chave, '1a')).cotacao
  if (tipo === 'indice') return brapi.cotarIbovespa()
  return brapi.cotarAcao(chave)
}

/** Uma fonte fora do ar não derruba as outras. */
export function cotarVarios(itens: [id: string, nome: string, buscar: () => Promise<Cotacao>][]): Promise<Cotacao[]> {
  return Promise.all(
    itens.map(async ([id, nome, buscar]) => {
      try {
        return await buscar()
      } catch (erro) {
        const simbolo = id.split(':')[1] ?? id
        return { id, simbolo, nome, valor: null, formato: 'reais', variacao: null, nota: '', erro: mensagem(erro) } as Cotacao
      }
    }),
  )
}

export const resumo = () =>
  cotarVarios([
    ['indice:IBOV', 'Ibovespa', brapi.cotarIbovespa],
    ['moeda:USD', 'Dólar', () => cotarMoeda('USD')],
    ['moeda:EUR', 'Euro', () => cotarMoeda('EUR')],
    ['taxa:selic', 'Selic (meta)', () => cotar('taxa:selic')],
    ['taxa:ipca', 'IPCA em 12 meses', () => cotar('taxa:ipca')],
    ['cripto:bitcoin', 'Bitcoin', () => cotarCripto('bitcoin')],
  ])

export async function historico(id: string, pedido: string | null): Promise<Historico> {
  const [tipo, chave] = separar(id)
  const periodos = PERIODOS[tipo]
  // Cada fonte cobre períodos diferentes: se o pedido não existir, usa o mais próximo.
  const periodo = periodos.find((p) => p === pedido) ?? (tipo === 'taxa' ? '1a' : '1m')
  const base = { id, periodo, periodos, fonte: FONTES[tipo] }

  let cotacao: Cotacao
  let pontos: Ponto[]
  if (tipo === 'taxa') {
    ;({ cotacao, pontos } = await historicoTaxa(chave, periodo))
  } else if (tipo === 'moeda') {
    ;[cotacao, pontos] = await Promise.all([cotarMoeda(chave), historicoMoeda(chave, periodo)])
  } else if (tipo === 'cripto') {
    ;[cotacao, pontos] = await Promise.all([cotarCripto(chave), historicoCripto(chave, periodo)])
  } else {
    const ticker = tipo === 'indice' ? '^BVSP' : chave
    if (brapi.precisaDeToken(ticker)) {
      return {
        ...base,
        cotacao: await cotar(id),
        pontos: [],
        aviso:
          'O gráfico deste ativo precisa de um token gratuito da brapi.dev. ' +
          'Crie o token no site deles, cole no arquivo .env do projeto e reinicie o servidor.',
      }
    }
    try {
      ;({ cotacao, pontos } = await brapi.historicoB3(ticker, periodo))
    } catch (erro) {
      // Ex.: plano que não cobre o período. O preço atual continua aparecendo.
      return { ...base, cotacao: await cotar(id), pontos: [], aviso: mensagem(erro) }
    }
  }

  // O gráfico exige horários crescentes e sem repetição.
  const unicos = new Map(pontos.filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v)).map((p) => [p.t, p]))
  const ordenados = [...unicos.values()].sort((a, b) => a.t - b.t)
  return {
    ...base,
    cotacao,
    pontos: ordenados,
    aviso: ordenados.length < 2 ? 'A fonte não tem dados suficientes neste período.' : undefined,
  }
}

export async function busca(texto: string): Promise<ItemBusca[]> {
  const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const termo = semAcento(texto.trim()).slice(0, 40)
  if (termo.length < 2) return []
  const locais: ItemBusca[] = [
    ...Object.entries(MOEDAS).map(([c, nome]) => ({ id: `moeda:${c}`, simbolo: c, nome, tipo: 'Moeda' })),
    ...Object.entries(CRIPTOS).map(([c, [simbolo, nome]]) => ({ id: `cripto:${c}`, simbolo, nome, tipo: 'Cripto' })),
    ...Object.entries(TAXAS).map(([c, t]) => ({ id: `taxa:${c}`, simbolo: t.simbolo, nome: t.nome, tipo: 'Taxa' })),
  ].filter((i) => semAcento(`${i.simbolo} ${i.nome}`).includes(termo))
  const b3 = await brapi.buscarAtivos(termo.toUpperCase()).catch((erro) => {
    if (locais.length) return []
    throw erro
  })
  return [...locais, ...b3.filter((i) => ID.test(i.id))].slice(0, 10)
}
