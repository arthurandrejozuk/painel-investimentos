import type { Cotacao, ItemBusca, Mercado, Periodo, Ponto } from '../../shared/tipos.ts'
import { comCache } from '../cache.ts'
import { buscarJson, ErroFonte } from '../http.ts'

const BASE = 'https://brapi.dev/api'
const SEM_TOKEN = new Set(['PETR4', 'VALE3', 'ITUB4', 'MGLU3'])
const INTERVALOS: Partial<Record<Periodo, [string, string]>> = {
  '1d': ['1d', '5m'],
  '1s': ['5d', '15m'],
  '1m': ['1mo', '1d'],
  '6m': ['6mo', '1d'],
  '1a': ['1y', '1d'],
}

interface ItemLista {
  stock: string
  name: string | null
  close: number | null
  change: number | null
  type: string
}
interface Detalhe {
  symbol: string
  longName?: string
  shortName?: string
  regularMarketPrice?: number
  regularMarketChangePercent?: number
  historicalDataPrice?: { date: number; close: number | null }[]
}

export const temToken = () => Boolean(process.env.BRAPI_TOKEN?.trim())

function consultar<T>(caminho: string): Promise<T> {
  const token = process.env.BRAPI_TOKEN?.trim()
  return buscarJson<T>('brapi.dev', BASE + caminho, token ? { Authorization: `Bearer ${token}` } : {})
}

function deLista(item: ItemLista): Cotacao {
  return {
    id: `acao:${item.stock}`,
    simbolo: item.stock,
    nome: item.name ?? item.stock,
    valor: item.close,
    formato: 'reais',
    variacao: item.change,
    nota: 'Último preço na B3',
  }
}

function pesquisar(termo: string): Promise<ItemLista[]> {
  return comCache(`brapi:busca:${termo}`, 300, async () => {
    const r = await consultar<{ stocks?: ItemLista[] }>(`/quote/list?search=${encodeURIComponent(termo)}&limit=15`)
    return r.stocks ?? []
  })
}

export async function buscarAtivos(termo: string): Promise<ItemBusca[]> {
  const tipos: Record<string, string> = { stock: 'Ação', fund: 'Fundo', bdr: 'BDR' }
  // O final "F" é o mercado fracionário do mesmo papel.
  return (await pesquisar(termo)).filter((i) => !/\dF$/.test(i.stock)).slice(0, 8).map((i) => ({
    id: `acao:${i.stock}`,
    simbolo: i.stock,
    nome: i.name ?? i.stock,
    tipo: tipos[i.type] ?? 'Ativo',
  }))
}

export async function cotarAcao(ticker: string): Promise<Cotacao> {
  const item = (await pesquisar(ticker)).find((i) => i.stock === ticker)
  if (!item) throw new ErroFonte(`${ticker} não foi encontrado na B3`, 404)
  return deLista(item)
}

/** Com token mostra o índice em pontos; sem token, o ETF que o acompanha. */
export async function cotarIbovespa(): Promise<Cotacao> {
  if (!temToken()) {
    return { ...(await cotarAcao('BOVA11')), nome: 'Ibovespa (BOVA11)', nota: 'Preço do ETF, não os pontos do índice' }
  }
  const { cotacao } = await historicoB3('^BVSP', '1m')
  return cotacao
}

export async function historicoB3(ticker: string, periodo: Periodo): Promise<{ cotacao: Cotacao; pontos: Ponto[] }> {
  const intervalo = INTERVALOS[periodo]
  if (!intervalo) throw new ErroFonte('Período não disponível para este ativo', 400)
  const [range, interval] = intervalo
  return comCache(`brapi:hist:${ticker}:${periodo}`, 600, async () => {
    const r = await consultar<{ results?: Detalhe[] }>(
      `/quote/${encodeURIComponent(ticker)}?range=${range}&interval=${interval}`,
    )
    const d = r.results?.[0]
    if (!d) throw new ErroFonte(`${ticker} não foi encontrado`, 404)
    const indice = ticker === '^BVSP'
    return {
      cotacao: {
        id: indice ? 'indice:IBOV' : `acao:${ticker}`,
        simbolo: indice ? 'IBOV' : ticker,
        nome: indice ? 'Ibovespa' : (d.longName ?? d.shortName ?? ticker),
        valor: d.regularMarketPrice ?? null,
        formato: indice ? 'pontos' : 'reais',
        variacao: d.regularMarketChangePercent ?? null,
        nota: indice ? 'Pontos' : 'Último preço na B3',
      },
      pontos: (d.historicalDataPrice ?? []).flatMap((p) => (p.close == null ? [] : [{ t: p.date, v: p.close }])),
    }
  })
}

export const precisaDeToken = (ticker: string) => !temToken() && !SEM_TOKEN.has(ticker)

/** Texto que descreve a empresa. Nulo se a brapi exigir token para ela. */
export async function perfilBrapi(ticker: string): Promise<string | null> {
  if (precisaDeToken(ticker)) return null
  const r = await consultar<{ results?: { summaryProfile?: { longBusinessSummary?: string } }[] }>(
    `/quote/${encodeURIComponent(ticker)}?modules=summaryProfile`,
  )
  return r.results?.[0]?.summaryProfile?.longBusinessSummary?.replace(/\s+/g, ' ').trim() || null
}

function maisNegociadas(): Promise<ItemLista[]> {
  return comCache('brapi:negociadas', 300, async () => {
    const r = await consultar<{ stocks?: ItemLista[] }>(
      '/quote/list?type=stock&sortBy=volume&sortOrder=desc&limit=100',
    )
    return r.stocks ?? []
  })
}

export const nomesDasEmpresas = async () =>
  (await maisNegociadas()).map((i) => ({ ticker: i.stock, nome: i.name ?? '' }))

/** Maiores variações entre as ações mais negociadas, para fugir de papéis sem liquidez. */
export function altasEBaixas(): Promise<Mercado> {
  return comCache('brapi:mercado', 60, async () => {
    const acoes = (await maisNegociadas())
      // Só ações e units comuns: exclui recibos e direitos de subscrição.
      .filter((i) => /^[A-Z][A-Z0-9]{3}(3|4|5|6|11)$/.test(i.stock) && (i.close ?? 0) >= 1 && i.change != null)
      .sort((a, b) => b.change! - a.change!)
      .map(deLista)
    return {
      altas: acoes.filter((a) => a.variacao! > 0).slice(0, 6),
      baixas: acoes.filter((a) => a.variacao! < 0).slice(-6).reverse(),
    }
  })
}
