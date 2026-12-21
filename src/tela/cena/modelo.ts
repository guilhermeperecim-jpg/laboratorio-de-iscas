import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { alturaDoLado, gerarMalha, raioRelativo, type FormaCorpo, type V3 } from '../../forma/malha.ts'

export const ANEIS = 128
export const LADOS = 96

/** Malha vista do corpo. Mudar a forma só reescreve posições e normais. */
export function criarCasco() {
  const total = 2 + (ANEIS - 1) * LADOS
  const posicoes = new Float32Array(3 * total)
  const normais = new Float32Array(3 * total)
  /** u do nariz à cauda, e a direção (y, z) dentro da seção: é onde a pintura se apoia. */
  const lugar = new Float32Array(3 * total)
  const seno = Array.from({ length: LADOS }, (_, j) => Math.sin((2 * Math.PI * j) / LADOS))
  const cosseno = Array.from({ length: LADOS }, (_, j) => Math.cos((2 * Math.PI * j) / LADOS))
  const us = Array.from({ length: ANEIS + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / ANEIS)) / 2)

  for (let i = 1; i < ANEIS; i++) for (let j = 0; j < LADOS; j++) {
    lugar.set([us[i], cosseno[j], seno[j]], 3 * (1 + (i - 1) * LADOS + j))
  }
  lugar[3 * (total - 1)] = 1
  normais[0] = -1
  normais[3 * (total - 1)] = 1

  const geometria = new T.BufferGeometry()
  geometria.setAttribute('position', new T.BufferAttribute(posicoes, 3).setUsage(T.DynamicDrawUsage))
  geometria.setAttribute('normal', new T.BufferAttribute(normais, 3).setUsage(T.DynamicDrawUsage))
  geometria.setAttribute('lugar', new T.BufferAttribute(lugar, 3))
  const exemplo: FormaCorpo = { comprimento: 1, altura: 1, largura: 1, pico: 0.5, nariz: 0.5, cauda: 0.5, ventre: 0.5 }
  geometria.setIndex(new T.BufferAttribute(gerarMalha(exemplo, ANEIS, LADOS).indices, 1))

  function moldar(f: FormaCorpo) {
    const meiaLargura = f.largura / 2
    const dorso = alturaDoLado(f, 1)
    const ventre = alturaDoLado(f, -1)
    for (let i = 1; i < ANEIS; i++) {
      const u = us[i]
      const r = raioRelativo(f, u)
      const naFrente = u < f.pico
      const resto = 1 - (naFrente ? u / f.pico : (1 - u) / (1 - f.pico))
      // Derivada de raioRelativo em u.
      const subida = ((naFrente ? f.nariz : f.cauda) * r * 2 * resto) / (1 - resto * resto) / (naFrente ? f.pico : f.pico - 1)
      for (let j = 0; j < LADOS; j++) {
        const k = 3 * (1 + (i - 1) * LADOS + j)
        const lado = seno[j] > 0 ? dorso : ventre
        posicoes[k] = u * f.comprimento
        posicoes[k + 1] = meiaLargura * r * cosseno[j]
        posicoes[k + 2] = lado * r * seno[j]
        const nx = -subida / f.comprimento
        const ny = cosseno[j] / meiaLargura
        const nz = seno[j] / lado
        const t = Math.hypot(nx, ny, nz)
        normais[k] = nx / t
        normais[k + 1] = ny / t
        normais[k + 2] = nz / t
      }
    }
    posicoes[3 * (total - 1)] = f.comprimento
    geometria.getAttribute('position').needsUpdate = true
    geometria.getAttribute('normal').needsUpdate = true
  }
  return { geometria, moldar }
}

const curva = (pontos: V3[]) => new T.CatmullRomCurve3(pontos.map((p) => new T.Vector3(...p)))
const tubo = (pontos: V3[], raio: number, partes = 24) => new T.TubeGeometry(curva(pontos), partes, raio, 10)

/** Pendurada na origem, para baixo (-y), no tamanho de 1,2 g. */
export function geometriaGarateia(): T.BufferGeometry {
  const olhal = new T.TorusGeometry(1.15, 0.36, 10, 24).translate(0, -1.2, 0)
  const haste = new T.CylinderGeometry(0.62, 0.72, 8.4, 14).translate(0, -6.4, 0)
  const partes: T.BufferGeometry[] = [olhal, haste]
  for (let i = 0; i < 3; i++) {
    const anzol = tubo([[0.3, -9.6, 0], [0.6, -12.2, 0], [2, -14, 0], [4, -13.7, 0], [5.2, -11.8, 0], [5.3, -9.2, 0]], 0.42, 36)
    const ponta = new T.ConeGeometry(0.42, 2, 10).translate(5.3, -8.2, 0)
    const farpa = new T.ConeGeometry(0.24, 1.5, 8).rotateZ(Math.PI - 0.55).translate(4.75, -9.5, 0)
    for (const g of [anzol, ponta, farpa]) partes.push(g.rotateY((i * 2 * Math.PI) / 3 + 0.35))
  }
  return mergeGeometries(partes)
}

/** Duas voltas de arame, pendurada na origem. */
export const geometriaArgola = () =>
  mergeGeometries([-0.24, 0.24].map((z) => new T.TorusGeometry(2.1, 0.27, 10, 36).translate(0, -2.1, z)))

/** Pitão saindo do corpo pelo lado +y. */
export const geometriaPitao = () =>
  mergeGeometries([
    new T.TorusGeometry(1, 0.32, 10, 24).translate(0, 1.5, 0),
    new T.CylinderGeometry(0.34, 0.34, 1.6, 10).translate(0, -0.1, 0),
    new T.CylinderGeometry(0.95, 1.1, 0.35, 18).translate(0, 0.05, 0),
  ])
