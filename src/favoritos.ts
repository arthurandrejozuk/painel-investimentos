const CHAVE = 'painel:favoritos'
const INICIAIS = ['acao:PETR4', 'acao:VALE3', 'acao:ITUB4', 'cripto:ethereum']

function ler(): string[] {
  try {
    const salvo: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? 'null')
    if (Array.isArray(salvo)) return salvo.filter((i): i is string => typeof i === 'string')
  } catch {
    // Dados corrompidos ou armazenamento bloqueado: usa a lista inicial.
  }
  return INICIAIS
}

let ids = ler()

export const favoritos = () => ids
export const ehFavorito = (id: string) => ids.includes(id)

export function alternarFavorito(id: string) {
  ids = ehFavorito(id) ? ids.filter((i) => i !== id) : [...ids, id].slice(-30)
  try {
    localStorage.setItem(CHAVE, JSON.stringify(ids))
  } catch {
    // Sem armazenamento, os favoritos valem só até fechar a página.
  }
}
