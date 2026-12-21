import type { Malha, V3 } from '../forma/malha.ts'

export function volumeTotal(m: Malha): { volume: number; centro: V3 } {
  return submerso(m, [0, 0, 1], Infinity)
}

/**
 * Parte da malha com `cima · p < nivel`. `cima` é unitário.
 * Soma tetraedros a partir de um ponto no plano da água: assim a tampa do corte
 * tem volume zero e não precisa ser construída.
 */
export function submerso(m: Malha, cima: V3, nivel: number): { volume: number; centro: V3; areaLinha: number } {
  const { posicoes, indices } = m
  const [nx, ny, nz] = cima
  // Sem corte, qualquer origem serve.
  const base = Number.isFinite(nivel) ? nivel : 0
  const ox = base * nx
  const oy = base * ny
  const oz = base * nz

  const q = new Float64Array(posicoes.length)
  const acima = new Float64Array(posicoes.length / 3)
  for (let i = 0, k = 0; i < acima.length; i++, k += 3) {
    q[k] = posicoes[k] - ox
    q[k + 1] = posicoes[k + 1] - oy
    q[k + 2] = posicoes[k + 2] - oz
    acima[i] = posicoes[k] * nx + posicoes[k + 1] * ny + posicoes[k + 2] * nz - nivel
  }

  let volume = 0
  let sx = 0
  let sy = 0
  let sz = 0
  let areaLinha = 0
  const somar = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
  ) => {
    const v = (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6
    volume += v
    sx += (v * (ax + bx + cx)) / 4
    sy += (v * (ay + by + cy)) / 4
    sz += (v * (az + bz + cz)) / 4
    const ux = bx - ax, uy = by - ay, uz = bz - az
    const wx = cx - ax, wy = cy - ay, wz = cz - az
    // Numa superfície fechada os vetores de área somam zero: o que falta é a tampa.
    areaLinha -= ((uy * wz - uz * wy) * nx + (uz * wx - ux * wz) * ny + (ux * wy - uy * wx) * nz) / 2
  }

  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k], b = indices[k + 1], c = indices[k + 2]
    const da = acima[a] < 0, db = acima[b] < 0, dc = acima[c] < 0
    if (!da && !db && !dc) continue
    if (da && db && dc) {
      somar(
        q[3 * a], q[3 * a + 1], q[3 * a + 2],
        q[3 * b], q[3 * b + 1], q[3 * b + 2],
        q[3 * c], q[3 * c + 1], q[3 * c + 2],
      )
      continue
    }
    const poligono: V3[] = []
    for (const [i, j] of [[a, b], [b, c], [c, a]]) {
      const p: V3 = [q[3 * i], q[3 * i + 1], q[3 * i + 2]]
      if (acima[i] < 0) poligono.push(p)
      if (acima[i] < 0 !== acima[j] < 0) {
        const t = acima[i] / (acima[i] - acima[j])
        poligono.push([
          p[0] + t * (q[3 * j] - p[0]),
          p[1] + t * (q[3 * j + 1] - p[1]),
          p[2] + t * (q[3 * j + 2] - p[2]),
        ])
      }
    }
    for (let i = 1; i < poligono.length - 1; i++) somar(...poligono[0], ...poligono[i], ...poligono[i + 1])
  }

  if (volume <= 0) return { volume: 0, centro: [ox, oy, oz], areaLinha: 0 }
  return { volume, centro: [sx / volume + ox, sy / volume + oy, sz / volume + oz], areaLinha }
}
