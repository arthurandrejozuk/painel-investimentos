// Formato único: todas as fontes são convertidas para estes tipos.

export type Formato = 'reais' | 'pontos' | 'percentual'
export type Periodo = '1d' | '1s' | '1m' | '6m' | '1a' | '5a'

export interface Cotacao {
  /** Ex.: "acao:PETR4", "moeda:USD", "cripto:bitcoin", "taxa:selic" */
  id: string
  simbolo: string
  nome: string
  valor: number | null
  formato: Formato
  /** Variação do dia em %. Nula para taxas. */
  variacao: number | null
  nota: string
  erro?: string
}

export interface Ponto {
  /** Segundos desde 1970 (UTC) */
  t: number
  v: number
}

export interface Historico {
  id: string
  periodo: Periodo
  periodos: Periodo[]
  cotacao: Cotacao
  pontos: Ponto[]
  fonte: string
  /** Explica por que não há gráfico, quando for o caso. */
  aviso?: string
}

export interface Mercado {
  altas: Cotacao[]
  baixas: Cotacao[]
}

export interface ItemBusca {
  id: string
  simbolo: string
  nome: string
  tipo: string
}

export interface Noticia {
  titulo: string
  link: string
  fonte: string
  /** Publicação, em segundos desde 1970 (UTC) */
  t: number
}

export interface EstadoIa {
  pronta: boolean
  modelo?: string
  /** Modelos de conversa instalados no Ollama desta pessoa */
  modelos: string[]
  /** O que fazer quando a IA não está disponível. */
  aviso?: string
  /** Página que ajuda a resolver o aviso */
  link?: FonteIa
}

export interface MensagemIa {
  autor: 'pessoa' | 'ia'
  texto: string
}

export interface PedidoIa {
  mensagens: MensagemIa[]
  /** Ativo e período abertos no gráfico */
  ativo: string
  periodo: Periodo
  favoritos: string[]
  /** Modelo escolhido pela pessoa; sem ele, o painel escolhe */
  modelo?: string
}

export interface FonteIa {
  nome: string
  link: string
}

/** A resposta chega aos poucos, um destes por linha. */
export type ParteIa = { fontes: FonteIa[] } | { texto: string } | { erro: string } | { fim: true }
