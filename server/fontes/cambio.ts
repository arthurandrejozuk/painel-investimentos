import type { Cotacao, Periodo, Ponto } from '../../shared/tipos.ts'
import { comCache } from '../cache.ts'
import { buscarJson, ErroFonte } from '../http.ts'

const BASE = 'https://economia.awesomeapi.com.br/json'
export const MOEDAS: Record<string, string> = {
  USD: 'Dólar',
  EUR: 'Euro',
  GBP: 'Libra esterlina',
  JPY: 'Iene',
  CHF: 'Franco suíço',
  CAD: 'Dólar canadense',
  ARS: 'Peso argentino',
}
const DIAS: Partial<Record<Periodo, number>> = { '1m': 30, '6m': 182, '1a': 365 }

interface Linha {
  bid: string
  pctChange: string
  timestamp: string
}

export async function cotarMoeda(codigo: string): Promise<Cotacao> {
  if (!MOEDAS[codigo]) throw new ErroFonte('Moeda desconhecida', 404)
  // Uma única consulta traz todas as moedas.
  const pares = Object.keys(MOEDAS).map((m) => `${m}-BRL`).join(',')
  const todas = await comCache('cambio:todas', 120, () =>
    buscarJson<Record<string, Linha>>('AwesomeAPI', `${BASE}/last/${pares}`),
  )
  const linha = todas[`${codigo}BRL`]
  if (!linha) throw new ErroFonte('Moeda sem cotação no momento')
  const hora = new Date(Number(linha.timestamp) * 1000).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
  return {
    id: `moeda:${codigo}`,
    simbolo: codigo,
    nome: MOEDAS[codigo],
    valor: Number(linha.bid),
    formato: 'reais',
    variacao: Number(linha.pctChange),
    nota: `Cotação de ${hora}`,
  }
}

export async function historicoMoeda(codigo: string, periodo: Periodo): Promise<Ponto[]> {
  const dias = DIAS[periodo]
  if (!MOEDAS[codigo] || !dias) throw new ErroFonte('Período não disponível para esta moeda', 400)
  const pontos = await comCache(`cambio:hist:${codigo}`, 1800, async () => {
    const linhas = await buscarJson<Linha[]>('AwesomeAPI', `${BASE}/daily/${codigo}-BRL/360`)
    return linhas.map((l) => ({ t: Number(l.timestamp), v: Number(l.bid) }))
  })
  const inicio = Date.now() / 1000 - dias * 86400
  return pontos.filter((p) => p.t >= inicio)
}
