export class ErroFonte extends Error {
  status: number
  constructor(mensagem: string, status = 502) {
    super(mensagem)
    this.status = status
  }
}

export async function buscarJson<T>(fonte: string, url: string, headers: Record<string, string> = {}): Promise<T> {
  let resposta: Response
  try {
    resposta = await fetch(url, { headers, signal: AbortSignal.timeout(12_000) })
  } catch {
    throw new ErroFonte(`${fonte} não respondeu`)
  }
  if (!resposta.ok) {
    if (resposta.status === 429) throw new ErroFonte(`Limite de consultas de ${fonte} atingido`, 429)
    const corpo = (await resposta.json().catch(() => null)) as { message?: unknown } | null
    const detalhe = typeof corpo?.message === 'string' ? corpo.message : `erro ${resposta.status}`
    throw new ErroFonte(`${fonte}: ${detalhe}`, resposta.status)
  }
  try {
    return (await resposta.json()) as T
  } catch {
    throw new ErroFonte(`${fonte} devolveu uma resposta inválida`)
  }
}
