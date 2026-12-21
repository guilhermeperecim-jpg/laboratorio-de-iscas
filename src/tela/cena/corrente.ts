import * as T from 'three'
import { agua } from './pintura.ts'

const RISCOS = 90
const RASTRO = 160
/** Segundos entre um ponto e outro do rastro. */
const INTERVALO = 1 / 90
const CLARO = new T.Color(1, 0.965, 0.875)

/** O que passa pela isca puxada: partículas na água, o caminho que a cauda deixou e a linha até a vara. Tudo em mm. */
export function criarCorrente() {
  const grupo = new T.Group()
  const claro = (opacity: number, mais = {}) => new T.MeshBasicMaterial({ color: CLARO, transparent: true, opacity, depthWrite: false, side: T.DoubleSide, toneMapped: false, ...mais })

  const riscos = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: CLARO, transparent: true, depthWrite: false, toneMapped: false }))
  const pontas = new T.BufferAttribute(new Float32Array(6 * RISCOS), 3).setUsage(T.DynamicDrawUsage)
  riscos.geometry.setAttribute('position', pontas)
  /** x, y e z de cada partícula, de -1 a 1 na caixa que a câmera vê. */
  const lugares = Array.from({ length: RISCOS }, () => new T.Vector3().random().multiplyScalar(2).subScalar(1))

  const fita = new T.Mesh(new T.BufferGeometry(), claro(1, { vertexColors: true }))
  const beiras = new T.BufferAttribute(new Float32Array(6 * RASTRO), 3).setUsage(T.DynamicDrawUsage)
  const cores = new T.BufferAttribute(new Float32Array(8 * RASTRO).fill(1), 4).setUsage(T.DynamicDrawUsage)
  fita.geometry.setAttribute('position', beiras).setAttribute('color', cores)
  fita.geometry.setIndex(Array.from({ length: RASTRO - 1 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat())
  let caminho: T.Vector3[] = [], espera = 0

  const linha = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 1, 6, 1, true).rotateX(Math.PI / 2), claro(0.7, { vertexColors: true }))
  // Some na água antes de chegar aos botões.
  const z = linha.geometry.getAttribute('position')
  linha.geometry.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: z.count }, (_, i) => [1, 1, 1, z.getZ(i) > 0 ? 0 : 1]).flat(), 4))
  for (const o of [riscos, fita, linha]) { o.frustumCulled = false; o.renderOrder = 3; grupo.add(o) }
  grupo.visible = false

  return {
    grupo,
    /** `quanto` vai de 0, isca parada, a 1; `mm` é a velocidade por segundo; `largura` é a da janela. */
    andar(dt: number, quanto: number, mm: number, nariz: T.Vector3, cauda: T.Vector3, largura: number) {
      grupo.visible = quanto > 0.01
      if (!grupo.visible) { caminho = []; return }
      riscos.material.opacity = 0.42 * quanto
      const risco = Math.max(1.5, mm * 0.016)
      lugares.forEach((p, i) => {
        p.x += (2 * mm * dt) / largura
        if (p.x > 1) { p.x -= 2; p.y = 2 * Math.random() - 1; p.z = 2 * Math.random() - 1 }
        const x = (p.x * largura) / 2, y = nariz.y + p.y * 45, z = p.z * largura * 0.4
        pontas.setXYZ(2 * i, x, y, z)
        pontas.setXYZ(2 * i + 1, x + risco, y, z)
      })
      pontas.needsUpdate = true

      for (const p of caminho) p.x += mm * dt
      espera += dt
      if (espera >= INTERVALO) { espera = 0; caminho = [cauda.clone(), ...caminho].slice(0, RASTRO - 1) }
      const meia = 1.1 * agua.uPixel.value
      for (let i = 0; i < RASTRO; i++) {
        const p = i ? caminho[Math.min(i, caminho.length) - 1] ?? cauda : cauda
        beiras.setXYZ(2 * i, p.x, p.y, p.z - meia)
        beiras.setXYZ(2 * i + 1, p.x, p.y, p.z + meia)
        const forca = i > caminho.length ? 0 : 0.75 * quanto * (1 - i / RASTRO) ** 1.5
        cores.setW(2 * i, forca); cores.setW(2 * i + 1, forca)
      }
      beiras.needsUpdate = cores.needsUpdate = true

      const vara = new T.Vector3(nariz.x - 1500, nariz.y, 0)
      const some = nariz.clone().lerp(vara, (0.27 * largura) / 1500)
      linha.position.lerpVectors(nariz, some, 0.5)
      linha.lookAt(grupo.localToWorld(vara.clone()))
      linha.scale.z = nariz.distanceTo(some)
      linha.material.opacity = 0.7 * quanto
    },
  }
}
