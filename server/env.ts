import { existsSync } from 'node:fs'

/** Lê o .env da pasta do projeto, se existir. */
export function carregarEnv() {
  if (existsSync('.env')) process.loadEnvFile('.env')
}
