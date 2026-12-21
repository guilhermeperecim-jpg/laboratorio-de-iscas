import type { Malha, V3 } from '../forma/malha.ts'
import type { Conjunto } from './massa.ts'
import { submerso, volumeTotal } from './volume.ts'

/**
 * `cima` é a vertical vista pela isca; ângulos em graus.
 * `inclinacao` é positiva com o nariz para cima. `rolagem` é null quando não tem valor: a isca
 * gira livre no próprio eixo, ou está na vertical. `nivel` é null quando a isca está toda submersa.
 */
export type Postura =
  | { tipo: 'definida'; cima: V3; nivel: number | null; inclinacao: number; rolagem: number | null }
  | { tipo: 'indefinida' }
  | { tipo: 'nao-convergiu' }

export const produto = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export function unitario(a: V3): V3 {
  const t = Math.hypot(...a)
  return [a[0] / t, a[1] / t, a[2] / t]
}

const naVertical = (cima: V3) => Math.hypot(cima[1], cima[2]) < 0.01

function definida(cima: V3, nivel: number | null, rolagemLivre = false): Postura {
  const graus = 180 / Math.PI
  return {
    tipo: 'definida',
    cima,
    nivel,
    inclinacao: Math.asin(Math.max(-1, Math.min(1, -cima[0]))) * graus,
    rolagem: rolagemLivre || naVertical(cima) ? null : Math.atan2(cima[1], cima[2]) * graus,
  }
}

/** Centro da água deslocada pelo corpo (ou pela parte submersa dele) e pelas peças. */
export function centroDeslocado(corpo: { volume: number; centro: V3 }, c: Conjunto): V3 {
  const total = corpo.volume + c.volumePecas
  return corpo.centro.map((x, i) => (x * corpo.volume + c.centroPecas[i] * c.volumePecas) / total) as V3
}

export function repousoSubmerso(corpo: { volume: number; centro: V3 }, c: Conjunto): Postura {
  const deslocado = centroDeslocado(corpo, c)
  const paraCima = deslocado.map((x, i) => x - c.centroMassa[i]) as V3
  return Math.hypot(...paraCima) < 0.5 ? { tipo: 'indefinida' } : definida(unitario(paraCima), null)
}

/**
 * O erro no volume vira erro na energia, de até ERRO_VOLUME × comprimento (mm).
 * ERRO_ENERGIA tem de ficar acima disso, senão a busca recusa passos bons e não termina.
 */
const ERRO_VOLUME = 1e-9
const ERRO_ENERGIA = 1e-6
/** Em mm. Abaixo disso, nada segura a isca numa posição. */
const CURVATURA_LIVRE = 0.1

/** Procura a posição de menor energia. As peças contam sempre como submersas. */
export function repousoBoiando(m: Malha, c: Conjunto, agua: number): Postura {
  const volumeCorpo = volumeTotal(m).volume
  const alvo = c.massa / agua - c.volumePecas
  if (!(alvo > 0 && alvo < volumeCorpo)) return { tipo: 'nao-convergiu' }

  let palpite: number | null = null

  function avaliar(cima: V3) {
    let baixo = Infinity
    let alto = -Infinity
    for (let i = 0; i < m.posicoes.length; i += 3) {
      const h = m.posicoes[i] * cima[0] + m.posicoes[i + 1] * cima[1] + m.posicoes[i + 2] * cima[2]
      if (h < baixo) baixo = h
      if (h > alto) alto = h
    }
    let nivel = palpite !== null && palpite > baixo && palpite < alto ? palpite : baixo + ((alto - baixo) * alvo) / volumeCorpo
    let parte = submerso(m, cima, nivel)
    // Newton com a área da linha d'água; a bisseção protege perto das pontas.
    for (let i = 0; i < 60 && Math.abs(parte.volume - alvo) > ERRO_VOLUME * volumeCorpo; i++) {
      const sobra = parte.volume - alvo
      if (sobra > 0) alto = nivel
      else baixo = nivel
      const proximo = nivel - sobra / parte.areaLinha
      nivel = proximo > baixo && proximo < alto ? proximo : (baixo + alto) / 2
      parte = submerso(m, cima, nivel)
    }
    palpite = nivel
    const deslocado = centroDeslocado(parte, c)
    const d = c.centroMassa.map((x, i) => x - deslocado[i]) as V3
    return { nivel, d, energia: produto(cima, d) }
  }

  // Começa quase em pé. O empurrão tira a isca do equilíbrio instável, para o lado que já pesa mais.
  const emPe = avaliar([0, 0, 1]).d
  let cima = unitario([emPe[0] > 0 ? -0.02 : 0.02, emPe[1] > 0 ? -0.02 : 0.02, 1])
  for (let volta = 0; volta < 60; volta++) {
    const atual = avaliar(cima)
    // e1 gira a isca no próprio eixo (rolagem) e e2 inclina. Na vertical, as duas inclinam.
    const vertical = naVertical(cima)
    const e1 = unitario(cruz(cima, vertical ? [0, 1, 0] : [1, 0, 0]))
    const e2 = cruz(cima, e1)
    const girar = (a: number, b: number) => unitario(cima.map((x, i) => x + a * e1[i] + b * e2[i]) as V3)
    const gradiente = (n: V3, d: V3) => {
      const noEixo = produto(d, n)
      const t = d.map((x, i) => x - noEixo * n[i]) as V3
      return [produto(t, e1), produto(t, e2)]
    }

    const [g1, g2] = gradiente(cima, atual.d)
    const passo = 1e-3
    const n1 = girar(passo, 0)
    const n2 = girar(0, passo)
    const lado1 = gradiente(n1, avaliar(n1).d)
    const lado2 = gradiente(n2, avaliar(n2).d)
    const h11 = (lado1[0] - g1) / passo
    const h22 = (lado2[1] - g2) / passo
    const h12 = (lado1[1] - g2 + lado2[0] - g1) / (2 * passo)
    const menorCurvatura = (h11 + h22) / 2 - Math.hypot((h11 - h22) / 2, h12)
    const tamanho = Math.hypot(g1, g2)

    const rolagemLivre = !vertical && Math.abs(h11) < CURVATURA_LIVRE && Math.abs(g1) < 0.01
    if (rolagemLivre && h22 >= CURVATURA_LIVRE && Math.abs(g2) < 1e-4) return definida(cima, atual.nivel, true)
    if (tamanho < 1e-4 && menorCurvatura > -1e-3) {
      return menorCurvatura < CURVATURA_LIVRE ? { tipo: 'indefinida' } : definida(cima, atual.nivel)
    }

    const reforco = menorCurvatura < 0.05 ? 0.05 - menorCurvatura + tamanho : 0
    const a = h11 + reforco
    const b = h22 + reforco
    const det = a * b - h12 * h12
    let p1 = -(b * g1 - h12 * g2) / det
    let p2 = -(a * g2 - h12 * g1) / det
    const corte = Math.min(1, 0.5 / Math.hypot(p1, p2))
    p1 *= corte
    p2 *= corte
    for (let i = 0; i < 20 && avaliar(girar(p1, p2)).energia > atual.energia + ERRO_ENERGIA; i++) {
      p1 /= 2
      p2 /= 2
    }
    cima = girar(p1, p2)
  }
  return { tipo: 'nao-convergiu' }
}
