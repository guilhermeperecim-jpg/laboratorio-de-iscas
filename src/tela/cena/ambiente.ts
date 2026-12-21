export type CorDaAgua = 'limpa' | 'verde' | 'cha' | 'barrenta' | 'azul'
export type Luz = 'dia' | 'noite'
/** Vermelho, verde e azul, de 0 a 1. */
export type Cor = readonly [number, number, number]

/** De quão longe a isca é vista, em metros. */
const DISTANCIA = 0.1

interface Agua {
  /** Cor da água perto da superfície, no meio e no fundo da tela. */
  raso: Cor; meio: Cor; fundo: Cor
  /** Fundura (m) em que o disco de Secchi some: a medida usual de transparência. */
  secchi: number
  /** Quanto cada cor some em relação à média: a água cor de chá come o azul. */
  some: Cor
}

/** A barrenta e a limpa estão nas faixas publicadas para rios da Amazônia (0,2 a 0,6 m e 1,5 a 4 m); as outras são estimativas. */
export const AGUAS: Record<CorDaAgua, Agua> = {
  limpa: { raso: [0.42, 0.66, 0.62], meio: [0.17, 0.41, 0.41], fundo: [0.05, 0.19, 0.21], secchi: 2.4, some: [1.25, 0.8, 0.95] },
  verde: { raso: [0.52, 0.62, 0.24], meio: [0.27, 0.39, 0.12], fundo: [0.09, 0.16, 0.04], secchi: 0.8, some: [1.15, 0.65, 1.2] },
  cha: { raso: [0.765, 0.55, 0.24], meio: [0.51, 0.31, 0.115], fundo: [0.2, 0.095, 0.035], secchi: 1, some: [0.6, 1, 1.4] },
  barrenta: { raso: [0.67, 0.53, 0.38], meio: [0.5, 0.36, 0.23], fundo: [0.3, 0.2, 0.12], secchi: 0.4, some: [0.85, 1, 1.15] },
  azul: { raso: [0.24, 0.58, 0.78], meio: [0.09, 0.35, 0.58], fundo: [0.02, 0.13, 0.29], secchi: 10, some: [1.9, 0.7, 0.4] },
}

/** Tudo o que muda na cena com a cor da água e a luz. As cores são as da tela. */
export function ambiente(qual: CorDaAgua, luz: Luz) {
  const a = AGUAS[qual]
  const noite = luz === 'noite'
  const mudar = (c: Cor, f: (v: number, i: number) => number) => c.map(f) as unknown as Cor
  // O disco some quando (perda até o olho + perda da luz que desce) × fundura chega perto de 8,5; a primeira pesa uns 80%.
  const perda = 8.5 / a.secchi
  const ida = mudar(a.some, (s) => Math.exp(-0.8 * perda * s * DISTANCIA))
  const escurecer = (c: Cor) => (noite ? mudar(c, (v, i) => v * [0.13, 0.17, 0.24][i]) : c)
  const turva = 1 - (ida[0] + ida[1] + ida[2]) / 3
  return {
    ceuAlto: noite ? [0.03, 0.065, 0.11] : [0.815, 0.875, 0.91],
    ceuBaixo: noite ? [0.1, 0.17, 0.24] : [0.945, 0.965, 0.965],
    raso: escurecer(a.raso), meio: escurecer(a.meio), fundo: escurecer(a.fundo),
    /** Fração da luz da isca que chega ao olho. A lanterna sai de perto do olho: a luz dela atravessa a água duas vezes. */
    passa: noite ? mudar(ida, (v) => v * v) : ida,
    /** Perda da luz do dia por mm de fundura. */
    desce: mudar(a.some, (s) => (noite ? 0 : (0.2 * perda * s) / 1000)),
    /** Água que a lanterna acende: quanto mais turva, mais clara. */
    clarao: mudar(a.raso, (v) => (noite ? v * turva * 0.9 : 0)),
    linha: noite ? [0.45, 0.55, 0.62] : [1, 0.98, 0.91],
    traco: noite ? [1, 0.965, 0.875] : [0.086, 0.149, 0.18],
  } satisfies Record<string, Cor>
}
export type Ambiente = ReturnType<typeof ambiente>
