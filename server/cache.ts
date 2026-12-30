interface Entrada {
  valor?: unknown
  expira: number
  emAndamento?: Promise<unknown>
}

const entradas = new Map<string, Entrada>()
const MAXIMO = 500

/**
 * Guarda o resultado por `segundos`. Pedidos simultâneos compartilham a mesma
 * consulta e, se a fonte falhar, o último valor bom continua sendo usado.
 */
export async function comCache<T>(chave: string, segundos: number, buscar: () => Promise<T>): Promise<T> {
  const atual = entradas.get(chave)
  if (atual?.emAndamento) return atual.emAndamento as Promise<T>
  if (atual && atual.expira > Date.now()) return atual.valor as T

  const emAndamento = buscar()
    .then((valor) => {
      entradas.delete(chave)
      entradas.set(chave, { valor, expira: Date.now() + segundos * 1000 })
      if (entradas.size > MAXIMO) entradas.delete(entradas.keys().next().value!)
      return valor
    })
    .catch((erro) => {
      if (atual && 'valor' in atual) {
        // Tenta de novo daqui a 30 s em vez de insistir a cada pedido.
        entradas.set(chave, { valor: atual.valor, expira: Date.now() + 30_000 })
        return atual.valor as T
      }
      entradas.delete(chave)
      throw erro
    })
  entradas.set(chave, { ...atual, expira: 0, emAndamento })
  return emAndamento
}
