import type { Cotacao, Periodo, Ponto } from '../../shared/tipos.ts'
import { comCache } from '../cache.ts'
import { buscarJson, ErroFonte } from '../http.ts'

export const TAXAS: Record<string, { serie: number; simbolo: string; nome: string; mensal: boolean }> = {
  selic: { serie: 432, simbolo: 'SELIC', nome: 'Selic (meta)', mensal: false },
  cdi: { serie: 4389, simbolo: 'CDI', nome: 'CDI anualizado', mensal: false },
  ipca: { serie: 13522, simbolo: 'IPCA', nome: 'IPCA em 12 meses', mensal: true },
}

const dataBr = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

export async function historicoTaxa(chave: string, periodo: Periodo): Promise<{ cotacao: Cotacao; pontos: Ponto[] }> {
  const taxa = TAXAS[chave]
  if (!taxa) throw new ErroFonte('Taxa desconhecida', 404)
  const anos = periodo === '5a' ? 5 : 1
  const pontos = await comCache(`bcb:${chave}:${anos}`, 3 * 3600, async () => {
    const inicio = new Date()
    inicio.setFullYear(inicio.getFullYear() - anos)
    // A série da Selic já traz datas futuras, por isso a consulta termina hoje.
    const linhas = await buscarJson<{ data: string; valor: string }[]>(
      'Banco Central',
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${taxa.serie}/dados?formato=json` +
        `&dataInicial=${dataBr(inicio)}&dataFinal=${dataBr(new Date())}`,
    )
    return linhas.map(({ data, valor }) => {
      const [dia, mes, ano] = data.split('/')
      return { t: Date.parse(`${ano}-${mes}-${dia}T12:00:00Z`) / 1000, v: Number(valor) }
    })
  })
  const ultimo = pontos.at(-1)
  const quando = ultimo
    ? new Date(ultimo.t * 1000).toLocaleDateString(
        'pt-BR',
        taxa.mensal ? { month: 'long', year: 'numeric', timeZone: 'UTC' } : { timeZone: 'UTC' },
      )
    : ''
  return {
    cotacao: {
      id: `taxa:${chave}`,
      simbolo: taxa.simbolo,
      nome: taxa.nome,
      valor: ultimo?.v ?? null,
      formato: 'percentual',
      variacao: null,
      nota: taxa.mensal ? `Até ${quando}` : `Ao ano, em ${quando}`,
    },
    pontos,
  }
}
