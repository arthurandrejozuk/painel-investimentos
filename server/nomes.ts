const GENERICAS = new Set([
  'cia', 'companhia', 'bco', 'banco', 'grupo', 'empresa', 'centrais', 'petroleo', 'brasil', 'brasileiro',
  'brasileira', 'energia', 'energetica', 'log', 'and', 'participacoes', 'holding', 'distribuidora',
])

/** Palavras que identificam uma empresa, sem acentos e sem termos genéricos. */
export const palavras = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length >= 3 && !GENERICAS.has(x))
