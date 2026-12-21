import { areaDaBarbela, lugarDaBarbela } from '../forma/barbela.ts'
import type { Isca, Resultado } from '../simular.ts'
import { ATRITO, DE_LADO, DEVOLVE, fatiar, GARATEIA, RO, type Fatia } from './fatias.ts'

type Certo = Extract<Resultado, { postura: unknown }>
const G = 9.81
/** Linha solta, em metros, e a grossura dela, em mm. */
export const LINHA = 20, FIO = 0.3
/** Força de uma placa: cresce até uns 35 graus e daí em diante fica igual. */
const PLACA = 1.17, CHEIA = Math.sin((35 * Math.PI) / 180)
const forcaDaPlaca = (seno: number) => PLACA * Math.max(-1, Math.min(1, seno / CHEIA))

/** Inclinação em graus, positiva com o nariz para cima; forças em newtons, com a isca já equilibrada. */
export interface Equilibrio { inclinacao: number; arrasto: number; baixo: number }

/** Isca puxada em linha reta: o ângulo em que peso, água e barbela se equilibram em torno do nariz, e o que sobra para a linha. */
export function equilibrar(isca: Isca, U: number, r: Certo): Equilibrio {
  const { fatias, ds, ro } = fatiar(isca)
  const f = isca.forma, lugar = lugarDaBarbela(f), pressao = 0.5 * ro * U * U
  const massa = r.massa / 1000, deslocada = massa + r.faltaParaSuspensa / 1000
  const [xm, , zm] = r.centroMassa, [xv, , zv] = r.centroVolume
  const agua = (s: Fatia) => (ro * Math.PI * s.largo ** 2) / 4
  const placa = lugar && areaDaBarbela(f), beta = ((f.barbela?.angulo ?? 0) * Math.PI) / 180

  /** Em torno do nariz, positivo: a cauda desce. `sobe` e `atras` seguem o corpo inclinado. */
  function somar(a: number) {
    const c = Math.cos(a), z = Math.sin(a), w = U * z
    let torque = (G * (massa * (xm * c + zm * z) - deslocada * (xv * c + zv * z))) / 1000, sobe = 0, atras = 0, gancho = 0
    fatias.forEach((s, k) => {
      const muda = agua(s) - (k ? agua(fatias[k - 1]) : 0)
      const lado = 0.5 * ro * DE_LADO * s.largo * ds * Math.abs(w) * w + (muda > 0 ? 1 : DEVOLVE) * muda * U * c * w
      torque -= s.x * (lado + 0.5 * ro * GARATEIA * s.gancho * U * w)
      sobe += lado
      atras += pressao * ATRITO * s.volta * ds
      gancho += pressao * GARATEIA * s.gancho
    })
    if (lugar && placa) {
      const N = pressao * (placa.area / 1e6) * forcaDaPlaca(Math.sin(beta - a))
      const [x, , y] = lugar.raiz.map((v, e) => (v + placa.braco * lugar.direcao[e]) / 1000)
      torque += N * (x * Math.cos(beta) + y * Math.sin(beta))
      sobe -= N * Math.cos(beta)
      atras += N * Math.sin(beta)
    }
    return { torque, arrasto: atras * c + sobe * z + gancho, baixo: atras * z - sobe * c + G * (massa - deslocada) }
  }

  let graus = 0
  // Sem barbela, a que boia corre reta na superfície.
  const lado = r.estado === 'boia' && !lugar ? 0 : Math.sign(somar(0).torque)
  if (lado) while (graus < 80 && Math.sign(somar((lado * graus * Math.PI) / 180).torque) === lado) graus += 0.25
  const { arrasto, baixo } = somar((lado * graus * Math.PI) / 180)
  return { inclinacao: lado * graus, arrasto, baixo }
}

/** Metros abaixo da ponta da vara, com a vara na superfície. A água empurra a linha para trás e a deita aos poucos. */
export function descer({ arrasto, baixo }: Equilibrio, U: number, linha = LINHA, fio = FIO): number {
  if (!(baixo > 0)) return 0
  const pressao = 0.5 * RO.doce * U * U * (fio / 1000), passo = 0.02
  let angulo = Math.atan2(baixo, arrasto), puxao = Math.hypot(baixo, arrasto), fundura = 0
  for (let s = 0; s < linha; s += passo) {
    fundura += Math.sin(angulo) * passo
    angulo -= (pressao * DE_LADO * Math.sin(angulo) ** 2 * passo) / puxao
    puxao += pressao * Math.PI * 0.02 * passo
  }
  return fundura
}

/** Quanto a força da água na barbela acelera o balanço. Ajustado ao ensaio em tanque de uma isca de 11 cm. */
const BATIDA = 0.078
/** Idas e voltas por segundo: o peso que traz a isca de volta, mais a água, que age conforme a velocidade. `barbela` em mm. */
export const ritmo = (peso: number, U: number, barbela: number) => Math.hypot(peso, (BATIDA * U) / (barbela / 1000))

/** Quantas vezes por segundo a isca parada giraria no próprio eixo, solta de lado. */
export function pesoDeVolta(isca: Isca, r: Certo): number {
  const { fatias, ds, ro } = fatiar(isca), f = isca.forma
  const massa = r.massa / 1000, deslocada = massa + r.faltaParaSuspensa / 1000
  const mola = (G * (deslocada * r.centroVolume[2] - massa * r.centroMassa[2])) / 1000
  if (mola <= 0) return 0
  let inercia = fatias.reduce((s, x) => s + (x.massa * (x.alto ** 2 + x.largo ** 2)) / 16 + (ro * Math.PI * ((x.alto ** 2 - x.largo ** 2) / 4) ** 2 * ds) / 8, 0)
  if (f.barbela) {
    const { raiz, direcao } = lugarDaBarbela(f)!, { braco, area } = areaDaBarbela(f), fundo = (raiz[2] + braco * direcao[2]) / 1000
    // A água que a placa leva ao passar de lado é pouca: conta só a que gira com ela.
    inercia += (ro * Math.PI * (f.barbela.largura / 2000) ** 4 * (f.barbela.comprimento / 1000)) / 8 + 0.002 * (area / 1e6) * fundo ** 2 * ro
  }
  return Math.sqrt(mola / inercia) / (2 * Math.PI)
}
