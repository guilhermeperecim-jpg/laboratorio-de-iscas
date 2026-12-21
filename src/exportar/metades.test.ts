import abrirManifold from 'manifold-3d'
import { beforeAll, expect, test } from 'vitest'
import { EXEMPLOS } from '../exemplos.ts'
import { volumeTotal } from '../fisica/volume.ts'
import type { Peca } from '../fisica/massa.ts'
import { gerarMalha, partes, type FormaCorpo } from '../forma/malha.ts'
import { argola, chumbo, ferragem, garateia } from '../pecas.ts'
import type { Isca } from '../simular.ts'
import { FOLGAS, OPCOES } from './folgas.ts'
import { gerarImpressao, gerarTeste, type Impressao } from './metades.ts'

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
/** Furo do pino nas duas metades, com a boca alargada 0,4 mm. */
const furoDoPino = (d: number) => {
  const r = d / 2, boca = (Math.PI * 0.4 * ((r + 0.4) ** 2 + (r + 0.4) * r + r ** 2)) / 3 - Math.PI * 0.4 * r ** 2
  return Math.PI * r ** 2 * 6 + 2 * boca
}
const faixa = (tris: P[][], e: 0 | 1 | 2) => { const v = tris.flat().map((p) => p[e]); return [v.reduce((a, b) => Math.min(a, b)), v.reduce((a, b) => Math.max(a, b))] }

const INTEIROS = Object.entries(EXEMPLOS).filter(([, e]) => !e.forma.cortes)
test.each(INTEIROS)('exemplo %s sai em duas metades fechadas, deitadas e separadas', (_, exemplo) => {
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
  // A conta só fecha se os pinos couberem inteiros, longe do resto.
  const esperado = corpo - pecas.reduce((s, p) => s + cavidade(p), 0) - 2 * furoDoPino(FOLGAS.pino)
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

test.each(Object.entries(EXEMPLOS))('exemplo %s tem dois pinos, e a folga maior tira mais material', (_, exemplo) => {
  const normal = gerarImpressao(m, exemplo)
  expect(normal.ok && normal.pinos).toBe(2)
  const largo = gerarImpressao(m, exemplo, { ...FOLGAS, pino: 2.4 })
  expect(volume(abrirStl(normal)) - volume(abrirStl(largo))).toBeCloseTo(2 * partes(exemplo.forma) * (furoDoPino(2.4) - furoDoPino(FOLGAS.pino)), 0)
})

test('corpo fino demais para os pinos sai sem eles', () => {
  const r = gerarImpressao(m, isca([], { largura: 8 }))
  expect(r.ok && r.pinos).toBe(0)
  expect(pecasFechadas(abrirStl(r))).toHaveLength(2)
})

test.each([[0.05], [2.4], [10]])('peça de teste para chumbo de %s g: duas metades fechadas, com as quatro folgas', (massa) => {
  const stl = abrirStl(gerarTeste(m, isca([chumbo(massa, [50, 0, 0])])))
  const metades = pecasFechadas(stl)
  expect(metades).toHaveLength(2)
  const [x0, x1] = faixa(stl, 0), [z0, z1] = faixa(stl, 2)
  expect(z0).toBe(0)
  expect(Math.max(x1 - x0)).toBeLessThan(70)
  const [a, b] = metades.map((x) => faixa(x, 1))
  const altura = a[1] - a[0]
  expect(b[1] - b[0]).toBeCloseTo(altura, 3)
  const d = Math.cbrt((6 * massa) / (Math.PI * 0.01134))
  const vazios = OPCOES.pitao.reduce((s, v) => s + Math.PI * (v / 2) ** 2 * 8, 0) + OPCOES.pino.reduce((s, v) => s + furoDoPino(v), 0) +
    OPCOES.chumbo.reduce((s, v) => s + (Math.PI / 6) * (d + v) ** 3, 0)
  const cheio = (x1 - x0) * altura * 2 * z1
  const canto = 4.5 * 2 * z1
  expect(Math.abs(cheio - canto - vazios - volume(stl)) / vazios).toBeLessThan(0.02)
})

test('peça de teste de isca sem chumbo também sai', () => {
  expect(gerarTeste(m, isca([])).ok).toBe(true)
})

test('com barbela, a peça de teste traz quatro encaixes e a lingueta solta', () => {
  const comBarbela = isca([], { barbela: { comprimento: 19, largura: 16, angulo: 45 } })
  const pecas = pecasFechadas(abrirStl(gerarTeste(m, comBarbela))), sem = pecasFechadas(abrirStl(gerarTeste(m, isca([]))))
  expect(pecas).toHaveLength(3)
  const [lingueta, ...metades] = pecas.sort((a, b) => volume(a) - volume(b))
  const [z0, z1] = faixa(lingueta, 2), [y0, y1] = faixa(lingueta, 1)
  expect([z0, z1 - z0]).toEqual([0, expect.closeTo(1.6, 3)])
  const largo = y1 - y0
  // O bloco cresce só na altura; o que falta nele é o vazio dos quatro encaixes.
  const [x0, x1] = faixa(metades[0], 0), cresce = faixa(metades[0], 1), antes = faixa(sem[0], 1)
  const extra = (cresce[1] - cresce[0] - (antes[1] - antes[0])) * (x1 - x0) * 2 * faixa(metades[0], 2)[1]
  const vazio = extra + volume(sem.flat()) - volume(metades.flat())
  const esperado = OPCOES.barbela.reduce((s, v) => s + (1.6 + v) * (largo + v) * 7, 0)
  expect(Math.abs(vazio - esperado) / esperado).toBeLessThan(0.02)
})

test('a folga escolhida para a barbela alarga o encaixe do corpo', () => {
  const comBarbela = isca([], { barbela: { comprimento: 19, largura: 16, angulo: 45 } })
  const v = (barbela: number) => volume(abrirStl(gerarImpressao(m, comBarbela, { ...FOLGAS, barbela })))
  expect(v(0.1)).toBeGreaterThan(v(0.7) + 5)
})

test('40 iscas sorteadas: ou sai fechada, ou sai um motivo', () => {
  let semente = 11
  const s = (min: number, max: number) => { semente = (semente * 1103515245 + 12345) % 2 ** 31; return min + (semente / 2 ** 31) * (max - min) }
  let prontas = 0, articuladas = 0
  for (let i = 0; i < 40; i++) {
    const f: FormaCorpo = { comprimento: s(40, 200), altura: s(12, 40), largura: s(8, 40), pico: s(0.2, 0.8), nariz: s(0.5, 1.2), cauda: s(0.5, 1.2), ventre: s(0.3, 0.7), cortes: [[], [0.45], [0.36, 0.66]][i % 3] }
    const r = gerarImpressao(m, isca([chumbo(s(0.2, 2), [(i % 3 ? 0.2 : f.pico) * f.comprimento, 0, 0]), argola(0.15, [s(0, 0.029) * f.comprimento, 0, 0]), garateia(1, [f.comprimento, 0, 0])], f))
    if (r.ok) { prontas++; 
      const metades = pecasFechadas(abrirStl(r))
      expect(metades).toHaveLength(2 * partes(f))
      const [inicio, fim] = faixa(metades.flat(), 0)
      expect(Math.max(inicio, f.comprimento + 4 * (partes(f) - 1) - fim)).toBeLessThan(1.2)
      if (i % 3) articuladas++
    }
    else expect(r.motivo).not.toBe('nao-gerou')
  }
  expect(prontas).toBeGreaterThan(5)
  expect(articuladas).toBeGreaterThan(3)
}, 60_000)

test.each([[1, [0.5]], [2, [0.36, 0.66]]])('isca com %s articulação(ões): cada parte sai em duas metades, separada das outras', (n, cortes) => {
  const r = gerarImpressao(m, isca([], { comprimento: 130, cortes }))
  const metades = pecasFechadas(abrirStl(r))
  expect(metades).toHaveLength(2 * (n + 1))
  expect(r.ok && r.pinos).toBe(2)
  for (const x of metades) expect(faixa(x, 2)[0]).toBeCloseTo(0, 6)
  const lado = metades.filter((x) => faixa(x, 1)[0] > 0).map((x) => faixa(x, 0)).sort((a, b) => a[0] - b[0])
  for (let i = 1; i < lado.length; i++) expect(lado[i][0] - lado[i - 1][1]).toBeGreaterThan(3)
})

test('o vazio de cada articulação é o que a conta da flutuação desconta', () => {
  const f = { comprimento: 130, cortes: [0.5] }, forma = { ...FORMA, ...f }
  const vazio = volumeTotal(gerarMalha(forma, 160, 128)).volume - 4 * furoDoPino(FOLGAS.pino) - volume(abrirStl(gerarImpressao(m, isca([], f))))
  const [{ massa, volume: v }] = ferragem(forma, false)
  expect(Math.abs(vazio - (massa / 0.00785 - v))).toBeLessThan(20)
})

test.each<[string, Isca, object]>([
  ['corpo fino demais para a articulação', isca([], { largura: 8, cortes: [0.5] }), { motivo: 'articulacao-fina' }],
  ['corpo baixo demais para a articulação', isca([], { altura: 8, largura: 14, cortes: [0.5] }), { motivo: 'articulacao-fina' }],
  ['chumbo no caminho do olhal da articulação', isca([chumbo(1, [57, 0, 3])], { cortes: [0.5] }), { motivo: 'articulacao-perto', peca: 0 }],
  ['garateia no caminho do olhal da articulação', isca([garateia(1, [54, 0, -12])], { cortes: [0.5] }), { motivo: 'articulacao-perto', peca: 0 }],
])('bloqueia: %s', (_, i, esperado) => {
  expect(gerarImpressao(m, i)).toEqual({ ok: false, ...esperado })
})

const BARBELA = { comprimento: 20, largura: 18, angulo: 40 }
test.each(Object.entries(EXEMPLOS))('no exemplo %s, a barbela sai deitada, separada e do tamanho do encaixe', (_, exemplo) => {
  const forma = { ...exemplo.forma, barbela: { ...BARBELA, largura: exemplo.forma.largura, angulo: 45 } }
  const pecas = pecasFechadas(abrirStl(gerarImpressao(m, { ...exemplo, forma })))
  expect(pecas).toHaveLength(2 * partes(forma) + 1)
  const [placa, ...metades] = pecas.sort((a, b) => faixa(a, 0)[0] - faixa(b, 0)[0])
  expect(faixa(placa, 2)[0]).toBeCloseTo(0, 5)
  expect(faixa(placa, 2)[1]).toBeCloseTo(1.6, 5)
  expect(faixa(metades.flat(), 0)[0] - faixa(placa, 0)[1]).toBeGreaterThan(3)
  const lingueta = faixa(placa, 0)[1] - faixa(placa, 0)[0] - 20
  expect(lingueta).toBeGreaterThan(2.5)
  // O encaixe tira do corpo um pouco mais do que a lingueta ocupa.
  const semEncaixe = volume(abrirStl(gerarImpressao(m, exemplo)))
  expect(semEncaixe - metades.reduce((s, x) => s + volume(x), 0)).toBeGreaterThan(20)
})

test('a barbela não encaixa em cima de um chumbo nem num nariz fino', () => {
  expect(gerarImpressao(m, isca([chumbo(2, [16, 0, -2])], { barbela: BARBELA }))).toEqual({ ok: false, motivo: 'barbela-nao-cabe' })
  expect(gerarImpressao(m, isca([], { barbela: BARBELA, altura: 8, largura: 6, nariz: 2 }))).toEqual({ ok: false, motivo: 'barbela-nao-cabe' })
})
