import type { Noticia } from '../../shared/tipos.ts'
import { comCache } from '../cache.ts'
import { ErroFonte } from '../http.ts'

// Feeds públicos dos próprios portais: gratuitos, sem chave e atualizados na hora da publicação.
// `assuntos` filtra pelo endereço da matéria, para deixar de fora esporte, clima etc.
const FEEDS: { fonte: string; url: string; site: string; assuntos?: RegExp }[] = [
  { fonte: 'Valor Econômico', url: 'https://pox.globo.com/rss/valor/', site: 'valor.globo.com', assuntos: /^\/(financas|empresas|brasil)\// },
  { fonte: 'InfoMoney', url: 'https://www.infomoney.com.br/feed/', site: 'infomoney.com.br', assuntos: /^\/(mercados|economia|onde-investir|business|minhas-financas)\// },
  { fonte: 'Money Times', url: 'https://www.moneytimes.com.br/feed/', site: 'moneytimes.com.br' },
  { fonte: 'G1 Economia', url: 'https://g1.globo.com/rss/g1/economia/', site: 'g1.globo.com', assuntos: /^\/economia\// },
  { fonte: 'Agência Brasil', url: 'https://agenciabrasil.ebc.com.br/rss/economia/feed.xml', site: 'agenciabrasil.ebc.com.br' },
  { fonte: 'Brazil Journal', url: 'https://braziljournal.com/feed/', site: 'braziljournal.com' },
]
const POR_FONTE = 8
const NO_TOPO = 5

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function texto(item: string, campo: string): string {
  const bruto = new RegExp(`<${campo}(?:\\s[^>]*)?>([\\s\\S]*?)</${campo}>`).exec(item)?.[1] ?? ''
  return bruto
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (tudo, e: string) => {
      if (e[0] !== '#') return ENTIDADES[e.toLowerCase()] ?? tudo
      const codigo = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
      return codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : ''
    })
    .replace(/\s+/g, ' ')
    .trim()
}

async function lerFeed({ fonte, url, site, assuntos }: (typeof FEEDS)[number]): Promise<Noticia[]> {
  const resposta = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!resposta.ok) throw new ErroFonte(`${fonte}: erro ${resposta.status}`)
  const xml = await resposta.text()
  const noticias: Noticia[] = []
  for (const item of xml.match(/<item[\s>][\s\S]*?<\/item>/g) ?? []) {
    const titulo = texto(item, 'title')
    const endereco = URL.parse(texto(item, 'link'))
    const t = Date.parse(texto(item, 'pubDate')) / 1000
    if (!titulo || !endereco || !Number.isFinite(t) || t > Date.now() / 1000 + 300) continue
    // Só aceita links do próprio portal.
    if (endereco.protocol !== 'https:' || !`.${endereco.hostname}`.endsWith(`.${site}`)) continue
    if (assuntos && !assuntos.test(endereco.pathname)) continue
    noticias.push({ titulo, link: endereco.href, fonte, t })
  }
  return noticias.sort((a, b) => b.t - a.t).slice(0, POR_FONTE)
}

/** Mais recentes primeiro; nas primeiras posições, no máximo duas de cada portal. */
function misturar(noticias: Noticia[]): Noticia[] {
  const topo: Noticia[] = []
  const resto: Noticia[] = []
  for (const n of noticias.sort((a, b) => b.t - a.t)) {
    const cabe = topo.length < NO_TOPO && topo.filter((o) => o.fonte === n.fonte).length < 2
    ;(cabe ? topo : resto).push(n)
  }
  return [...topo, ...resto]
}

export async function ultimasNoticias(): Promise<Noticia[]> {
  // Cada feed tem cache próprio: se um portal cair, os outros continuam.
  const partes = await Promise.allSettled(FEEDS.map((f) => comCache(`noticias:${f.fonte}`, 120, () => lerFeed(f))))
  const noticias = partes.flatMap((p) => (p.status === 'fulfilled' ? p.value : []))
  if (!noticias.length) throw new ErroFonte('Nenhum portal de notícias respondeu')
  return misturar(noticias)
}
