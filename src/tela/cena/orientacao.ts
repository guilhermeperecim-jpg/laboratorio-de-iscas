import { Quaternion, Vector3 } from 'three'
import type { V3 } from '../../forma/malha.ts'

const Y = new Vector3(0, 1, 0)

/**
 * Leva a vertical da isca até a da água pelo caminho mais curto e acerta `quanto` (0 a 1) do que
 * falta para o nariz apontar para a esquerda. Devolve o que ainda falta, em radianos.
 */
export function orientar(q: Quaternion, cima: V3, quanto: number): number {
  q.premultiply(new Quaternion().setFromUnitVectors(new Vector3(...cima).applyQuaternion(q), Y)).normalize()
  const nariz = new Vector3(-1, 0, 0).applyQuaternion(q)
  // De pé, o nariz não aponta para lado nenhum: não há o que acertar.
  if (Math.hypot(nariz.x, nariz.z) < 0.05) return 0
  const falta = -Math.atan2(nariz.z, -nariz.x)
  q.premultiply(new Quaternion().setFromAxisAngle(Y, falta * quanto)).normalize()
  return Math.abs(falta * (1 - quanto))
}
