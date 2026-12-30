import '@fontsource-variable/archivo'
import './style.css'
import type { Cotacao, Mercado, Noticia } from '../shared/tipos.ts'
import { iniciarBusca } from './busca.ts'
import { alternarFavorito, favoritos } from './favoritos.ts'
import { abrirAtivo, ativoAtual, atualizarGrafico, mostrarFavorito } from './grafico.ts'
import { iniciarIa } from './ia.ts'
import { $, api, formatar, h, linhaCotacao, quando, textoErro, variacao } from './util.ts'

const INTERVALO = 2 * 60_000

function abrir(id: string) {
  void abrirAtivo(id)
  // No celular, o gráfico pode estar fora da tela.
  document.querySelector('.grafico')!.scrollIntoView({ block: 'nearest' })
}

const falha = (e: unknown) => h('p', { className: 'vazio' }, textoErro(e))

/** Mostra só o começo da lista, com um botão para abrir o resto. */
const abertos = new Set<string>()
function comVerMais(chave: string, desenhar: (tudo: boolean) => Node[], redesenhar: () => void): Node[] {
  const tudo = abertos.has(chave)
  const botao = h('button', {
    type: 'button',
    className: 'mais',
    onclick: () => {
      if (tudo) abertos.delete(chave)
      else abertos.add(chave)
      redesenhar()
      $(chave).querySelector<HTMLElement>('.mais')?.focus({ preventScroll: true })
    },
  }, tudo ? 'Ver menos' : 'Ver mais')
  botao.setAttribute('aria-expanded', String(tudo))
  return [...desenhar(tudo), botao]
}

async function carregarResumo() {
  const cotacoes = await api<Cotacao[]>('/api/resumo')
  $('resumo').replaceChildren(...cotacoes.map((c) =>
    h('button', { type: 'button', onclick: () => abrir(c.id) },
      h('span', { className: 'rotulo' }, c.nome),
      h('strong', {}, formatar(c.valor, c.formato)),
      variacao(c.variacao),
      h('small', {}, c.erro ?? c.nota))))
}

let pedidoFavoritos = 0
async function carregarFavoritos() {
  const meu = ++pedidoFavoritos
  const ids = favoritos()
  if (!ids.length) {
    $('favoritos').replaceChildren(h('p', { className: 'vazio' }, 'Abra um ativo e toque em “Favoritar” para acompanhá-lo aqui.'))
    return
  }
  const cotacoes = await api<Cotacao[]>(`/api/cotacoes?ids=${encodeURIComponent(ids.join(','))}`)
  if (meu !== pedidoFavoritos) return
  $('favoritos').replaceChildren(...cotacoes.map((c) => linhaCotacao(c, abrir)))
}

async function carregarNoticias() {
  const noticias = await api<Noticia[]>('/api/noticias')
  const desenhar = () => $('noticias').replaceChildren(...comVerMais('noticias', (tudo) =>
    noticias.slice(0, tudo ? 30 : 5).map((n) =>
      h('a', { className: 'noticia', href: n.link, target: '_blank', rel: 'noopener noreferrer' },
        h('span', {}, n.titulo),
        h('small', {}, `${n.fonte}, ${quando(n.t)}`))), desenhar))
  desenhar()
}

async function carregarMercado() {
  const { altas, baixas } = await api<Mercado>('/api/mercado')
  const desenhar = () => $('mercado').replaceChildren(...comVerMais('mercado', (tudo) => {
    const n = tudo ? 6 : 3
    const grupo = (titulo: string, itens: Cotacao[]) =>
      h('div', {}, h('h3', {}, titulo), ...itens.slice(0, n).map((c) => linhaCotacao(c, abrir)))
    return [grupo('Maiores altas', altas), grupo('Maiores baixas', baixas)]
  }, desenhar))
  desenhar()
}

const PARTES: [alvo: string, carregar: () => Promise<void>][] = [
  ['resumo', carregarResumo],
  ['favoritos', carregarFavoritos],
  ['noticias', carregarNoticias],
  ['mercado', carregarMercado],
]

let ultima = 0
async function atualizarTudo(primeira = false) {
  ultima = Date.now()
  const resultados = await Promise.all([
    ...PARTES.map(([alvo, carregar]) => carregar().then(() => true, (e) => {
      // Se já havia dados na tela, eles ficam; o rodapé avisa da falha.
      if (primeira || !$(alvo).childElementCount) $(alvo).replaceChildren(falha(e))
      return false
    })),
    (primeira ? abrirAtivo(ativoAtual()) : atualizarGrafico()).then(() => true),
  ])
  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  $('atualizado').textContent = resultados.every(Boolean)
    ? `Atualizado às ${hora}. A página se atualiza a cada 2 minutos.`
    : `Parte dos dados não pôde ser atualizada às ${hora}. Nova tentativa em 2 minutos.`
}

$('favoritar').addEventListener('click', () => {
  alternarFavorito(ativoAtual())
  mostrarFavorito()
  carregarFavoritos().catch((e) => $('favoritos').replaceChildren(falha(e)))
})
iniciarBusca(abrir)
iniciarIa()
void atualizarTudo(true)

// Só atualiza com a aba visível, para não gastar as consultas gratuitas à toa.
const talvezAtualizar = () => {
  if (!document.hidden && Date.now() - ultima >= INTERVALO) void atualizarTudo()
}
setInterval(talvezAtualizar, 10_000)
document.addEventListener('visibilitychange', talvezAtualizar)
