import * as T from 'three'
import { ENTRE_METADES, ENTRE_PARTES } from '../../exportar/metades.ts'
import { ESPESSURA, lugarDaBarbela } from '../../forma/barbela.ts'
import { alturaDoLado, type FormaCorpo } from '../../forma/malha.ts'

export const VISTAS = ['montada', 'dentro', 'mesa'] as const
export type Vista = (typeof VISTAS)[number]
/** `poses` leva a peça de como sai no arquivo, deitada na mesa, para cada vista. */
export interface Peca { geometria: T.BufferGeometry; barbela: boolean; poses: Record<Vista, T.Matrix4> }

/** Separa o STL nas peças que ele traz: as duas metades de cada parte e a barbela. Z aponta para cima. */
export function separarPecas(stl: ArrayBuffer, f: FormaCorpo): Peca[] {
  const v = new DataView(stl), total = v.getUint32(80, true)
  const limites = (f.cortes ?? []).map((c, k) => c * f.comprimento + (k + 0.5) * ENTRE_PARTES)
  const grupos = new Map<string, number[]>()
  for (let i = 0; i < total; i++) {
    const p = Array.from({ length: 9 }, (_, e) => v.getFloat32(96 + 50 * i + 4 * e, true))
    // A barbela sai antes do nariz; uma metade fica de cada lado do meio da mesa.
    const chave = p[0] < -1 ? 'barbela' : `${limites.filter((x) => p[0] > x).length} ${p[1] > 0 ? 1 : -1}`
    const grupo = grupos.get(chave)
    if (grupo) grupo.push(...p); else grupos.set(chave, p)
  }
  return [...grupos].map(([chave, posicoes]) => {
    const geometria = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(posicoes, 3))
    geometria.computeVertexNormals()
    geometria.computeBoundingBox()
    const { min, max } = geometria.boundingBox!, mesa = new T.Matrix4()
    if (chave === 'barbela') {
      const { raiz, direcao } = lugarDaBarbela(f)!, x = new T.Vector3(...direcao).negate(), y = new T.Vector3(0, 1, 0)
      const montada = new T.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(...raiz)
        .multiply(new T.Matrix4().makeTranslation(-min.x - f.barbela!.comprimento, 0, -ESPESSURA / 2))
      return { geometria, barbela: true, poses: { montada, dentro: mesa, mesa } }
    }
    const [parte, lado] = chave.split(' ').map(Number)
    // O dorso fica virado para o meio da mesa, e a parte mais alta é a que encosta na folga.
    const dorso = alturaDoLado(f, 1) + ENTRE_METADES / 2
    return {
      geometria, barbela: false,
      poses: {
        montada: new T.Matrix4().makeRotationX((-lado * Math.PI) / 2).setPosition(-parte * ENTRE_PARTES, 0, dorso),
        dentro: new T.Matrix4().makeRotationX(Math.PI).setPosition(0, min.y + max.y, max.z),
        mesa,
      },
    }
  })
}
