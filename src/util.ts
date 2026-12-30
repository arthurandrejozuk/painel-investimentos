import type { Cotacao, Formato } from '../shared/tipos.ts'

type Filho = Node | string | null | false

/** Cria um elemento. Textos entram sempre como texto, nunca como HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...filhos: Filho[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...filhos.filter((f): f is Node | string => f !== null && f !== false))
  return el
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

export async function api<T>(caminho: string): Promise<T> {
  let r: Response
  try {
    r = await fetch(caminho)
  } catch {
    throw new Error('Sem conexão com o servidor do painel')
  }
  const corpo = await r.json().catch(() => null)
  if (!r.ok) throw new Error(corpo?.erro ?? 'Não foi possível carregar os dados')
  return corpo as T
}

export const textoErro = (e: unknown) => (e instanceof Error ? e.message : 'Erro inesperado')

const numero = (v: number, casas: number) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })

export function formatar(v: number | null, formato: Formato): string {
  if (v === null) return '–'
  if (formato === 'percentual') return `${numero(v, 2)}%`
  if (formato === 'pontos') return numero(v, 0)
  const casas = Math.abs(v) >= 10_000 ? 0 : Math.abs(v) < 1 ? 4 : 2
  return `R$ ${numero(v, casas)}`
}

/** Sinal, seta e cor: a direção nunca depende só da cor. */
export function variacao(v: number | null): HTMLElement | null {
  if (v === null) return null
  const arredondado = Number(v.toFixed(2))
  const classe = arredondado > 0 ? 'alta' : arredondado < 0 ? 'baixa' : 'estavel'
  const seta = { alta: '▲', baixa: '▼', estavel: '' }[classe]
  return h('span', { className: `variacao ${classe}` },
    seta && h('span', { ariaHidden: 'true' }, `${seta} `),
    `${arredondado > 0 ? '+' : ''}${numero(arredondado, 2)}%`)
}

/** Linha clicável de cotação, usada nos favoritos e nas altas e baixas. */
export function linhaCotacao(c: Cotacao, abrir: (id: string) => void): HTMLButtonElement {
  return h('button', { type: 'button', className: 'linha', onclick: () => abrir(c.id) },
    h('span', { className: 'quem' }, h('b', {}, c.simbolo), h('small', { title: c.nome }, c.erro ?? c.nome)),
    h('span', { className: 'quanto' }, formatar(c.valor, c.formato), variacao(c.variacao)))
}

export function quando(t: number): string {
  const minutos = Math.max(0, Math.round((Date.now() / 1000 - t) / 60))
  if (minutos < 1) return 'agora'
  if (minutos < 60) return `há ${minutos} min`
  if (minutos < 24 * 60) return `há ${Math.floor(minutos / 60)} h`
  return new Date(t * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}
