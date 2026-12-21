export type V3 = [number, number, number]

/** Triângulos com a normal para fora. `posicoes` guarda x, y, z em sequência, em mm. */
export interface Malha {
  posicoes: Float64Array
  indices: Uint32Array
}

/** Medidas em mm. Eixos: x do nariz (0) à cauda, y para os lados, z para cima. */
export interface FormaCorpo {
  comprimento: number
  altura: number
  largura: number
  /** 0 a 1: onde fica o ponto mais alto, a partir do nariz. */
  pico: number
  /** 0,5 = arredondado como elipse; maior = mais pontudo. */
  nariz: number
  cauda: number
  /** Fração da altura abaixo do eixo; 0,5 = dorso e ventre iguais. */
  ventre: number
  /** Meio de cada articulação, do nariz (0) à cauda (1), em ordem. Sem isto, o corpo é inteiro. */
  cortes?: number[]
  barbela?: Barbela
}

/** Placa que sai da barriga, para a frente e para baixo. */
export interface Barbela {
  comprimento: number
  largura: number
  /** Graus entre ela e o corpo: 0 seguiria reto para a frente, 90 aponta para baixo. */
  angulo: number
}

/**
 * Articulação, em mm. O pino de aço fica em pé dentro da parte da frente, `pino` antes do meio do vão.
 * As duas faces se afastam para os lados, para a parte de trás poder virar.
 */
export const VAO = { pino: 2.6, meio: 0.4, abre: Math.tan((15 * Math.PI) / 180) }

/** Tamanho da seção em `u` (0 no nariz, 1 na cauda), relativo ao ponto mais alto. */
export function raioRelativo(f: FormaCorpo, u: number): number {
  const naFrente = u < f.pico
  const s = naFrente ? u / f.pico : (1 - u) / (1 - f.pico)
  return (1 - (1 - s) ** 2) ** (naFrente ? f.nariz : f.cauda)
}

/** Do eixo até o dorso (z > 0) ou até o ventre, no ponto mais alto. */
export const alturaDoLado = (f: FormaCorpo, z: number) => f.altura * (z > 0 ? 1 - f.ventre : f.ventre)

export const partes = (f: FormaCorpo) => (f.cortes?.length ?? 0) + 1
/** Em que parte do corpo fica o ponto a `x` mm do nariz: 0 é a da frente. */
export const parteDe = (f: FormaCorpo, x: number) => (f.cortes ?? []).filter((c) => x > c * f.comprimento).length

/** Onde a parte `k` começa e termina, em mm, a `y` do plano do meio. */
export function pontas(f: FormaCorpo, k: number, y: number): [number, number] {
  const cortes = f.cortes ?? [], recuo = VAO.meio + Math.abs(y) * VAO.abre
  return [k ? cortes[k - 1] * f.comprimento + recuo : 0, k < cortes.length ? cortes[k] * f.comprimento - recuo : f.comprimento]
}

/** Altura dos dois olhais de uma articulação, acima e abaixo do eixo. */
export const alturaDosOlhais = (f: FormaCorpo, corte: number) => 0.42 * Math.min(alturaDoLado(f, 1), alturaDoLado(f, -1)) * raioRelativo(f, corte)

/** As faces da articulação são planas: o anel da ponta fica nela, e o centro da face fecha a malha. */
export function gerarParte(f: FormaCorpo, k: number, aneis: number, lados: number): Malha {
  const cortes = f.cortes ?? []
  const frente = k ? 1 : 0, tras = k < cortes.length ? 1 : 0
  const meia = f.largura / 2
  const [raioFrente, raioTras] = [frente ? raioRelativo(f, cortes[k - 1]) : 0, tras ? raioRelativo(f, cortes[k]) : 0]
  const [inicio, fim] = pontas(f, k, 0)
  const posicoes = [inicio, 0, 0]
  /** De onde a onde vai cada fileira do casco: na face inclinada, muda com a distância ao meio. */
  const fileiras = Array.from({ length: lados }, (_, j) => {
    const y = meia * Math.cos((2 * Math.PI * j) / lados)
    return [pontas(f, k, y * raioFrente)[0], pontas(f, k, y * raioTras)[1]]
  })
  for (let i = 1; i < aneis; i++) {
    // Espaçamento em cosseno: mais anéis nas pontas, onde a curva é mais fechada.
    const s = (1 - Math.cos((Math.PI * (i - frente)) / (aneis - frente - tras))) / 2
    for (let j = 0; j < lados; j++) {
      const angulo = (2 * Math.PI * j) / lados
      const y = meia * Math.cos(angulo), z = Math.sin(angulo)
      const x = fileiras[j][0] * (1 - s) + fileiras[j][1] * s
      const r = raioRelativo(f, x / f.comprimento)
      posicoes.push(x, y * r, alturaDoLado(f, z) * r * z)
    }
  }
  const ultimo = posicoes.length / 3
  posicoes.push(fim, 0, 0)

  const vertice = (anel: number, lado: number) => 1 + (anel - 1) * lados + (lado % lados)
  const indices: number[] = []
  for (let j = 0; j < lados; j++) {
    indices.push(0, vertice(1, j + 1), vertice(1, j))
    indices.push(ultimo, vertice(aneis - 1, j), vertice(aneis - 1, j + 1))
    for (let i = 1; i < aneis - 1; i++) {
      indices.push(vertice(i, j), vertice(i, j + 1), vertice(i + 1, j + 1))
      indices.push(vertice(i, j), vertice(i + 1, j + 1), vertice(i + 1, j))
    }
  }
  return { posicoes: Float64Array.from(posicoes), indices: Uint32Array.from(indices) }
}

/** O corpo todo. Articulado, são partes fechadas e separadas, que dividem os anéis entre si. */
export function gerarMalha(f: FormaCorpo, aneis = 48, lados = 48): Malha {
  const n = partes(f)
  if (n === 1) return gerarParte(f, 0, aneis, lados)
  const malhas = Array.from({ length: n }, (_, k) => gerarParte(f, k, Math.ceil(aneis / n) + 4, lados))
  let antes = 0
  const indices = malhas.flatMap((m) => { const base = antes; antes += m.posicoes.length / 3; return Array.from(m.indices, (i) => i + base) })
  return { posicoes: Float64Array.from(malhas.flatMap((m) => Array.from(m.posicoes))), indices: Uint32Array.from(indices) }
}

export function dentroDoCorpo(f: FormaCorpo, [x, y, z]: V3): boolean {
  const u = x / f.comprimento
  if (!(u > 0 && u < 1)) return false
  if (f.cortes?.some((c) => Math.abs(x - c * f.comprimento) < VAO.meio + Math.abs(y) * VAO.abre)) return false
  const r = raioRelativo(f, u)
  return (y / ((f.largura / 2) * r)) ** 2 + (z / (alturaDoLado(f, z) * r)) ** 2 < 1
}
