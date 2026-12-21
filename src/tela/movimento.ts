import { cruz, produto, unitario } from '../fisica/equilibrio.ts'
import type { V3 } from '../forma/malha.ts'

export interface Mola { x: number; v: number }
/** `cima` é a vertical vista pela isca. `velCima` fica no plano perpendicular ao último alvo. */
export interface Corpo3D { cima: V3; velCima: V3; nivel: Mola }
export interface Alvo { cima: V3; nivel: number }

const GARATEIA_MAX = 0.9

/** Solução exata da mola: o resultado não depende de quantos quadros o monitor faz. */
export function passoMola(m: Mola, alvo: number, dt: number, hz: number, amortecimento: number): Mola {
  const w = 2 * Math.PI * hz
  const freio = amortecimento * w
  const giro = w * Math.sqrt(1 - amortecimento ** 2)
  const d = m.x - alvo
  const e = Math.exp(-freio * dt)
  const c = Math.cos(giro * dt)
  const s = Math.sin(giro * dt) / giro
  return { x: alvo + e * (d * c + (m.v + freio * d) * s), v: e * (m.v * c - (freio * m.v + w * w * d) * s) }
}

/** O caminho na esfera de `alvo` até `cima`: direção perpendicular ao alvo, tamanho igual ao ângulo. */
function desvio(alvo: V3, cima: V3): V3 {
  const seno = cima.map((v, i) => v - produto(cima, alvo) * alvo[i]) as V3
  const tamanho = Math.hypot(...seno)
  const angulo = Math.atan2(tamanho, produto(cima, alvo))
  if (angulo < 1e-12) return [0, 0, 0]
  // Do lado oposto, qualquer direção serve; esta faz a isca virar pelo nariz.
  const direcao = tamanho > 1e-7 ? unitario(seno) : unitario(cruz(alvo, Math.abs(alvo[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
  return direcao.map((v) => v * angulo) as V3
}

export function passoCorpo(c: Corpo3D, alvo: Alvo, dt: number): Corpo3D {
  const d = desvio(alvo.cima, c.cima)
  const sobra = produto(c.velCima, alvo.cima)
  const eixos = d.map((x, i) => passoMola({ x, v: c.velCima[i] - sobra * alvo.cima[i] }, 0, dt, 1.3, 0.45))
  const angulo = Math.hypot(...eixos.map((m) => m.x))
  const cima = angulo < 1e-12
    ? alvo.cima
    : unitario(alvo.cima.map((v, i) => v * Math.cos(angulo) + (eixos[i].x / angulo) * Math.sin(angulo)) as V3)
  return { cima, velCima: eixos.map((m) => m.v) as V3, nivel: passoMola(c.nivel, alvo.nivel, dt, 1.1, 0.5) }
}

/** Ângulo em radianos. A água arrasta a garateia para trás do ponto onde ela está presa (mm/s). */
export const passoGarateia = (m: Mola, velocidade: number, dt: number): Mola =>
  passoMola(m, -GARATEIA_MAX * Math.tanh(velocidade / 120), dt, 2.2, 0.25)

export function parado(c: Corpo3D, alvo: Alvo): boolean {
  return Math.hypot(...desvio(alvo.cima, c.cima)) < 1e-3 && Math.hypot(...c.velCima) < 2e-3 &&
    Math.abs(c.nivel.x - alvo.nivel) < 0.02 && Math.abs(c.nivel.v) < 0.05
}
