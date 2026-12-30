// Servidor de produção: entrega a pasta dist/ e a API. Em desenvolvimento, quem faz isso é o Vite.
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { atenderApi } from './api.ts'
import { carregarEnv } from './env.ts'

carregarEnv()
const DIST = resolve('dist')
const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}

const servidor = createServer(async (req, res) => {
  try {
    if (await atenderApi(req, res)) return
    const caminho = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)
    const arquivo = resolve(join(DIST, caminho === '/' ? 'index.html' : caminho))
    if (!arquivo.startsWith(DIST + sep)) throw new Error('fora da pasta')
    const conteudo = await readFile(arquivo)
    res.writeHead(200, { 'Content-Type': TIPOS[extname(arquivo)] ?? 'application/octet-stream' })
    res.end(conteudo)
  } catch {
    if (!res.headersSent) res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Não encontrado')
  }
})

const porta = Number(process.env.PORT) || 3000
servidor.listen(porta, '127.0.0.1', () => console.log(`Painel em http://localhost:${porta}`))
