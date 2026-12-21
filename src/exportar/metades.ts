import type { Manifold, ManifoldToplevel } from 'manifold-3d'
import type { Peca, Pendurado, PesoInterno } from '../fisica/massa.ts'
import { dentroDoCorpo, gerarMalha, type FormaCorpo, type V3 } from '../forma/malha.ts'
import type { Isca } from '../simular.ts'
import { escreverStl } from './stl.ts'

export type Bloqueio = 'parede-fina' | 'pesos-perto' | 'furo-na-parede' | 'furo-no-peso' | 'furos-perto' | 'nao-gerou'
export type Impressao = { ok: true; stl: ArrayBuffer } | { ok: false; motivo: Bloqueio; peca?: number }

/** Tudo em mm. */
const PAREDE = 1.2
const FOLGA = 0.3
const RAIO_FURO = 0.6
const FUNDO_FURO = 8
const ENTRE_METADES = 5

const raioCavidade = (p: PesoInterno) => (p.diametro + FOLGA) / 2
const distancia = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Por onde o pitão entra e para onde vai: pela ponta, ao longo do corpo, ou pelo contorno, para o eixo. */
function furoDe(f: FormaCorpo, { posicao: [x, , z] }: Pendurado): { boca: V3; direcao: V3 } {
  if (x < 0.03 * f.comprimento) return { boca: [0, 0, 0], direcao: [1, 0, 0] }
  if (x > 0.97 * f.comprimento) return { boca: [f.comprimento, 0, 0], direcao: [-1, 0, 0] }
  return { boca: [x, 0, z], direcao: [0, 0, z > 0 ? -1 : 1] }
}
const andar = (p: V3, d: V3, mm: number) => p.map((v, e) => v + d[e] * mm) as V3

/** Pontos do furo a cada 0,25 mm, da boca ao fundo. */
function linhaDoFuro(f: FormaCorpo, p: Pendurado) {
  const { boca, direcao } = furoDe(f, p)
  return Array.from({ length: FUNDO_FURO * 4 + 1 }, (_, i) => andar(boca, direcao, i / 4))
}

function acharBloqueio({ forma, pecas }: Isca): Impressao | null {
  const superficie = gerarMalha(forma, 400, 256).posicoes
  /** Quanto há de material em volta de um ponto; negativo ou NaN não passa em nenhuma regra. */
  const material = (p: V3) => {
    if (!dentroDoCorpo(forma, p)) return -1
    let menor = Infinity
    for (let i = 0; i < superficie.length; i += 3) menor = Math.min(menor, (superficie[i] - p[0]) ** 2 + (superficie[i + 1] - p[1]) ** 2 + (superficie[i + 2] - p[2]) ** 2)
    return Math.sqrt(menor)
  }
  const nao = (motivo: Bloqueio, peca: number): Impressao => ({ ok: false, motivo, peca })

  for (const [i, p] of pecas.entries()) {
    const antes = pecas.slice(0, i)
    if (p.tipo === 'interno') {
      if (!(material(p.posicao) - raioCavidade(p) >= PAREDE)) return nao('parede-fina', i)
      if (antes.some((o) => o.tipo === 'interno' && distancia(o.posicao, p.posicao) - raioCavidade(o) - raioCavidade(p) < PAREDE)) return nao('pesos-perto', i)
    }
    if (p.tipo === 'pendurado') {
      const linha = linhaDoFuro(forma, p)
      // A metade da boca fica de fora da regra: ali o corpo ainda está começando. A de dentro precisa segurar o pitão.
      if (![16, 20, 24, 28, 32].every((k) => material(linha[k]) - RAIO_FURO >= PAREDE)) return nao('furo-na-parede', i)
      const perto = (o: Peca) => o.tipo === 'pendurado' &&
        linhaDoFuro(forma, o).some((a) => linha.some((b) => distancia(a, b) < 2 * RAIO_FURO + PAREDE))
      if (antes.some(perto)) return nao('furos-perto', i)
      if (pecas.some((o) => o.tipo === 'interno' && linha.some((a) => distancia(a, o.posicao) - raioCavidade(o) - RAIO_FURO < PAREDE))) return nao('furo-no-peso', i)
    }
  }
  return null
}

/** Corta o corpo no plano do meio e deita as metades com o corte na mesa. */
export function gerarImpressao({ Manifold, Mesh }: ManifoldToplevel, isca: Isca): Impressao {
  const bloqueio = acharBloqueio(isca)
  if (bloqueio) return bloqueio

  // O WebAssembly não tem coletor de lixo: cada sólido precisa ser solto à mão.
  const solidos: Manifold[] = []
  const guardar = (m: Manifold) => { solidos.push(m); return m }
  try {
    const { forma, pecas } = isca
    const malha = gerarMalha(forma, 160, 128)
    const corpo = guardar(new Manifold(new Mesh({ numProp: 3, vertProperties: Float32Array.from(malha.posicoes), triVerts: malha.indices })))
    const vazios = pecas.map((p) => {
      if (p.tipo !== 'pendurado') return guardar(guardar(Manifold.sphere(p.tipo === 'interno' ? raioCavidade(p) : 0, 64)).translate(p.posicao))
      const { boca, direcao: d } = furoDe(forma, p)
      // Começa 2 mm para fora, para a boca do furo sair limpa.
      const furo = guardar(Manifold.cylinder(FUNDO_FURO + 2, RAIO_FURO, RAIO_FURO, 32))
      return guardar(guardar(furo.rotate([d[2] < 0 ? 180 : 0, 90 * d[0], 0])).translate(andar(boca, d, -2)))
    })
    const furado = vazios.length ? guardar(corpo.subtract(guardar(Manifold.union(vazios)))) : corpo
    const [direita, esquerda] = furado.splitByPlane([0, 1, 0], 0).map(guardar)
    const deitar = (metade: Manifold, lado: 1 | -1) => {
      const deitada = guardar(metade.rotate([90 * lado, 0, 0]))
      const { min, max } = deitada.boundingBox()
      return guardar(deitada.translate([0, lado > 0 ? ENTRE_METADES / 2 - min[1] : -ENTRE_METADES / 2 - max[1], -min[2]]))
    }
    const metades = [deitar(direita, 1), deitar(esquerda, -1)]
    if (metades.some((x) => x.status() !== 'NoError' || x.isEmpty())) return { ok: false, motivo: 'nao-gerou' }
    const pronta = guardar(Manifold.union(metades)).getMesh()
    return { ok: true, stl: escreverStl(pronta.vertProperties, pronta.triVerts) }
  } catch {
    return { ok: false, motivo: 'nao-gerou' }
  } finally {
    solidos.forEach((s) => s.delete())
  }
}
