import { AreaSeries, ColorType, createChart, type Time, type UTCTimestamp } from 'lightweight-charts'
import type { Historico, Periodo } from '../shared/tipos.ts'
import { ehFavorito } from './favoritos.ts'
import { $, api, formatar, h, textoErro, variacao } from './util.ts'

const NOMES: Record<Periodo, string> = {
  '1d': '1 dia', '1s': '1 semana', '1m': '1 mês', '6m': '6 meses', '1a': '1 ano', '5a': '5 anos',
}
const FUSO = 'America/Sao_Paulo'

let atual = { id: 'acao:PETR4', periodo: '1m' as Periodo }
let dados: Historico | null = null
let pedido = 0

export const ativoAtual = () => atual.id
export const periodoAtual = () => dados?.periodo ?? atual.periodo
/** Nome curto do ativo aberto, para usar em perguntas. */
export const nomeAtual = () => (dados && !atual.id.startsWith('acao:') ? dados.cotacao.nome : atual.id.split(':')[1])

const intradiario = () => dados?.periodo === '1d' || dados?.periodo === '1s'
const dataDe = (t: Time, opcoes: Intl.DateTimeFormatOptions) =>
  new Date((t as number) * 1000).toLocaleString('pt-BR', { timeZone: FUSO, ...opcoes })
const dataCompleta = (t: Time) =>
  dataDe(t, intradiario()
    ? { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' })

const grafico = createChart($('grafico'), {
  autoSize: true,
  localization: { locale: 'pt-BR', timeFormatter: dataCompleta },
  rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.08 } },
  timeScale: {
    borderVisible: false,
    timeVisible: true,
    tickMarkFormatter: (t: Time, tipo: number) =>
      // 0 = ano, 1 = mês, 2 = dia, 3 e 4 = horário
      dataDe(t, tipo === 0 ? { year: 'numeric' }
        : tipo === 1 ? { month: 'short' }
        : tipo === 2 ? { day: '2-digit', month: '2-digit' }
        : { hour: '2-digit', minute: '2-digit' }),
  },
  // Sem zoom pela roda do mouse, para não prender a rolagem da página.
  handleScroll: { mouseWheel: false, vertTouchDrag: false },
  handleScale: { mouseWheel: false },
})
const serie = grafico.addSeries(AreaSeries, { lineWidth: 2, priceLineVisible: false })

function aplicarCores() {
  const css = getComputedStyle(document.documentElement)
  const cor = (nome: string) => css.getPropertyValue(nome).trim()
  grafico.applyOptions({
    layout: {
      background: { type: ColorType.Solid, color: cor('--fundo') },
      textColor: cor('--suave'),
      fontFamily: getComputedStyle(document.body).fontFamily,
      fontSize: 13,
    },
    grid: { vertLines: { visible: false }, horzLines: { color: cor('--linha') } },
  })
  serie.applyOptions({ lineColor: cor('--destaque'), topColor: cor('--area'), bottomColor: 'transparent' })
}
aplicarCores()
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarCores)

export function mostrarFavorito() {
  const botao = $<HTMLButtonElement>('favoritar')
  const sim = ehFavorito(atual.id)
  botao.setAttribute('aria-pressed', String(sim))
  botao.textContent = sim ? '★ Favorito' : '☆ Favoritar'
}

function avisar(texto: string) {
  const aviso = $('grafico-aviso')
  aviso.textContent = texto
  aviso.hidden = !texto
  $('grafico').style.visibility = texto ? 'hidden' : 'visible'
}

function preencherTabela() {
  if (!dados || !$<HTMLDetailsElement>('tabela').open) return
  const { pontos, cotacao } = dados
  $('tabela').querySelector('tbody')!.replaceChildren(
    ...pontos.toReversed().slice(0, 400).map((p) =>
      h('tr', {}, h('td', {}, dataCompleta(p.t as UTCTimestamp)), h('td', {}, formatar(p.v, cotacao.formato)))),
  )
}
$('tabela').addEventListener('toggle', preencherTabela)

function desenhar(d: Historico) {
  const { cotacao: c, pontos } = d
  $('ativo-nome').textContent = c.nome === c.simbolo ? c.nome : `${c.nome} · ${c.simbolo}`
  $('ativo-valor').textContent = formatar(c.valor, c.formato)
  $('ativo-variacao').replaceChildren(variacao(c.variacao) ?? '')
  $('ativo-nota').textContent = c.nota

  $('periodos').replaceChildren(...d.periodos.map((p) => {
    const b = h('button', { type: 'button', onclick: () => abrirAtivo(d.id, p) }, NOMES[p])
    b.setAttribute('aria-pressed', String(p === d.periodo))
    return b
  }))

  serie.applyOptions({
    priceFormat: { type: 'custom', minMove: 0.0001, formatter: (v: number) => formatar(v, c.formato) },
  })
  serie.setData(pontos.map((p) => ({ time: p.t as UTCTimestamp, value: p.v })))
  grafico.timeScale().fitContent()
  avisar(d.aviso ?? '')

  const resumo = $('grafico-resumo')
  $('tabela').hidden = pontos.length < 2
  if (pontos.length < 2) {
    resumo.textContent = `Fonte: ${d.fonte}`
  } else {
    let menor = Infinity
    let maior = -Infinity
    for (const { v } of pontos) {
      menor = Math.min(menor, v)
      maior = Math.max(maior, v)
    }
    const mudou = (pontos.at(-1)!.v / pontos[0].v - 1) * 100
    resumo.replaceChildren(
      `Em ${NOMES[d.periodo]}: mínima ${formatar(menor, c.formato)}, máxima ${formatar(maior, c.formato)}`,
      ...(c.formato === 'percentual' ? [] : [', variação ', variacao(mudou)!]),
      `. Fonte: ${d.fonte}`,
    )
  }
  preencherTabela()
}

export async function abrirAtivo(id: string, periodo: Periodo = atual.periodo, silencioso = false) {
  const meu = ++pedido
  atual = { id, periodo }
  mostrarFavorito()
  $('grafico').setAttribute('aria-busy', 'true')
  try {
    const d = await api<Historico>(`/api/historico?id=${encodeURIComponent(id)}&periodo=${periodo}`)
    if (meu !== pedido) return // Outro ativo foi aberto enquanto este carregava.
    dados = d
    desenhar(d)
  } catch (e) {
    if (meu !== pedido || silencioso) return
    dados = null
    $('ativo-nome').textContent = id.split(':')[1]
    for (const alvo of ['ativo-valor', 'ativo-variacao', 'ativo-nota', 'grafico-resumo']) $(alvo).textContent = ''
    $('tabela').hidden = true
    avisar(textoErro(e))
  } finally {
    if (meu === pedido) $('grafico').removeAttribute('aria-busy')
  }
}

export const atualizarGrafico = () => abrirAtivo(atual.id, atual.periodo, true)
