import type { Peca, PesoCorpo } from '../fisica/massa.ts'
import { alturaDoLado, raioRelativo, type FormaCorpo } from '../forma/malha.ts'
import { argola, chumbo, garateia } from '../pecas.ts'
import { BARBELA, CORTES, type Isca } from '../simular.ts'

export type Pintura = 'tucunare' | 'lambari' | 'osso'
export type Acabamento = 'fosca' | 'verniz' | 'cromada' | 'holografica'
/** A pintura e o acabamento não entram na conta. */
export interface Projeto { isca: Isca; pintura: Pintura; acabamento: Acabamento }
export type Leitura = { ok: true; projeto: Projeto } | { ok: false; motivo: 'estragado' | 'versao-nova' }

/** Faixa que a tela deixa usar em cada medida: mm, ou fração como em FormaCorpo. */
export const ALCANCE = {
  comprimento: [40, 200], altura: [8, 40], largura: [6, 40], pico: [0.2, 0.8], ventre: [0.2, 0.8], nariz: [0.5, 2], cauda: [0.5, 2],
} as const
/** Em g. */
export const MASSA = { chumbo: [0.05, 10], garateia: [0.05, 5], argola: [0.05, 5], corpo: [0.1, 300] } as const
export const PREENCHIMENTO = [0.1, 1] as const
export const MAX_PECAS = 30

const VERSAO = 1
const LETRAS = 20_000
const PECAS = { chumbo, garateia, argola }

/** Põe a peça num lugar que vale: garateia e argola grudam no contorno. */
export function encaixar(f: FormaCorpo, p: Peca, x: number, z: number): Peca {
  const preso = Math.max(0, Math.min(f.comprimento, x))
  let altura = Math.max(-alturaDoLado(f, -1), Math.min(alturaDoLado(f, 1), z))
  if (p.tipo === 'pendurado') {
    const u = preso / f.comprimento
    const lado = p.modelo === 'argola' && z > 0 ? 1 : -1
    altura = u < 0.03 || u > 0.97 ? 0 : lado * alturaDoLado(f, lado) * raioRelativo(f, u)
  }
  return { ...p, posicao: [preso, 0, altura] }
}

/** Só o que a pessoa escolhe: diâmetro do chumbo e volume do aço são recalculados ao abrir. */
export function resumir({ isca, pintura, acabamento }: Projeto) {
  const { comprimento, altura, largura, pico, nariz, cauda, ventre, cortes, barbela: b } = isca.forma
  return {
    versao: VERSAO,
    pintura,
    acabamento,
    agua: isca.agua,
    forma: { comprimento, altura, largura, pico, nariz, cauda, ventre, ...(cortes?.length ? { cortes } : {}), ...(b ? { barbela: { comprimento: b.comprimento, largura: b.largura, angulo: b.angulo } } : {}) },
    corpo: isca.corpo.tipo === 'medido' ? { massa: isca.corpo.massa } : { densidade: isca.corpo.densidade, preenchimento: isca.corpo.preenchimento },
    pecas: isca.pecas.map((p) => {
      if (p.tipo === 'livre') throw new Error('Peso livre ainda não existe na tela')
      return { peca: p.tipo === 'interno' ? 'chumbo' : p.modelo, massa: p.massa, x: p.posicao[0], z: p.posicao[2] }
    }),
  }
}

export const escrever = (p: Projeto) => JSON.stringify(resumir(p), null, 2)

export function ler(texto: string): Leitura {
  if (texto.length > LETRAS) return { ok: false, motivo: 'estragado' }
  try {
    return conferir(JSON.parse(texto))
  } catch {
    return { ok: false, motivo: 'estragado' }
  }
}

function numero(v: unknown, [min, max]: readonly [number, number]): number {
  // A tolerância é para a última casa: 40,00000000000001 é 40.
  if (typeof v !== 'number' || !(v >= min - 1e-6 && v <= max + 1e-6)) throw new Error('fora da faixa')
  return Math.max(min, Math.min(max, v))
}

function umDe<T extends string>(v: unknown, opcoes: readonly T[]): T {
  if (!opcoes.includes(v as T)) throw new Error('desconhecido')
  return v as T
}

/** Recebe qualquer coisa. Ou tudo confere, ou lança erro. */
export function conferir(o: any): Leitura {
  if (typeof o.versao === 'number' && o.versao > VERSAO) return { ok: false, motivo: 'versao-nova' }
  if (o.versao !== VERSAO) throw new Error('versão')
  const forma = Object.fromEntries(Object.entries(ALCANCE).map(([k, faixa]) => [k, numero(o.forma[k], faixa)])) as unknown as FormaCorpo
  const cortes = o.forma.cortes ?? []
  if (!Array.isArray(cortes) || cortes.length > CORTES.maximo) throw new Error('articulações')
  if (cortes.length) forma.cortes = cortes.map((c) => numero(c, CORTES.faixa))
  if (forma.cortes?.some((c, i, todos) => i > 0 && c - todos[i - 1] < CORTES.entre - 1e-6)) throw new Error('articulações juntas')
  const b = o.forma.barbela
  if (b != null) forma.barbela = { comprimento: numero(b.comprimento, BARBELA.comprimento), largura: numero(b.largura, BARBELA.largura), angulo: numero(b.angulo, BARBELA.angulo) }
  const corpo: PesoCorpo = 'massa' in o.corpo
    ? { tipo: 'medido', massa: numero(o.corpo.massa, MASSA.corpo) }
    : { tipo: 'estimado', densidade: numero(o.corpo.densidade, [0.1, 5]), preenchimento: numero(o.corpo.preenchimento, PREENCHIMENTO) }
  if (!Array.isArray(o.pecas) || o.pecas.length > MAX_PECAS) throw new Error('peças')
  const pecas = o.pecas.map((p: any) => {
    const qual = umDe(p.peca, ['chumbo', 'garateia', 'argola'])
    return encaixar(forma, PECAS[qual](numero(p.massa, MASSA[qual]), [0, 0, 0]), numero(p.x, [0, 200]), numero(p.z, [-1000, 1000]))
  })
  return {
    ok: true,
    projeto: {
      pintura: umDe(o.pintura, ['tucunare', 'lambari', 'osso']),
      // As iscas guardadas antes de existir o acabamento não trazem este campo.
      acabamento: umDe(o.acabamento ?? 'verniz', ['fosca', 'verniz', 'cromada', 'holografica']),
      isca: { forma, corpo, pecas, agua: umDe(o.agua, ['doce', 'salgada']) },
    },
  }
}
