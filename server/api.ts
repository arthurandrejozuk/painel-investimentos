import type { IncomingMessage, ServerResponse } from 'node:http'
import { busca, cotar, cotarVarios, historico, mensagem, resumo } from './dados.ts'
import { altasEBaixas } from './fontes/brapi.ts'
import { ultimasNoticias } from './fontes/noticias.ts'
import { ErroFonte } from './http.ts'
import { aquecerIa, estadoIa, responderIa } from './ia.ts'

/** Atende /api/*. Devolve false quando o endereço não é da API. */
export async function atenderApi(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (!url.pathname.startsWith('/api/')) return false

  const responder = (status: number, corpo: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(corpo))
  }
  try {
    if (url.pathname === '/api/ia' && req.method === 'POST') {
      await responderIa(req, res)
      return true
    }
    if (req.method !== 'GET') throw new ErroFonte('Método não permitido', 405)
    switch (url.pathname) {
      case '/api/painel':
        responder(200, { painel: true })
        break
      case '/api/resumo':
        responder(200, await resumo())
        break
      case '/api/mercado':
        responder(200, await altasEBaixas())
        break
      case '/api/noticias':
        responder(200, await ultimasNoticias())
        break
      case '/api/historico':
        responder(200, await historico(url.searchParams.get('id') ?? '', url.searchParams.get('periodo')))
        break
      case '/api/cotacoes': {
        const ids = [...new Set((url.searchParams.get('ids') ?? '').split(',').filter(Boolean))].slice(0, 30)
        responder(200, await cotarVarios(ids.map((id) => [id, id.split(':')[1] ?? id, () => cotar(id)])))
        break
      }
      case '/api/ia/estado': {
        const estado = await estadoIa(url.searchParams.get('modelo'))
        if (estado.modelo) aquecerIa(estado.modelo)
        responder(200, estado)
        break
      }
      case '/api/busca':
        responder(200, await busca(url.searchParams.get('q') ?? ''))
        break
      default:
        throw new ErroFonte('Endereço não encontrado', 404)
    }
  } catch (erro) {
    if (!(erro instanceof ErroFonte)) console.error(erro)
    if (!res.headersSent) responder(erro instanceof ErroFonte ? erro.status : 500, { erro: mensagem(erro) })
    else res.end()
  }
  return true
}
