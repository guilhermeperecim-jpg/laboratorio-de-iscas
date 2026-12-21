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
}

/** Tamanho da seção em `u` (0 no nariz, 1 na cauda), relativo ao ponto mais alto. */
export function raioRelativo(f: FormaCorpo, u: number): number {
  const naFrente = u < f.pico
  const s = naFrente ? u / f.pico : (1 - u) / (1 - f.pico)
  return (1 - (1 - s) ** 2) ** (naFrente ? f.nariz : f.cauda)
}

/** Do eixo até o dorso (z > 0) ou até o ventre, no ponto mais alto. */
export const alturaDoLado = (f: FormaCorpo, z: number) => f.altura * (z > 0 ? 1 - f.ventre : f.ventre)

export function gerarMalha(f: FormaCorpo, aneis = 48, lados = 48): Malha {
  const posicoes = [0, 0, 0]
  for (let i = 1; i < aneis; i++) {
    // Espaçamento em cosseno: mais anéis nas pontas, onde a curva é mais fechada.
    const u = (1 - Math.cos((Math.PI * i) / aneis)) / 2
    const r = raioRelativo(f, u)
    for (let j = 0; j < lados; j++) {
      const angulo = (2 * Math.PI * j) / lados
      const z = Math.sin(angulo)
      posicoes.push(u * f.comprimento, (f.largura / 2) * r * Math.cos(angulo), alturaDoLado(f, z) * r * z)
    }
  }
  const pontaCauda = posicoes.length / 3
  posicoes.push(f.comprimento, 0, 0)

  const vertice = (anel: number, lado: number) => 1 + (anel - 1) * lados + (lado % lados)
  const indices: number[] = []
  for (let j = 0; j < lados; j++) {
    indices.push(0, vertice(1, j + 1), vertice(1, j))
    indices.push(pontaCauda, vertice(aneis - 1, j), vertice(aneis - 1, j + 1))
    for (let i = 1; i < aneis - 1; i++) {
      indices.push(vertice(i, j), vertice(i, j + 1), vertice(i + 1, j + 1))
      indices.push(vertice(i, j), vertice(i + 1, j + 1), vertice(i + 1, j))
    }
  }
  return { posicoes: Float64Array.from(posicoes), indices: Uint32Array.from(indices) }
}

export function dentroDoCorpo(f: FormaCorpo, [x, y, z]: V3): boolean {
  const u = x / f.comprimento
  if (!(u > 0 && u < 1)) return false
  const r = raioRelativo(f, u)
  return (y / ((f.largura / 2) * r)) ** 2 + (z / (alturaDoLado(f, z) * r)) ** 2 < 1
}
