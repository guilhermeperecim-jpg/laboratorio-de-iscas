import abrirManifold from 'manifold-3d'
import { beforeAll, expect, test } from 'vitest'
import { EXEMPLOS } from '../exemplos.ts'
import { volumeTotal } from '../fisica/volume.ts'
import type { Peca } from '../fisica/massa.ts'
import { gerarMalha, type FormaCorpo } from '../forma/malha.ts'
import { argola, chumbo, garateia } from '../pecas.ts'
import type { Isca } from '../simular.ts'
import { gerarImpressao, type Impressao } from './metades.ts'

let m: Awaited<ReturnType<typeof abrirManifold>>
beforeAll(async () => { m = await abrirManifold(); m.setup() })

const FORMA: FormaCorpo = { comprimento: 100, altura: 24, largura: 20, pico: 0.5, nariz: 0.5, cauda: 0.5, ventre: 0.5 }
const isca = (pecas: Peca[], forma: Partial<FormaCorpo> = {}): Isca => ({ forma: { ...FORMA, ...forma }, corpo: { tipo: 'medido', massa: 8 }, agua: 'doce', pecas })

type P = [number, number, number]
/** Lê o arquivo pronto, como o fatiador vai ler. */
function abrirStl(r: Impressao): P[][] {
  if (!r.ok) throw new Error(`${r.motivo} ${r.peca}`)
  const v = new DataView(r.stl)
  const n = v.getUint32(80, true)
  expect(r.stl.byteLength).toBe(84 + 50 * n)
  return Array.from({ length: n }, (_, i) =>
    [0, 1, 2].map((k) => [0, 1, 2].map((e) => v.getFloat32(84 + 50 * i + 12 + 12 * k + 4 * e, true)) as P))
}
/** Separa em peças ligadas e confere que cada aresta tem o seu par no sentido contrário. */
function pecasFechadas(tris: P[][]): P[][][] {
  const arestas = new Map<string, number>(), pai = new Map<string, string>()
  const raiz = (a: string): string => { let r = a; while (pai.get(r) !== r) r = pai.get(r)!; pai.set(a, r); return r }
  for (const t of tris) {
    const k = t.map(String)
    expect(new Set(k).size).toBe(3)
    k.forEach((a) => { if (!pai.has(a)) pai.set(a, a) })
    pai.set(raiz(k[0]), raiz(k[1])); pai.set(raiz(k[1]), raiz(k[2]))
    for (let i = 0; i < 3; i++) {
      const ida = `${k[i]}|${k[(i + 1) % 3]}`, volta = `${k[(i + 1) % 3]}|${k[i]}`
      if (arestas.has(volta) && arestas.get(volta)! > 0) arestas.set(volta, arestas.get(volta)! - 1)
      else arestas.set(ida, (arestas.get(ida) ?? 0) + 1)
    }
  }
  expect([...arestas.values()].filter((n) => n !== 0)).toEqual([])
  return [...Map.groupBy(tris, (t) => raiz(String(t[0]))).values()]
}
const volume = (tris: P[][]) => tris.reduce((s, [a, b, c]) =>
  s + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6, 0)
const faixa = (tris: P[][], e: 0 | 1 | 2) => { const v = tris.flat().map((p) => p[e]); return [v.reduce((a, b) => Math.min(a, b)), v.reduce((a, b) => Math.max(a, b))] }

test.each(Object.entries(EXEMPLOS))('exemplo %s sai em duas metades fechadas, deitadas e separadas', (_, exemplo) => {
  const metades = pecasFechadas(abrirStl(gerarImpressao(m, exemplo)))
  expect(metades).toHaveLength(2)
  for (const metade of metades) {
    const [baixo, alto] = faixa(metade, 2)
    expect(baixo).toBe(0)
    expect(alto).toBeCloseTo(exemplo.forma.largura / 2, 1)
  }
  const [a, b] = metades.map((x) => faixa(x, 1)).sort((p, q) => p[0] - q[0])
  expect(b[0] - a[1]).toBeCloseTo(5, 3)
  expect(volume(metades[0]) / volume(metades[1])).toBeCloseTo(1, 4)
  // O furo come um pouco da ponta, que é mais fina do que ele.
  const [inicio, fim] = faixa(metades.flat(), 0)
  expect(inicio).toBeLessThan(1)
  expect(fim).toBeGreaterThan(exemplo.forma.comprimento - 1)
})

test('volume é o do corpo, menos as cavidades e os furos', () => {
  const pecas = [chumbo(3, [35, 0, -3]), chumbo(1, [65, 0, 0]), garateia(1, [50, 0, -12]), argola(0.15, [50, 0, 12])]
  const corpo = volumeTotal(gerarMalha(FORMA, 160, 128)).volume
  const cavidade = (p: Peca) => p.tipo === 'interno' ? (Math.PI / 6) * (p.diametro + 0.3) ** 3 : Math.PI * 0.6 ** 2 * 8
  const esperado = corpo - pecas.reduce((s, p) => s + cavidade(p), 0)
  const real = volume(abrirStl(gerarImpressao(m, isca(pecas))))
  // Metade do que os furos e as cavidades tiram já apareceria aqui.
  expect(Math.abs(real - esperado)).toBeLessThan(6)
})

test('furos das pontas entram pelo comprimento', () => {
  const sem = volume(abrirStl(gerarImpressao(m, isca([]))))
  const com = volume(abrirStl(gerarImpressao(m, isca([argola(0.15, [0, 0, 0]), garateia(1, [100, 0, 0])]))))
  expect(sem - com).toBeGreaterThan(12)
  expect(sem - com).toBeLessThan(2 * Math.PI * 0.36 * 8)
})

test('peça um pouco para dentro da ponta ainda abre o furo para fora', () => {
  const stl = (x: number) => gerarImpressao(m, isca([argola(0.15, [x, 0, 0]), garateia(1, [100 - x, 0, 0])]))
  expect(volume(abrirStl(stl(2.9)))).toBeCloseTo(volume(abrirStl(stl(0))), 3)
})

test.each<[string, Isca, object]>([
  ['ponta fina, em que só o fundo do furo tem parede', isca([argola(0.15, [0, 0, 0])], { altura: 18, largura: 16, nariz: 1 }), { motivo: 'furo-na-parede', peca: 0 }],
  ['chumbo rente à barriga', isca([chumbo(1, [30, 0, 0]), chumbo(3, [50, 0, -7.5])]), { motivo: 'parede-fina', peca: 1 }],
  ['chumbo mais largo que o corpo', isca([chumbo(5, [50, 0, 0])], { largura: 9 }), { motivo: 'parede-fina', peca: 0 }],
  ['chumbo com o centro fora', isca([chumbo(1, [50, 0, 60])]), { motivo: 'parede-fina', peca: 0 }],
  ['chumbos quase encostados', isca([chumbo(1, [40, 0, 0]), chumbo(1, [46.5, 0, 0])]), { motivo: 'pesos-perto', peca: 1 }],
  ['garateia embaixo do chumbo', isca([chumbo(1, [50, 0, -2]), garateia(1, [50, 0, -12])]), { motivo: 'furo-no-peso', peca: 1 }],
  ['corpo baixo demais para o furo', isca([garateia(1, [50, 0, -4])], { altura: 8 }), { motivo: 'furo-na-parede', peca: 0 }],
  ['cauda fina demais', isca([garateia(1, [40, 0, 0])], { comprimento: 40, cauda: 2, altura: 8, largura: 6, pico: 0.2 }), { motivo: 'furo-na-parede', peca: 0 }],
  ['duas garateias no mesmo lugar', isca([garateia(1, [50, 0, -12]), garateia(1, [51, 0, -11.9])]), { motivo: 'furos-perto', peca: 1 }],
  ['número que não existe', isca([chumbo(NaN, [50, 0, 0])]), { motivo: 'parede-fina', peca: 0 }],
])('bloqueia: %s', (_, i, esperado) => {
  expect(gerarImpressao(m, i)).toEqual({ ok: false, ...esperado })
})

test('40 iscas sorteadas: ou sai fechada, ou sai um motivo', () => {
  let semente = 11
  const s = (min: number, max: number) => { semente = (semente * 1103515245 + 12345) % 2 ** 31; return min + (semente / 2 ** 31) * (max - min) }
  let prontas = 0
  for (let i = 0; i < 40; i++) {
    const f: FormaCorpo = { comprimento: s(40, 200), altura: s(12, 40), largura: s(8, 40), pico: s(0.2, 0.8), nariz: s(0.5, 1.2), cauda: s(0.5, 1.2), ventre: s(0.3, 0.7) }
    const r = gerarImpressao(m, isca([chumbo(s(0.2, 2), [f.pico * f.comprimento, 0, 0]), argola(0.15, [s(0, 0.029) * f.comprimento, 0, 0]), garateia(1, [f.comprimento, 0, 0])], f))
    if (r.ok) { prontas++; 
      const metades = pecasFechadas(abrirStl(r))
      expect(metades).toHaveLength(2)
      const [inicio, fim] = faixa(metades.flat(), 0)
      expect(Math.max(inicio, f.comprimento - fim)).toBeLessThan(1.2)
    }
    else expect(r.motivo).not.toBe('nao-gerou')
  }
  expect(prontas).toBeGreaterThan(5)
}, 60_000)
