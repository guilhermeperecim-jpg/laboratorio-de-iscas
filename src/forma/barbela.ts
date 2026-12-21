import type { PesoLivre } from '../fisica/massa.ts'
import { alturaDoLado, raioRelativo, type FormaCorpo, type V3 } from './malha.ts'

/** Placa impressa cheia, em mm e g/mm³. */
export const ESPESSURA = 1.6
const PLASTICO = 0.00124
/** Onde sai da barriga, do nariz (0) à cauda (1). */
const RAIZ = 0.14
/** Largura onde ela encosta na barriga, em relação à maior. */
const PE = 0.65
const PARTES = 24

/** O meio da placa: de onde sai, na barriga, e para onde aponta. */
export function lugarDaBarbela(f: FormaCorpo): { raiz: V3; direcao: V3 } | null {
  if (!f.barbela) return null
  const a = (f.barbela.angulo * Math.PI) / 180
  return { raiz: [RAIZ * f.comprimento, 0, -alturaDoLado(f, -1) * raioRelativo(f, RAIZ)], direcao: [-Math.cos(a), 0, -Math.sin(a)] }
}

/** Largura da lingueta que entra no corpo, mais estreita: o degrau encosta na barriga e marca o fundo. */
export const larguraDaLingueta = (f: FormaCorpo) => Math.min(0.5 * f.barbela!.largura, 0.38 * f.largura * raioRelativo(f, RAIZ))

/** Metade do contorno de fora, da barriga à ponta: distância da raiz e meia largura. Abre até o meio e termina redondo. */
export function contornoDaBarbela(f: FormaCorpo): [number, number][] {
  const { comprimento, largura } = f.barbela!
  return Array.from({ length: PARTES + 1 }, (_, i) => {
    const s = i / PARTES
    return [s * comprimento, (largura / 2) * (s < 0.5 ? PE + (1 - PE) * Math.sin(Math.PI * s) : Math.sqrt(1 - (2 * s - 1) ** 2))]
  })
}

/** Área, em mm², e distância da raiz ao meio dela. */
export function areaDaBarbela(f: FormaCorpo): { area: number; braco: number } {
  const c = contornoDaBarbela(f)
  let area = 0, momento = 0
  for (let i = 1; i < c.length; i++) {
    const a = (c[i][0] - c[i - 1][0]) * (c[i][1] + c[i - 1][1])
    area += a
    momento += (a * (c[i][0] + c[i - 1][0])) / 2
  }
  return { area, braco: momento / area }
}

/** Só a parte de fora do corpo: a de dentro ocupa o lugar do plástico que saiu. */
export function pesarBarbela(f: FormaCorpo): PesoLivre | null {
  const lugar = lugarDaBarbela(f)
  if (!lugar) return null
  const { area, braco } = areaDaBarbela(f), volume = area * ESPESSURA
  return { tipo: 'livre', massa: volume * PLASTICO, volume, posicao: lugar.raiz.map((v, e) => v + braco * lugar.direcao[e]) as V3 }
}
