import type { EstadoIa, FonteIa, MensagemIa, ParteIa, PedidoIa } from '../shared/tipos.ts'
import { favoritos } from './favoritos.ts'
import { ativoAtual, nomeAtual, periodoAtual } from './grafico.ts'
import { $, api, h, textoErro } from './util.ts'

const CHAVE_MODELO = 'painel:modelo'
const mensagens: MensagemIa[] = []
let emCurso: AbortController | null = null

const painel = $('ia')
const conversa = $('conversa')
const campo = $<HTMLTextAreaElement>('pergunta')
const botaoAbrir = $('abrir-ia')
const botaoEnviar = $('enviar-ia')
const botaoLimpar = $('limpar-ia')

const seletor = $<HTMLSelectElement>('modelo-ia')
let modelo = lerModelo()

function lerModelo(): string {
  try {
    return localStorage.getItem(CHAVE_MODELO) ?? ''
  } catch {
    return ''
  }
}

/** Mostra **negrito** sem usar HTML vindo do modelo. */
function escrever(alvo: HTMLElement, texto: string) {
  alvo.replaceChildren(...texto.trimStart().split('**').map((parte, i) => (i % 2 ? h('b', {}, parte) : parte)))
}

const noFim = () => conversa.scrollHeight - conversa.scrollTop - conversa.clientHeight < 60
const descer = () => { conversa.scrollTop = conversa.scrollHeight }

function mostrarSugestoes() {
  const acao = ativoAtual().startsWith('acao:')
  const sugestoes = [
    acao ? `O que faz a empresa ${nomeAtual()}?` : `O que é ${nomeAtual()}?`,
    'O que este gráfico mostra?',
    'O que significam Selic e IPCA para mim?',
    'Resuma o momento do mercado',
  ]
  conversa.replaceChildren(
    h('p', {}, 'Pergunte o que significa qualquer informação do painel ou o que uma empresa faz.'),
    ...sugestoes.map((s) => h('button', { type: 'button', className: 'sugestao', onclick: () => void perguntar(s) }, s)),
  )
}

async function conferirEstado(): Promise<boolean> {
  let estado: EstadoIa
  try {
    estado = await api<EstadoIa>(`/api/ia/estado?modelo=${encodeURIComponent(modelo)}`)
  } catch (e) {
    estado = { pronta: false, modelos: [], aviso: textoErro(e) }
  }
  $('escolha-modelo').hidden = !estado.pronta
  seletor.replaceChildren(...estado.modelos.map((m) => new Option(m, m, false, m === estado.modelo)))
  conversa.querySelector('.ia-desligada')?.remove()
  if (!estado.pronta) {
    conversa.prepend(h('div', { className: 'ia-desligada' },
      h('p', {}, estado.aviso ?? 'A IA não está disponível.'),
      h('div', { className: 'ia-passos' },
        estado.link ? h('a', { href: estado.link.link, target: '_blank', rel: 'noopener noreferrer' }, estado.link.nome) : null,
        h('button', { type: 'button', className: 'mais', onclick: () => void conferirEstado() }, 'Tentar de novo'))))
  }
  return estado.pronta
}

function abrir() {
  painel.hidden = false
  botaoAbrir.hidden = true
  botaoAbrir.setAttribute('aria-expanded', 'true')
  if (!mensagens.length && !emCurso) mostrarSugestoes()
  void conferirEstado()
  campo.focus()
}

function fechar() {
  painel.hidden = true
  botaoAbrir.hidden = false
  botaoAbrir.setAttribute('aria-expanded', 'false')
  botaoAbrir.focus()
}

function ocupado(sim: boolean) {
  botaoEnviar.textContent = sim ? 'Parar' : 'Enviar'
  botaoLimpar.hidden = sim || !mensagens.length
  seletor.disabled = sim
}

async function perguntar(texto: string) {
  texto = texto.trim()
  if (!texto || emCurso) return
  const controle = (emCurso = new AbortController())
  if (!mensagens.length) conversa.replaceChildren()
  mensagens.push({ autor: 'pessoa', texto })
  const resposta = h('p', { className: 'ia-texto' }, 'Pensando…')
  const bloco = h('div', { className: 'ia-resposta' }, resposta)
  conversa.append(h('p', { className: 'ia-pergunta' }, texto), bloco)
  ocupado(true)
  descer()

  let recebido = ''
  let fontes: FonteIa[] = []
  let falha = ''
  try {
    const pedido: PedidoIa = { mensagens, ativo: ativoAtual(), periodo: periodoAtual(), favoritos: favoritos(), modelo: modelo || undefined }
    const r = await fetch('/api/ia', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pedido),
      signal: controle.signal,
    })
    if (!r.ok || !r.body) throw new Error((await r.json().catch(() => null))?.erro ?? 'A IA não respondeu')
    const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader()
    let resto = ''
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      const linhas = (resto + value).split('\n')
      resto = linhas.pop()!
      for (const l of linhas) {
        const parte = JSON.parse(l) as ParteIa
        if ('texto' in parte) recebido += parte.texto
        else if ('fontes' in parte) fontes = parte.fontes
        else if ('erro' in parte) falha = parte.erro
      }
      if (recebido) {
        const seguir = noFim()
        escrever(resposta, recebido)
        if (seguir) descer()
      }
    }
    if (!recebido && !falha) falha = 'A IA não conseguiu responder. Tente reformular a pergunta.'
  } catch (e) {
    falha = controle.signal.aborted ? 'Resposta interrompida.' : e instanceof TypeError ? 'Sem conexão com o servidor do painel' : textoErro(e)
  }

  emCurso = null
  if (recebido) {
    mensagens.push({ autor: 'ia', texto: recebido })
    if (fontes.length) {
      bloco.append(h('p', { className: 'nota' }, 'Sobre a empresa: ',
        ...fontes.flatMap((f, i) => [i ? ', ' : '', h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, f.nome)])))
    }
  } else {
    mensagens.pop() // Pergunta sem resposta não entra no histórico.
    resposta.remove()
  }
  if (falha) bloco.append(h('p', { className: 'nota' }, falha))
  ocupado(false)
  descer()
}

export function iniciarIa() {
  botaoAbrir.addEventListener('click', abrir)
  $('fechar-ia').addEventListener('click', fechar)
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar() })
  botaoLimpar.addEventListener('click', () => {
    mensagens.length = 0
    botaoLimpar.hidden = true
    mostrarSugestoes()
    campo.focus()
  })
  seletor.addEventListener('change', () => {
    modelo = seletor.value
    try {
      localStorage.setItem(CHAVE_MODELO, modelo)
    } catch {
      // Sem armazenamento, a escolha vale até fechar a página.
    }
    void conferirEstado() // Já carrega o modelo escolhido.
  })
  $('explicar').addEventListener('click', () => {
    abrir()
    const acao = ativoAtual().startsWith('acao:')
    void perguntar(acao
      ? `O que é ${nomeAtual()}, o que essa empresa ou fundo faz e o que as informações do gráfico significam?`
      : `O que é ${nomeAtual()} e o que as informações do gráfico significam?`)
  })
  const enviar = () => {
    if (emCurso) return emCurso.abort()
    const texto = campo.value
    campo.value = ''
    void perguntar(texto)
  }
  $('form-ia').addEventListener('submit', (e) => { e.preventDefault(); enviar() })
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      if (!emCurso) enviar()
    }
  })
}
