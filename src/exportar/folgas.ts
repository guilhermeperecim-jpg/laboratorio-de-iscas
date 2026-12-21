/** Medidas que dependem da impressora, em mm. `pitao` e `pino` são diâmetros de furo; `chumbo` e `barbela` são quanto o lugar passa da peça. */
export interface Folgas { pitao: number; pino: number; chumbo: number; barbela: number }

/** Da mais justa à mais larga: as quatro colunas da peça de teste. O pino é um pedaço de filamento de 1,75 mm. */
export const OPCOES = { pitao: [1, 1.2, 1.4, 1.6], pino: [1.8, 2, 2.2, 2.4], chumbo: [0.1, 0.3, 0.5, 0.7], barbela: [0.1, 0.3, 0.5, 0.7] } satisfies Record<keyof Folgas, number[]>
export const FOLGAS: Folgas = { pitao: 1.2, pino: 2, chumbo: 0.3, barbela: 0.3 }

export function lerFolgas(texto: string | null): Folgas {
  try {
    const { pitao, pino, chumbo, barbela = FOLGAS.barbela } = JSON.parse(texto!)
    if (OPCOES.pitao.includes(pitao) && OPCOES.pino.includes(pino) && OPCOES.chumbo.includes(chumbo) && OPCOES.barbela.includes(barbela)) return { pitao, pino, chumbo, barbela }
  } catch { /* vale o padrão */ }
  return FOLGAS
}
