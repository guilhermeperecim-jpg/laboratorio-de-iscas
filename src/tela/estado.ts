import type { Peca, PesoCorpo } from '../fisica/massa.ts'
import { alturaDoLado, type Barbela, type FormaCorpo, type V3 } from '../forma/malha.ts'
import { argola, chumbo, diametroChumbo, garateia, volumeAco } from '../pecas.ts'
import { encaixar, MAX_PECAS, type Acabamento, type Pintura, type Projeto } from '../projeto/formato.ts'
import { BARBELA, CORTES, naArticulacao, type Isca } from '../simular.ts'

export interface Estado {
  atual: Projeto
  selecionada: number | null
  passado: Projeto[]
  futuro: Projeto[]
  /** Um arraste inteiro vira um passo só: 'gravado' quer dizer que o passo já foi guardado. */
  gesto: 'nenhum' | 'aberto' | 'gravado'
}
export type Acao =
  | { tipo: 'comecar-gesto' }
  | { tipo: 'terminar-gesto' }
  | { tipo: 'forma'; mudanca: Partial<FormaCorpo> }
  | { tipo: 'partes'; quantas: 1 | 2 | 3 }
  | { tipo: 'barbela'; tem: boolean }
  | { tipo: 'mudar-barbela'; mudanca: Partial<Barbela> }
  | { tipo: 'mover-corte'; indice: number; lugar: number }
  | { tipo: 'mover-peca'; indice: number; x: number; z: number }
  | { tipo: 'mudar-peca'; indice: number; massa: number }
  | { tipo: 'trocar-peca'; indice: number; peca: Peca }
  | { tipo: 'adicionar'; peca: 'chumbo' | 'garateia' | 'argola' }
  | { tipo: 'remover'; indice: number }
  | { tipo: 'corpo'; corpo: PesoCorpo }
  | { tipo: 'agua'; agua: Isca['agua'] }
  | { tipo: 'pintura'; pintura: Pintura }
  | { tipo: 'acabamento'; acabamento: Acabamento }
  | { tipo: 'selecionar'; indice: number | null }
  | { tipo: 'abrir'; projeto: Projeto }
  | { tipo: 'desfazer' }
  | { tipo: 'refazer' }

const PASSOS = 100
/** Onde tentar pôr uma peça nova, do nariz (0) à cauda (1). */
const VAGAS = {
  chumbo: [0.5, 0.65, 0.35, 0.42, 0.58, 0.72, 0.28],
  garateia: [0.6, 0.75, 0.3, 0.9, 0.15, 0.45],
  argola: [0, 1, 0.25, 0.8, 0.35, 0.5],
}

export const iniciar = (projeto: Projeto): Estado => ({ atual: projeto, selecionada: 0, passado: [], futuro: [], gesto: 'nenhum' })

function comForma(isca: Isca, forma: FormaCorpo): Isca {
  const pecas = isca.pecas.map((p) => {
    const [x, , z] = p.posicao
    return encaixar(forma, p, (x * forma.comprimento) / isca.forma.comprimento, (z * alturaDoLado(forma, z)) / alturaDoLado(isca.forma, z))
  })
  return { ...isca, forma, pecas }
}

function comMassa(p: Peca, massa: number): Peca {
  if (p.tipo === 'interno') return { ...p, massa, diametro: diametroChumbo(massa) }
  return p.tipo === 'pendurado' ? { ...p, massa, volume: volumeAco(massa) } : { ...p, massa }
}

function nova(isca: Isca, qual: 'chumbo' | 'garateia' | 'argola'): Peca {
  const f = isca.forma
  if (qual !== 'chumbo') {
    const longe = (u: number) => isca.pecas.every((p) => p.tipo !== 'pendurado' || Math.abs(p.posicao[0] - u * f.comprimento) > 3)
    const u = VAGAS[qual].find(longe) ?? VAGAS[qual][0]
    return encaixar(f, qual === 'garateia' ? garateia(1.2, [0, 0, 0]) : argola(0.15, [0, 0, 0]), u * f.comprimento, -1)
  }
  const lugares = VAGAS.chumbo.map((u): V3 => [u * f.comprimento, 0, -alturaDoLado(f, -1) * 0.25])
  const cabe = (l: V3) => isca.pecas.every((p) => p.tipo !== 'interno' || Math.hypot(...l.map((v, i) => v - p.posicao[i])) > (p.diametro + diametroChumbo(1)) / 2)
  return chumbo(1, lugares.find(cabe) ?? lugares[0])
}

const prender = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
/** Mantém a barbela dentro das medidas que valem. */
const conferirBarbela = (b: Barbela): Barbela => ({
  comprimento: prender(b.comprimento, ...BARBELA.comprimento), largura: prender(b.largura, ...BARBELA.largura), angulo: prender(b.angulo, ...BARBELA.angulo),
})
const IDEAL = { 1: [], 2: [0.5], 3: [0.36, 0.66] }

/** Articulações o mais perto possível do lugar ideal, longe dos chumbos e dos furos das outras peças. */
function acharCortes({ forma: f, pecas }: Isca, quantas: 1 | 2 | 3): number[] {
  const soltas = pecas.filter((p) => p.tipo === 'interno' || (p.posicao[0] > 0.03 * f.comprimento && p.posicao[0] < 0.97 * f.comprimento))
  const raio = (p: Peca) => (p.tipo === 'interno' ? p.diametro / 2 : 1)
  // Os olhais entram 8 mm na parte de trás; se não houver lugar assim, basta não pegar no vão.
  const folgada = (c: number) => soltas.every((p) => { const d = p.posicao[0] - c * f.comprimento; return d + raio(p) < -7 || d - raio(p) > 10 })
  const cabe = (c: number) => soltas.every((p) => !naArticulacao({ ...f, cortes: [c] }, p.posicao[0], raio(p)))
  const cortes: number[] = []
  IDEAL[quantas].forEach((ideal, i, todos) => {
    const min = i ? cortes[i - 1] + CORTES.entre : CORTES.faixa[0], max = i < todos.length - 1 ? 0.55 : CORTES.faixa[1]
    const lugares = Array.from({ length: 121 }, (_, k) => ideal + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.01).filter((c) => c >= min && c <= max)
    cortes.push(lugares.find(folgada) ?? lugares.find(cabe) ?? prender(ideal, min, max))
  })
  return cortes
}

const trocar = <T>(lista: T[], indice: number, mudar: (x: T) => T) => lista.map((x, i) => (i === indice ? mudar(x) : x))

function mudar(e: Estado, isca: Partial<Isca>, resto: Partial<Estado> = {}): Estado {
  return gravar(e, { ...e.atual, isca: { ...e.atual.isca, ...isca } }, resto)
}

function gravar(e: Estado, atual: Projeto, resto: Partial<Estado> = {}): Estado {
  if (JSON.stringify(atual) === JSON.stringify(e.atual)) return { ...e, ...resto }
  const passado = e.gesto === 'gravado' ? e.passado : [...e.passado, e.atual].slice(-PASSOS)
  return { ...e, atual, passado, futuro: [], gesto: e.gesto === 'nenhum' ? 'nenhum' : 'gravado', ...resto }
}

function voltar(e: Estado, atual: Projeto, passado: Projeto[], futuro: Projeto[]): Estado {
  const existe = e.selecionada !== null && e.selecionada < atual.isca.pecas.length
  return { atual, passado, futuro, selecionada: existe ? e.selecionada : null, gesto: 'nenhum' }
}

export function reduzir(e: Estado, a: Acao): Estado {
  const { isca } = e.atual
  // A peça ou a forma que está sendo puxada não pode sumir no meio do gesto.
  if (e.gesto !== 'nenhum' && ['remover', 'abrir', 'desfazer', 'refazer'].includes(a.tipo)) return e
  switch (a.tipo) {
    case 'comecar-gesto': return { ...e, gesto: 'aberto' }
    case 'terminar-gesto': return { ...e, gesto: 'nenhum' }
    case 'forma': {
      const forma = { ...isca.forma, ...a.mudanca }
      // Recalcular as peças com a mesma forma mudaria a última casa delas.
      return JSON.stringify(forma) === JSON.stringify(isca.forma) ? e : mudar(e, comForma(isca, forma))
    }
    case 'partes': {
      const { cortes: _, ...inteira } = isca.forma, cortes = acharCortes(isca, a.quantas)
      return mudar(e, { forma: cortes.length ? { ...inteira, cortes } : inteira })
    }
    case 'barbela': {
      const { barbela: _, ...sem } = isca.forma
      const nova = conferirBarbela({ comprimento: Math.round(0.17 * sem.comprimento), largura: Math.round(sem.largura), angulo: 45 })
      return mudar(e, { forma: a.tem ? { ...sem, barbela: nova } : sem })
    }
    case 'mudar-barbela': return isca.forma.barbela ? mudar(e, { forma: { ...isca.forma, barbela: conferirBarbela({ ...isca.forma.barbela, ...a.mudanca }) } }) : e
    case 'mover-corte': {
      const cortes = [...(isca.forma.cortes ?? [])]
      const min = a.indice ? cortes[a.indice - 1] + CORTES.entre : CORTES.faixa[0]
      const max = a.indice < cortes.length - 1 ? cortes[a.indice + 1] - CORTES.entre : CORTES.faixa[1]
      cortes[a.indice] = prender(a.lugar, min, max)
      return mudar(e, { forma: { ...isca.forma, cortes } })
    }
    case 'mover-peca': return mudar(e, { pecas: trocar(isca.pecas, a.indice, (p) => encaixar(isca.forma, p, a.x, a.z)) })
    case 'mudar-peca': return mudar(e, { pecas: trocar(isca.pecas, a.indice, (p) => comMassa(p, a.massa)) })
    case 'trocar-peca': return mudar(e, { pecas: trocar(isca.pecas, a.indice, () => a.peca) })
    case 'adicionar': return isca.pecas.length >= MAX_PECAS ? e : mudar(e, { pecas: [...isca.pecas, nova(isca, a.peca)] }, { selecionada: isca.pecas.length })
    case 'remover': return mudar(e, { pecas: isca.pecas.filter((_, i) => i !== a.indice) }, { selecionada: null })
    case 'corpo': return mudar(e, { corpo: a.corpo })
    case 'agua': return mudar(e, { agua: a.agua })
    case 'pintura': return gravar(e, { ...e.atual, pintura: a.pintura })
    case 'acabamento': return gravar(e, { ...e.atual, acabamento: a.acabamento })
    case 'selecionar': return { ...e, selecionada: a.indice }
    case 'abrir': return gravar(e, a.projeto, { selecionada: 0 })
    case 'desfazer': return e.passado.length ? voltar(e, e.passado.at(-1)!, e.passado.slice(0, -1), [e.atual, ...e.futuro]) : e
    case 'refazer': return e.futuro.length ? voltar(e, e.futuro[0], [...e.passado, e.atual], e.futuro.slice(1)) : e
  }
}
