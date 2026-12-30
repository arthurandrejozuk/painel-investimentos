import type { ItemBusca } from '../shared/tipos.ts'
import { $, api, h, textoErro } from './util.ts'

export function iniciarBusca(abrir: (id: string) => void) {
  const campo = $<HTMLInputElement>('busca')
  const lista = $('resultados')
  let espera = 0
  let pedido = 0
  let marcado = -1

  const opcoes = () => [...lista.querySelectorAll<HTMLElement>('[role=option]')]

  function fechar() {
    pedido++
    clearTimeout(espera)
    lista.hidden = true
    marcado = -1
    campo.setAttribute('aria-expanded', 'false')
    campo.removeAttribute('aria-activedescendant')
  }
  function mostrar(...itens: HTMLElement[]) {
    lista.replaceChildren(...itens)
    lista.hidden = false
    marcado = -1
    campo.setAttribute('aria-expanded', 'true')
    campo.removeAttribute('aria-activedescendant')
  }
  function marcar(i: number) {
    const todas = opcoes()
    if (!todas.length) return
    marcado = (i + todas.length) % todas.length
    todas.forEach((o, n) => o.setAttribute('aria-selected', String(n === marcado)))
    todas[marcado].scrollIntoView({ block: 'nearest' })
    campo.setAttribute('aria-activedescendant', todas[marcado].id)
  }
  const recado = (texto: string) => {
    const li = h('li', { className: 'recado' }, texto)
    li.setAttribute('role', 'presentation')
    return li
  }

  async function buscar() {
    const termo = campo.value.trim()
    if (termo.length < 2) return fechar()
    const meu = ++pedido
    try {
      const itens = await api<ItemBusca[]>(`/api/busca?q=${encodeURIComponent(termo)}`)
      if (meu !== pedido) return
      if (!itens.length) return mostrar(recado('Nenhum ativo encontrado'))
      mostrar(...itens.map((item, i) => {
        const li = h('li', { id: `opcao-${i}` }, h('b', {}, item.simbolo), h('span', {}, item.nome), h('small', {}, item.tipo))
        li.setAttribute('role', 'option')
        li.setAttribute('aria-selected', 'false')
        // mousedown: escolhe antes de o campo perder o foco.
        li.addEventListener('mousedown', (e) => {
          e.preventDefault()
          campo.value = ''
          fechar()
          abrir(item.id)
        })
        return li
      }))
    } catch (e) {
      if (meu === pedido) mostrar(recado(textoErro(e)))
    }
  }

  campo.addEventListener('input', () => {
    clearTimeout(espera)
    espera = window.setTimeout(buscar, 300)
  })
  campo.addEventListener('blur', fechar)
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fechar()
    else if (e.key === 'ArrowDown') { e.preventDefault(); marcar(marcado + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); marcar(marcado < 0 ? -1 : marcado - 1) }
    else if (e.key === 'Enter') opcoes()[Math.max(marcado, 0)]?.dispatchEvent(new MouseEvent('mousedown', { cancelable: true }))
  })
}
