import type { Isca, Resultado } from '../simular.ts'
import { ATRITO, DE_LADO, DEVOLVE, fatiar, GARATEIA } from './fatias.ts'
import { descer, equilibrar, pesoDeVolta, ritmo } from './mergulho.ts'

/**
 * Nado da isca puxada pelo nariz, visto de cima: partes rígidas ligadas por pinos em pé.
 * O corpo é fatiado, e em cada fatia a água age de duas formas: pela massa de água que o corpo desvia
 * (teoria do corpo esbelto, de Lighthill) e pelo arrasto de quem anda de lado. O balanço não é imposto:
 * ou nasce destas forças, ou a isca vai reta. Contas em metro, quilo e segundo.
 */
const PASSO = 0.002
/** Da isca à ponta da vara; de 0,4 a 10 m, o nado das articuladas quase não muda. */
const LINHA = 1.5
/** Quanto uma parte vira em relação à outra antes de as faces encostarem. */
export const LIMITE = Math.PI / 6

/** Resolve M·x = f com pivoteamento parcial para evitar divisão instável. */
export function resolver(M: Float64Array[], f: ArrayLike<number>): number[] {
  const n = f.length, m = M.map((l, i) => [...l, f[i]])
  for (let a = 0; a < n; a++) {
    let pivo = a
    for (let b = a + 1; b < n; b++) if (Math.abs(m[b][a]) > Math.abs(m[pivo][a])) pivo = b
    if (pivo !== a) [m[a], m[pivo]] = [m[pivo], m[a]]
    if (!(Math.abs(m[a][a]) > 0)) throw new Error('Matriz singular no cálculo do nado')
    for (let b = a + 1; b < n; b++) {
      const k = m[b][a] / m[a][a]
      for (let c = a; c <= n; c++) m[b][c] -= k * m[a][c]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let a = n - 1; a >= 0; a--) x[a] = (m[a][n] - x.reduce((s, v, b) => (b > a ? s + m[a][b] * v : s), 0)) / m[a][a]
  return x
}

/** Com `antes`, segue o nado de outra isca com o mesmo número de partes. */
export function criarNado(isca: Isca, antes?: { estado: [number[], number[]] }) {
  const { fatias, ds, ro, tamanhos } = fatiar(isca)
  const n = tamanhos.length, D = n + 1
  /** Primeiro o lado do nariz, em metros; depois o ângulo de cada parte. Um empurrãozinho tira do equilíbrio. */
  let q = [0, ...tamanhos.map((_, i) => (i % 2 ? -0.01 : 0.01))], v = q.map(() => 0)
  if (antes?.estado[0].length === D) [q, v] = antes.estado
  let sobra = 0, arrasto = 0

  function acelerar(q: number[], v: number[], U: number): number[] {
    const M = q.map(() => new Float64Array(D)), F = new Float64Array(D), Jx = new Float64Array(D), Jy = new Float64Array(D)
    const cos = q.map(Math.cos), sen = q.map(Math.sin)
    let antes = 0, puxao = 0
    fatias.forEach((s, k) => {
      const i = s.parte + 1, c = cos[i], z = sen[i]
      Jx.fill(0); Jy.fill(0); Jy[0] = 1
      let bx = 0, by = 0, vx = 0, vy = 0
      for (let j = 1; j <= i; j++) {
        const l = j < i ? tamanhos[j - 1] : s.braco, giro = v[j] ** 2 * l
        Jx[j] = -l * sen[j]; Jy[j] = l * cos[j]
        bx -= giro * cos[j]; by -= giro * sen[j]
      }
      for (let j = 0; j < D; j++) { vx += Jx[j] * v[j]; vy += Jy[j] * v[j] }
      // Velocidade em relação à água: `w` de lado e `u` ao longo do corpo.
      const w = (U - vx) * z + vy * c, u = (U - vx) * c - vy * z
      const A = s.agua * ds
      let lado = A * (by * c - bx * z + v[i] * u) + 0.5 * ro * DE_LADO * s.alto * ds * Math.abs(w) * w
      lado += u * ((k ? s.agua * (w - antes) : 0) + (s.muda > 0 ? 1 : DEVOLVE) * s.muda * w)
      antes = w
      const frente = -0.5 * ro * ATRITO * s.volta * ds * Math.abs(u) * u
      const gancho = 0.5 * ro * GARATEIA * s.gancho * Math.hypot(vx - U, vy)
      const agua = -z * lado + c * frente + gancho * (vx - U)
      const fx = agua + s.massa * bx, fy = c * lado + z * frente + gancho * vy + s.massa * by
      puxao -= agua
      for (let a = 0; a < D; a++) {
        F[a] -= Jx[a] * fx + Jy[a] * fy
        const na = Jy[a] * c - Jx[a] * z
        for (let b = 0; b < D; b++) M[a][b] += s.massa * (Jx[a] * Jx[b] + Jy[a] * Jy[b]) + A * na * (Jy[b] * c - Jx[b] * z)
      }
    })
    arrasto = Math.max(0, puxao)
    F[0] -= (arrasto * q[0]) / LINHA
    // Batente: mola dura e freio, medidos pela inércia de cada junta para servir a qualquer tamanho.
    for (let j = 1; j < n; j++) {
      const dobra = q[j + 1] - q[j], passou = Math.abs(dobra) - LIMITE
      if (passou <= 0) continue
      const gira = resolver(M, q.map((_, a) => (a === j + 1 ? 1 : a === j ? -1 : 0)))
      const torque = (6e4 * passou * Math.sign(dobra) + 300 * (v[j + 1] - v[j])) / (gira[j + 1] - gira[j])
      F[j + 1] -= torque; F[j] += torque
    }
    return resolver(M, F)
  }

  const mais = (a: number[], b: number[], h: number) => a.map((x, i) => x + h * b[i])
  /** Runge-Kutta de quarta ordem. */
  function avancar(h: number, U: number) {
    const a1 = acelerar(q, v, U), v2 = mais(v, a1, h / 2)
    const a2 = acelerar(mais(q, v, h / 2), v2, U), v3 = mais(v, a2, h / 2)
    const a3 = acelerar(mais(q, v2, h / 2), v3, U), v4 = mais(v, a3, h)
    const a4 = acelerar(mais(q, v3, h), v4, U)
    q = q.map((x, i) => x + (h / 6) * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i]))
    v = v.map((x, i) => x + (h / 6) * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i]))
  }

  return {
    /** Avança `dt` segundos puxando a `U` m/s; o passo da conta é sempre o mesmo. */
    passo(dt: number, U: number) {
      for (sobra += Math.min(dt, 0.1); sobra >= PASSO; sobra -= PASSO) avancar(PASSO, U)
    },
    get estado(): [number[], number[]] { return [q, v] },
    /** Desvio do nariz para o lado, em mm. */
    get lado() { return 1000 * q[0] },
    /** Ângulo de cada parte com a direção da puxada, em radianos. */
    get angulos() { return q.slice(1) },
    get cauda() { return 1000 * tamanhos.reduce((s, l, i) => s + l * Math.sin(q[i + 1]), q[0]) },
  }
}
export type Nado = ReturnType<typeof criarNado>

export interface NadoMedido {
  /** Idas e voltas da cauda por segundo. */
  vezes: number
  /** Quanto a cauda e o nariz varrem de um lado ao outro, em mm. */
  varre: number
  nariz: number
  /** Graus; positiva com o nariz para cima. */
  inclinacao: number
  /** Só com barbela: metros abaixo da superfície e idas e voltas por segundo. */
  barbela?: { fundura: number; vezes: number }
}

const T_SOLTA = 4, T_MEDE = 8
export function medirNado(isca: Isca, U: number, r: Extract<Resultado, { postura: unknown }>): NadoMedido {
  const nado = criarNado(isca), dt = 0.01
  const narizes: number[] = [], caudas: number[] = [], dobras: number[] = []
  for (let t = 0; t < T_SOLTA + T_MEDE; t += dt) {
    nado.passo(dt, U)
    if (t < T_SOLTA) continue
    const a = nado.angulos
    narizes.push(nado.lado); caudas.push(nado.cauda)
    dobras.push(a.length > 1 ? a.at(-1)! - a.at(-2)! : a[0])
  }
  // Desvio padrão, e não o pico: uma guinada só não vale pelo nado todo.
  const largura = (l: number[]) => { const m = l.reduce((a, b) => a + b) / l.length; return 2 * Math.SQRT2 * Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / l.length) }
  const folga = largura(dobras) / 6
  let lado = 0, trocas = 0
  for (const d of dobras) if (Math.abs(d) > folga && Math.sign(d) !== lado) { lado = Math.sign(d); trocas++ }
  const forcas = equilibrar(isca, U, r), { inclinacao } = forcas, f = isca.forma
  const barbela = f.barbela && { fundura: descer(forcas, U), vezes: ritmo(pesoDeVolta(isca, r), U, f.barbela.comprimento) }
  // Menos que isto é a linha se acertando, e não a isca nadando.
  if (largura(dobras) < 0.1) return { vezes: 0, varre: 0, nariz: 0, inclinacao, barbela }
  return { vezes: trocas / 2 / T_MEDE, varre: largura(caudas), nariz: largura(narizes), inclinacao, barbela }
}
