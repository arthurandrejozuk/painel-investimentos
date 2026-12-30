import type { Cotacao, Periodo, Ponto } from '../../shared/tipos.ts'
import { comCache } from '../cache.ts'
import { buscarJson, ErroFonte } from '../http.ts'

const BASE = 'https://api.coingecko.com/api/v3'
export const CRIPTOS: Record<string, [simbolo: string, nome: string]> = {
  bitcoin: ['BTC', 'Bitcoin'],
  ethereum: ['ETH', 'Ethereum'],
  solana: ['SOL', 'Solana'],
  ripple: ['XRP', 'XRP'],
  binancecoin: ['BNB', 'BNB'],
  cardano: ['ADA', 'Cardano'],
  dogecoin: ['DOGE', 'Dogecoin'],
}
const DIAS: Partial<Record<Periodo, number>> = { '1d': 1, '1s': 7, '1m': 30, '6m': 180, '1a': 365 }

export async function cotarCripto(chave: string): Promise<Cotacao> {
  const cripto = CRIPTOS[chave]
  if (!cripto) throw new ErroFonte('Criptomoeda desconhecida', 404)
  const todas = await comCache('cripto:todas', 120, () =>
    buscarJson<Record<string, { brl: number; brl_24h_change: number }>>(
      'CoinGecko',
      `${BASE}/simple/price?ids=${Object.keys(CRIPTOS).join(',')}&vs_currencies=brl&include_24hr_change=true`,
    ),
  )
  return {
    id: `cripto:${chave}`,
    simbolo: cripto[0],
    nome: cripto[1],
    valor: todas[chave]?.brl ?? null,
    formato: 'reais',
    variacao: todas[chave]?.brl_24h_change ?? null,
    nota: 'Variação em 24 horas',
  }
}

export function historicoCripto(chave: string, periodo: Periodo): Promise<Ponto[]> {
  const dias = DIAS[periodo]
  if (!CRIPTOS[chave] || !dias) throw new ErroFonte('Período não disponível para esta criptomoeda', 400)
  return comCache(`cripto:hist:${chave}:${periodo}`, periodo === '1d' ? 300 : 1800, async () => {
    const r = await buscarJson<{ prices: [number, number][] }>(
      'CoinGecko',
      `${BASE}/coins/${chave}/market_chart?vs_currency=brl&days=${dias}`,
    )
    return r.prices.map(([ms, v]) => ({ t: Math.floor(ms / 1000), v }))
  })
}
