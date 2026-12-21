import type { Manifold, ManifoldToplevel } from 'manifold-3d'
import type { Peca, Pendurado, PesoInterno } from '../fisica/massa.ts'
import { contornoDaBarbela, ESPESSURA, larguraDaLingueta, lugarDaBarbela } from '../forma/barbela.ts'
import { alturaDoLado, alturaDosOlhais, dentroDoCorpo, gerarMalha, gerarParte, partes, pontas, raioRelativo, VAO, type FormaCorpo, type V3 } from '../forma/malha.ts'
import { diametroChumbo } from '../pecas.ts'
import type { Isca } from '../simular.ts'
import { FOLGAS, OPCOES, type Folgas } from './folgas.ts'
import { escreverStl } from './stl.ts'

export type Bloqueio = 'parede-fina' | 'pesos-perto' | 'furo-na-parede' | 'furo-no-peso' | 'furos-perto' | 'articulacao-fina' | 'articulacao-perto' | 'barbela-nao-cabe' | 'nao-gerou'
/** `pinos` é quantos alinham as duas metades de cada parte: 2, ou 0 se faltaram em alguma. */
export type Impressao = { ok: true; stl: ArrayBuffer; pinos: number } | { ok: false; motivo: Bloqueio; peca?: number }

/** Tudo em mm. */
const PAREDE = 1.2
const FUNDO_FURO = 8
/** Quanto o pino entra em cada metade. */
const FUNDO_PINO = 3
/** A primeira camada espalha na mesa e fecharia a boca do furo do pino. */
const BOCA = 0.4
/** Dois pinos mais juntos que isso não seguram o giro. */
const ENTRE_PINOS = 10
export const ENTRE_METADES = 5
export const ENTRE_PARTES = 4
/** Onde a argola do olhal gira em volta do pino da articulação. */
const RASGO = { raio: 3, alto: 3 }
/** Quanto a barbela entra no corpo, e quanto falta para ela encostar no fundo. */
const LINGUETA = { fundo: 7, minimo: 3, folga: 0.3 }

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

/**
 * Articulação: o pino de aço corre num canal fechado dentro da parte da frente e passa pelos dois olhais,
 * que giram nos rasgos e se enroscam na parte de trás.
 */
function articulacao(f: FormaCorpo, corte: number, folgas: Folgas) {
  const c = corte * f.comprimento, pino = c - VAO.pino, r = raioRelativo(f, pino / f.comprimento)
  const olhais = [1, -1].map((lado): V3 => [c + VAO.meio, 0, lado * alturaDosOlhais(f, corte)])
  const [alto, baixo] = [alturaDoLado(f, 1) * r - PAREDE, -alturaDoLado(f, -1) * r + PAREDE]
  const inteiro = { ...f, cortes: undefined }
  const frente = pino - RASGO.raio - PAREDE
  // O rasgo e a parede dele, na ponta e no meio, nas duas alturas; e um rasgo longe do outro.
  const cabe = 2 * olhais[0][2] - RASGO.alto >= PAREDE && [frente, pino, c].every((x) => olhais.every(([, , z]) =>
    dentroDoCorpo(inteiro, [x, 0, z + Math.sign(z) * (RASGO.alto / 2 + PAREDE)]) && (x === frente || dentroDoCorpo(inteiro, [x, RASGO.raio + PAREDE, z]))))
  const linha = (n: number, ponto: (i: number) => V3) => Array.from({ length: n + 1 }, (_, i) => ponto(i))
  return {
    pino, olhais, alto, baixo, cabe,
    /** O que outra peça não pode encostar: pontos com um raio em volta. */
    ocupa: [
      ...olhais.map(([, , z]) => ({ raio: RASGO.raio, pontos: linha(4, (i) => [pino + (i * VAO.pino) / 4, 0, z]) })),
      ...olhais.map((o) => ({ raio: folgas.pitao / 2, pontos: linha(FUNDO_FURO * 4, (i) => andar(o, [1, 0, 0], i / 4)) })),
      { raio: folgas.pitao / 2, pontos: linha(40, (i) => [pino, 0, baixo + ((alto - baixo) * i) / 40]) },
    ],
  }
}

/** O que o encaixe da barbela ocupa, até `fundo` mm para dentro da barriga. */
function encaixeDaBarbela(f: FormaCorpo, fundo: number, folga: number) {
  const { raiz, direcao } = lugarDaBarbela(f)!, largo = larguraDaLingueta(f) + folga
  const colunas = Math.ceil(largo), dentro = direcao.map((v) => -v) as V3
  const pontos = Array.from({ length: 2 * fundo + 1 }, (_, i) => Array.from({ length: colunas + 1 }, (_, j) => {
    const [x, , z] = andar(raiz, dentro, i / 2)
    return [x, (j / colunas - 0.5) * largo, z] as V3
  }))
  return { largo, raio: (ESPESSURA + folga) / 2, pontos }
}

/** Confere as paredes e escolhe onde vão os pinos: um perto de cada ponta de cada parte, ou nenhum se não couberem os dois. */
function planejar({ forma, pecas }: Isca, folgas: Folgas): { bloqueio: Impressao } | { pinos: V3[]; faltou: boolean; lingueta: number } {
  const raioFuro = folgas.pitao / 2, raioPino = folgas.pino / 2
  const raioCavidade = (p: PesoInterno) => (p.diametro + folgas.chumbo) / 2
  const superficie = gerarMalha(forma, 400, 256).posicoes
  /** Quanto há de material em volta de um ponto; negativo ou NaN não passa em nenhuma regra. */
  const material = (p: V3) => {
    if (!dentroDoCorpo(forma, p)) return -1
    let menor = Infinity
    for (let i = 0; i < superficie.length; i += 3) menor = Math.min(menor, (superficie[i] - p[0]) ** 2 + (superficie[i + 1] - p[1]) ** 2 + (superficie[i + 2] - p[2]) ** 2)
    // A face da articulação é plana e só tem pontos na beira: a distância até ela sai direto da conta.
    const faces = (forma.cortes ?? []).map((c) => (Math.abs(p[0] - c * forma.comprimento) - VAO.meio - Math.abs(p[1]) * VAO.abre) / Math.hypot(1, VAO.abre))
    return Math.min(Math.sqrt(menor), ...faces)
  }
  const nao = (motivo: Bloqueio, peca: number) => ({ bloqueio: { ok: false, motivo, peca } as const })

  const juntas = (forma.cortes ?? []).map((c) => articulacao(forma, c, folgas))
  if (juntas.some((j) => !j.cabe || j.olhais.some((o) => [16, 20, 24, 28, 32].some((k) => !(material(andar(o, [1, 0, 0], k / 4)) - raioFuro >= PAREDE)))))
    return { bloqueio: { ok: false, motivo: 'articulacao-fina' } }
  const ocupado = juntas.flatMap((j) => j.ocupa)
  const livre = (p: V3, raio: number) => ocupado.every((o) => o.pontos.every((a) => distancia(p, a) - raio - o.raio >= PAREDE))

  for (const [i, p] of pecas.entries()) {
    const antes = pecas.slice(0, i)
    if (p.tipo === 'interno') {
      if (!(material(p.posicao) - raioCavidade(p) >= PAREDE)) return nao('parede-fina', i)
      if (antes.some((o) => o.tipo === 'interno' && distancia(o.posicao, p.posicao) - raioCavidade(o) - raioCavidade(p) < PAREDE)) return nao('pesos-perto', i)
      if (!livre(p.posicao, raioCavidade(p))) return nao('articulacao-perto', i)
    }
    if (p.tipo === 'pendurado') {
      const linha = linhaDoFuro(forma, p)
      // A metade da boca fica de fora da regra: ali o corpo ainda está começando. A de dentro precisa segurar o pitão.
      if (![16, 20, 24, 28, 32].every((k) => material(linha[k]) - raioFuro >= PAREDE)) return nao('furo-na-parede', i)
      const perto = (o: Peca) => o.tipo === 'pendurado' &&
        linhaDoFuro(forma, o).some((a) => linha.some((b) => distancia(a, b) < 2 * raioFuro + PAREDE))
      if (antes.some(perto)) return nao('furos-perto', i)
      if (pecas.some((o) => o.tipo === 'interno' && linha.some((a) => distancia(a, o.posicao) - raioCavidade(o) - raioFuro < PAREDE))) return nao('furo-no-peso', i)
      if (!linha.every((a) => livre(a, raioFuro))) return nao('articulacao-perto', i)
    }
  }

  let lingueta = 0
  if (forma.barbela) {
    for (let fundo = LINGUETA.fundo; !lingueta && fundo >= LINGUETA.minimo; fundo -= 0.5) {
      const { raio, pontos } = encaixeDaBarbela(forma, fundo, folgas.barbela)
      const cabe = pontos.every((fileira, i) => fileira.every((p) =>
        // Perto da boca o corpo ainda está começando, como nos furos. Quem segura a barbela é o fundo.
        (i < fundo || material(p) - (i === 2 * fundo ? raio + PAREDE : 0) >= 0) && livre(p, raio) && pecas.every((o) =>
          o.tipo === 'interno' ? distancia(p, o.posicao) - raioCavidade(o) - raio >= PAREDE
          : o.tipo === 'livre' || linhaDoFuro(forma, o).every((a) => distancia(p, a) - raioFuro - raio >= PAREDE))))
      if (cabe) { lingueta = fundo; ocupado.push({ raio, pontos: pontos.flat() }) }
    }
    if (!lingueta) return { bloqueio: { ok: false, motivo: 'barbela-nao-cabe' } }
  }

  const linhas = pecas.filter((p) => p.tipo === 'pendurado').map((p) => linhaDoFuro(forma, p))
  const cabe = (p: V3) =>
    livre(p, raioPino) &&
    pecas.every((o) => o.tipo !== 'interno' || distancia(p, o.posicao) - raioCavidade(o) - raioPino >= PAREDE) &&
    linhas.every((l) => l.every((a) => distancia(p, a) - raioFuro - raioPino >= PAREDE)) &&
    material(p) - raioPino >= PAREDE && material([p[0], FUNDO_PINO, p[2]]) - raioPino >= PAREDE
  /** Primeiro lugar que serve entre `x0` e `x1`, a partir de um dos lados. */
  const procurar = ([x0, x1]: [number, number], daCauda: boolean) => {
    for (let mm = 5; mm < x1 - x0 - 5; mm++) {
      const x = daCauda ? x1 - mm : x0 + mm
      for (const k of [0, -0.3, 0.3, -0.6, 0.6]) {
        const p: V3 = [x, 0, k * alturaDoLado(forma, k) * raioRelativo(forma, x / forma.comprimento)]
        if (cabe(p)) return p
      }
    }
  }
  const porParte = Array.from({ length: partes(forma) }, (_, k) => {
    const trecho = pontas(forma, k, 0)
    const frente = procurar(trecho, false), tras = frente && procurar(trecho, true)
    return frente && tras && tras[0] - frente[0] >= ENTRE_PINOS ? [frente, tras] : []
  })
  return { pinos: porParte.flat(), faltou: porParte.some((p) => !p.length), lingueta }
}

/** O WebAssembly não tem coletor de lixo: cada sólido precisa ser solto à mão. */
function comLimpeza(fazer: (guardar: (m: Manifold) => Manifold) => Impressao): Impressao {
  const solidos: Manifold[] = []
  try {
    return fazer((m) => { solidos.push(m); return m })
  } catch {
    return { ok: false, motivo: 'nao-gerou' }
  } finally {
    solidos.forEach((s) => s.delete())
  }
}

/** Cilindro que começa 2 mm para fora da boca, para ela sair limpa. */
function furoDoPitao({ Manifold }: ManifoldToplevel, guardar: (m: Manifold) => Manifold, boca: V3, d: V3, raio: number) {
  const furo = guardar(Manifold.cylinder(FUNDO_FURO + 2, raio, raio, 32))
  return guardar(guardar(furo.rotate([d[2] < 0 ? 180 : 0, 90 * d[0], 0])).translate(andar(boca, d, -2)))
}

function furoDoPino({ Manifold }: ManifoldToplevel, guardar: (m: Manifold) => Manifold, centro: V3, raio: number) {
  const partes = [
    Manifold.cylinder(2 * FUNDO_PINO, raio, raio, 32, true),
    Manifold.cylinder(BOCA, raio + BOCA, raio, 32),
    guardar(Manifold.cylinder(BOCA, raio + BOCA, raio, 32)).rotate([180, 0, 0]),
  ].map(guardar)
  return guardar(guardar(guardar(Manifold.union(partes)).rotate([90, 0, 0])).translate(centro))
}

/** A barbela deitada na mesa, na frente do nariz, com a ponta virada para longe. */
function placaDaBarbela({ Manifold }: ManifoldToplevel, guardar: (m: Manifold) => Manifold, f: FormaCorpo, lingueta: number) {
  const pe = larguraDaLingueta(f) / 2, entra = lingueta - LINGUETA.folga
  const lado = contornoDaBarbela(f).map(([s, y]): [number, number] => [-s, y])
  const ponta = lado.pop()!
  const contorno: [number, number][] = [[entra, pe], ...lado, ponta, ...lado.reverse().map(([x, y]): [number, number] => [x, -y]), [entra, -pe]]
  return guardar(guardar(Manifold.extrude([contorno], ESPESSURA)).translate([-entra - ENTRE_METADES, 0, 0]))
}

/** Corta no plano do meio e deita as metades com o corte na mesa; `soltas` já vêm deitadas. */
function cortar({ Manifold }: ManifoldToplevel, guardar: (m: Manifold) => Manifold, furado: Manifold, pinos: number, soltas: Manifold[] = []): Impressao {
  const [direita, esquerda] = furado.splitByPlane([0, 1, 0], 0).map(guardar)
  const deitar = (metade: Manifold, lado: 1 | -1) => {
    const deitada = guardar(metade.rotate([90 * lado, 0, 0]))
    const { min, max } = deitada.boundingBox()
    return guardar(deitada.translate([0, lado > 0 ? ENTRE_METADES / 2 - min[1] : -ENTRE_METADES / 2 - max[1], -min[2]]))
  }
  const metades = [deitar(direita, 1), deitar(esquerda, -1), ...soltas]
  if (metades.some((x) => x.status() !== 'NoError' || x.isEmpty())) return { ok: false, motivo: 'nao-gerou' }
  const pronta = guardar(Manifold.union(metades)).getMesh()
  return { ok: true, stl: escreverStl(pronta.vertProperties, pronta.triVerts), pinos }
}

export function gerarImpressao(modulo: ManifoldToplevel, isca: Isca, folgas: Folgas = FOLGAS): Impressao {
  const plano = planejar(isca, folgas)
  if ('bloqueio' in plano) return plano.bloqueio
  const { Manifold, Mesh } = modulo
  return comLimpeza((guardar) => {
    const { forma, pecas } = isca
    const vazios = plano.pinos.map((p) => furoDoPino(modulo, guardar, p, folgas.pino / 2))
    for (const p of pecas) {
      if (p.tipo === 'interno') vazios.push(guardar(guardar(Manifold.sphere((p.diametro + folgas.chumbo) / 2, 64)).translate(p.posicao)))
      if (p.tipo === 'pendurado') {
        const { boca, direcao } = furoDe(forma, p)
        vazios.push(furoDoPitao(modulo, guardar, boca, direcao, folgas.pitao / 2))
      }
    }
    for (const c of forma.cortes ?? []) {
      const { pino, olhais, alto, baixo } = articulacao(forma, c, folgas), raio = folgas.pitao / 2
      vazios.push(guardar(guardar(Manifold.cylinder(alto - baixo, raio, raio, 32)).translate([pino, 0, baixo])))
      for (const olhal of olhais) {
        vazios.push(
          furoDoPitao(modulo, guardar, olhal, [1, 0, 0], raio),
          guardar(guardar(Manifold.cylinder(RASGO.alto, RASGO.raio, RASGO.raio, 48, true)).translate([pino, 0, olhal[2]])),
          guardar(guardar(Manifold.cube([VAO.pino, 2 * RASGO.raio, RASGO.alto], true)).translate([pino + VAO.pino / 2, 0, olhal[2]])),
        )
      }
    }
    if (forma.barbela) {
      const { raiz, direcao } = lugarDaBarbela(forma)!, { largo, raio } = encaixeDaBarbela(forma, plano.lingueta, folgas.barbela)
      const caixa = guardar(guardar(Manifold.cube([plano.lingueta + 4, largo, 2 * raio], true)).translate([plano.lingueta / 2 - 2, 0, 0]))
      vazios.push(guardar(guardar(caixa.rotate([0, (Math.atan2(direcao[2], -direcao[0]) * 180) / Math.PI, 0])).translate(raiz)))
    }
    const vazio = vazios.length ? guardar(Manifold.union(vazios)) : null
    const prontas = Array.from({ length: partes(forma) }, (_, k) => {
      const malha = gerarParte(forma, k, k || forma.cortes?.length ? 80 : 160, 128)
      const parte = guardar(new Manifold(new Mesh({ numProp: 3, vertProperties: Float32Array.from(malha.posicoes), triVerts: malha.indices })))
      return guardar((vazio ? guardar(parte.subtract(vazio)) : parte).translate([k * ENTRE_PARTES, 0, 0]))
    })
    return cortar(modulo, guardar, guardar(Manifold.union(prontas)), plano.faltou ? 0 : 2, forma.barbela && [placaDaBarbela(modulo, guardar, forma, plano.lingueta)])
  })
}

/**
 * Bloco com as quatro folgas de cada furo, cortado e deitado como a isca, para a impressora errar igual.
 * Um canto cortado marca a coluna mais justa. A cavidade é a do maior chumbo da isca.
 * Com barbela, traz também os encaixes, em cima, e uma lingueta solta para provar.
 */
export function gerarTeste(modulo: ManifoldToplevel, { forma, pecas }: Isca): Impressao {
  const { Manifold } = modulo
  const chumbo = Math.max(0, ...pecas.map((p) => (p.tipo === 'interno' ? p.diametro : 0))) || diametroChumbo(1)
  const maior = chumbo + Math.max(...OPCOES.chumbo)
  const coluna = Math.max(10, maior + 2 * PAREDE), lingueta = forma.barbela ? larguraDaLingueta(forma) : 0
  const meia = Math.max(FUNDO_PINO + 1.5, maior / 2 + 1.5, (lingueta + Math.max(...OPCOES.barbela)) / 2 + PAREDE)
  const alturaPino = FUNDO_FURO + 4, alturaChumbo = alturaPino + 3 + maior / 2
  const topo = alturaChumbo + maior / 2 + 1.5 + (lingueta && LINGUETA.fundo)
  return comLimpeza((guardar) => {
    const lado = 3 * Math.SQRT2
    const bloco = guardar(guardar(Manifold.cube([4 * coluna, 2 * meia, topo])).translate([0, -meia, 0]))
    const vazios = [guardar(guardar(Manifold.cube([lado, 2 * meia + 2, lado], true)).rotate([0, 45, 0]))]
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * coluna
      vazios.push(
        furoDoPitao(modulo, guardar, [x, 0, 0], [0, 0, 1], OPCOES.pitao[i] / 2),
        furoDoPino(modulo, guardar, [x, 0, alturaPino], OPCOES.pino[i] / 2),
        guardar(guardar(Manifold.sphere((chumbo + OPCOES.chumbo[i]) / 2, 64)).translate([x, 0, alturaChumbo])),
      )
      const folga = OPCOES.barbela[i]
      if (lingueta) vazios.push(guardar(guardar(Manifold.cube([ESPESSURA + folga, lingueta + folga, 2 * LINGUETA.fundo], true)).translate([x, 0, topo])))
    }
    const solta = lingueta ? [guardar(guardar(Manifold.cube([LINGUETA.fundo + 10, lingueta, ESPESSURA])).translate([-LINGUETA.fundo - 10 - ENTRE_METADES, 0, 0]))] : []
    return cortar(modulo, guardar, guardar(bloco.subtract(guardar(Manifold.union(vazios)))), 0, solta)
  })
}
