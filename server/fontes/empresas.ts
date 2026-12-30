import type { FonteIa } from '../../shared/tipos.ts'
import { comCache } from '../cache.ts'
import { buscarJson } from '../http.ts'
import { palavras } from '../nomes.ts'
import { perfilBrapi } from './brapi.ts'

export interface Empresa {
  ticker: string
  descricao: string
  fonte: FonteIa
}

interface Pagina {
  title: string
  index: number
  extract?: string
  revisions?: { slots: { main: { content: string } } }[]
}

const codigos = (texto: string) => new Set(texto.match(/\b[A-Z]{4}(?:3|4|5|6|11)\b/g) ?? [])

async function pesquisar(termo: string): Promise<Pagina[]> {
  const consulta = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2',
    generator: 'search', gsrsearch: termo, gsrlimit: '5',
    prop: 'extracts|revisions', exintro: '1', explaintext: '1', exsentences: '5', exlimit: '5',
    rvprop: 'content', rvslots: 'main',
  })
  const r = await buscarJson<{ query?: { pages: Pagina[] } }>(
    'Wikipédia', `https://pt.wikipedia.org/w/api.php?${consulta}`, { 'User-Agent': 'painel-local/0.1' },
  )
  return (r.query?.pages ?? []).filter((p) => p.extract).sort((a, b) => a.index - b.index)
}

/**
 * Procura o código da ação na abertura do artigo, onde fica a ficha da empresa.
 * Buscar só pelo nome traz artigos errados; e listas de ações citam muitos códigos.
 */
async function naWikipedia(ticker: string, nome: string): Promise<Empresa | null> {
  let pagina = (await pesquisar(`insource:"${ticker}"`)).find((p) => {
    const abertura = p.revisions?.[0]?.slots.main.content.split(/\n==[^=]/)[0] ?? ''
    const citados = codigos(abertura)
    const raizes = new Set([...citados].map((c) => c.slice(0, 4)))
    return citados.has(ticker) && raizes.size <= 2
  })
  // Sem o código, aceita só um artigo de empresa cujo título comece pelo mesmo nome.
  const chave = palavras(nome)
  if (!pagina && chave.length) {
    pagina = (await pesquisar(`${chave.slice(0, 2).join(' ')} empresa`)).find((p) => {
      const titulo = palavras(p.title)
      return titulo[0] === chave[0] && (titulo.length === 1 || chave.includes(titulo[1])) &&
        /\b(empresa|companhia|banco|rede|grupo|holding|construtora)\b/i.test(p.extract!.slice(0, 250))
    })
  }
  if (!pagina) return null
  return {
    ticker,
    descricao: pagina.extract!.replace(/\s+/g, ' ').slice(0, 1100),
    fonte: {
      nome: `Wikipédia: ${pagina.title}`,
      link: `https://pt.wikipedia.org/wiki/${encodeURIComponent(pagina.title.replaceAll(' ', '_'))}`,
    },
  }
}

/** Devolve null quando não há descrição confiável e lança erro quando a fonte falha. */
export function descreverEmpresa(ticker: string, nome: string): Promise<Empresa | null> {
  return comCache(`empresa:${ticker}`, 24 * 3600, async () => {
    const perfil = await perfilBrapi(ticker).catch(() => null)
    if (perfil) {
      return { ticker, descricao: perfil.slice(0, 1100), fonte: { nome: 'brapi.dev', link: `https://brapi.dev/quote/${ticker}` } }
    }
    return naWikipedia(ticker, nome)
  })
}
