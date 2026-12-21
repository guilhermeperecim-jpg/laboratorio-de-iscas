import { useLayoutEffect, useMemo, useRef, useState, type Dispatch, type KeyboardEvent, type PointerEvent } from 'react'
import { ESPESSURA, lugarDaBarbela } from '../forma/barbela.ts'
import { alturaDoLado, raioRelativo, VAO, type FormaCorpo } from '../forma/malha.ts'
import { BARBELA, type Resultado } from '../simular.ts'
import { ALCANCE } from '../projeto/formato.ts'
import type { Acao, Estado } from './estado.ts'
import { nomeDaPeca, numero, type Textos } from './textos.ts'

interface Props { t: Textos; estado: Estado; agir: Dispatch<Acao>; resultado: Resultado | null; bloqueada?: number }
interface Vista { x: number; y: number; w: number; h: number }

const ALCAS = ['nariz', 'cauda', 'dorso', 'ventre'] as const
type Alca = (typeof ALCAS)[number]
type Pego = { alca: Alca } | { peca: number } | { corte: number } | { barbela: true }
/** `vista` e `forma` do começo do arraste: o desenho não anda enquanto a pessoa puxa, e ir e voltar não acumula erro. */
interface Arraste { pego: Pego; vista: Vista; forma: FormaCorpo; dx: number; dy: number }

const ALTURA_PX = 270
/** Distância em pixels da ponta do corpo até a alça do nariz ou da cauda. */
const FOLGA = 26
/** Raio em pixels da área de toque. */
const DEDO = 22
const prender = (v: number, [min, max]: readonly [number, number]) => Math.max(min, Math.min(max, v))
const meio = (v: number) => Math.round(v * 2) / 2
const deitada = (a: Alca) => a === 'nariz' || a === 'cauda'
/** A alça da barriga fica atrás do ponto mais alto, longe da garateia. */
const lugarDoVentre = (f: FormaCorpo) => f.pico + (1 - f.pico) * 0.4

/** No desenho, y cresce para baixo. `mais` mm além da ponta. */
function pontaDaBarbela(f: FormaCorpo, mais: number): [number, number] | null {
  const lugar = lugarDaBarbela(f)
  if (!lugar) return null
  const s = f.barbela!.comprimento + mais
  return [lugar.raiz[0] + s * lugar.direcao[0], -lugar.raiz[2] - s * lugar.direcao[2]]
}

function enquadrar(f: FormaCorpo): Vista {
  const [xp, yp] = pontaDaBarbela(f, 0) ?? [0, 0]
  // A barbela pode passar do nariz e da barriga.
  const inicio = Math.min(0, xp), dorso = alturaDoLado(f, 1), alto = dorso + Math.max(alturaDoLado(f, -1), yp)
  const w = (f.comprimento - inicio) * 1.2 + 24
  const h = Math.max(alto + 30, w * 0.36)
  return { x: (inicio + f.comprimento - w) / 2, y: -dorso - (h - alto - 12) / 2, w, h }
}

function contorno(f: FormaCorpo): string {
  const us = Array.from({ length: 73 }, (_, i) => (1 - Math.cos((Math.PI * i) / 72)) / 2)
  const ponto = (u: number, s: 1 | -1) => `${(u * f.comprimento).toFixed(3)} ${(-s * alturaDoLado(f, s) * raioRelativo(f, u)).toFixed(3)}`
  return `M${[...us.map((u) => ponto(u, 1)), ...us.reverse().map((u) => ponto(u, -1))].join('L')}Z`
}

export function Prancha({ t, estado, agir, resultado, bloqueada }: Props) {
  const { isca } = estado.atual
  const f = isca.forma
  const svg = useRef<SVGSVGElement>(null)
  const [tamanho, setTamanho] = useState({ w: 600, h: ALTURA_PX })
  const [arraste, setArraste] = useState<Arraste | null>(null)

  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => { if (e.contentRect.width) setTamanho({ w: e.contentRect.width, h: e.contentRect.height }) })
    o.observe(svg.current!)
    return () => o.disconnect()
  }, [])

  const vista = arraste?.vista ?? enquadrar(f)
  /** Quantos mm cabem num pixel: traços e alças ficam do mesmo tamanho em qualquer isca. */
  const px = Math.max(vista.w / tamanho.w, vista.h / tamanho.h)
  const pego = arraste && (!('peca' in arraste.pego) || isca.pecas[arraste.pego.peca]) ? arraste.pego : null
  // Puxando o nariz, é a cauda que fica parada.
  const desvio = pego && 'alca' in pego && pego.alca === 'nariz' ? arraste!.forma.comprimento - f.comprimento : 0
  const caminho = useMemo(() => contorno(f), [f])
  const ventreU = lugarDoVentre(f)
  const alcas: Record<Alca, [number, number]> = {
    nariz: [-FOLGA * px, 0],
    cauda: [f.comprimento + FOLGA * px, 0],
    dorso: [f.pico * f.comprimento, -alturaDoLado(f, 1) - 14 * px],
    ventre: [ventreU * f.comprimento, alturaDoLado(f, -1) * raioRelativo(f, ventreU) + 14 * px],
  }

  const cortes = (f.cortes ?? []).map((c) => ({ x: c * f.comprimento, dorso: -alturaDoLado(f, 1) * raioRelativo(f, c), ventre: alturaDoLado(f, -1) * raioRelativo(f, c) }))
  /** A alça da articulação fica embaixo, uma linha depois da alça da barriga: as duas podem cair no mesmo lugar. */
  const alcaDoCorte = (i: number): [number, number] => [cortes[i].x, cortes[i].ventre + 36 * px]

  const raiz = lugarDaBarbela(f)?.raiz
  const pontaFina = pontaDaBarbela(f, 0), alcaDaBarbela = pontaDaBarbela(f, 18 * px)

  const ponto = (e: PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())

  /** As áreas de toque se sobrepõem, então vale o que estiver mais perto do dedo, e não o que está por cima. */
  function pegar(e: PointerEvent) {
    if (e.button !== 0 || arraste) return
    const p = ponto(e)
    const opcoes: { pego: Pego; x: number; y: number }[] = [
      ...isca.pecas.map(({ posicao: [x, , z] }, peca) => ({ pego: { peca }, x, y: -z })),
      ...ALCAS.map((alca) => ({ pego: { alca }, x: alcas[alca][0], y: alcas[alca][1] })),
      ...cortes.map((_, corte) => ({ pego: { corte }, x: alcaDoCorte(corte)[0], y: alcaDoCorte(corte)[1] })),
      ...(alcaDaBarbela ? [{ pego: { barbela: true } as const, x: alcaDaBarbela[0], y: alcaDaBarbela[1] }] : []),
    ]
    const longe = (o: { x: number; y: number }) => Math.hypot(o.x - p.x, o.y - p.y)
    const { pego, x, y } = opcoes.reduce((a, b) => (longe(b) < longe(a) ? b : a))
    svg.current!.setPointerCapture(e.pointerId)
    setArraste({ pego, vista, forma: f, dx: x - p.x, dy: y - p.y })
    agir({ tipo: 'comecar-gesto' })
    if ('peca' in pego) agir({ tipo: 'selecionar', indice: pego.peca })
  }

  function mover(e: PointerEvent) {
    if (!arraste || !pego || !svg.current!.hasPointerCapture(e.pointerId)) return
    const p = ponto(e)
    const [x, y] = [p.x + arraste.dx, p.y + arraste.dy]
    if ('peca' in pego) agir({ tipo: 'mover-peca', indice: pego.peca, x, z: -y })
    else if ('corte' in pego) agir({ tipo: 'mover-corte', indice: pego.corte, lugar: x / f.comprimento })
    else if ('barbela' in pego) puxarBarbela(x, y)
    else if (pego.alca === 'cauda') puxar('cauda', x - FOLGA * px)
    else if (pego.alca === 'nariz') puxar('nariz', arraste.forma.comprimento - (x + FOLGA * px))
    else if (pego.alca === 'dorso') puxar('dorso', -y - 14 * px, x / f.comprimento)
    else puxar('ventre', (y - 14 * px) / raioRelativo(f, ventreU))
  }

  function puxarBarbela(x: number, y: number) {
    if (!raiz) return
    const [frente, baixo] = [raiz[0] - x, y + raiz[2]]
    // Acima da barriga ou atrás da raiz, fica no ângulo mais próximo.
    const angulo = Math.round((Math.atan2(Math.max(0, baixo), frente) * 180) / Math.PI)
    agir({ tipo: 'mudar-barbela', mudanca: { comprimento: meio(Math.hypot(frente, baixo) - 18 * px), angulo } })
  }

  function teclaNaBarbela(e: KeyboardEvent) {
    const passo = e.shiftKey ? 5 : 1, b = f.barbela
    const mudanca = b && { ArrowLeft: { comprimento: b.comprimento + passo }, ArrowRight: { comprimento: b.comprimento - passo }, ArrowDown: { angulo: b.angulo + passo }, ArrowUp: { angulo: b.angulo - passo } }[e.key]
    if (arraste || !mudanca) return
    e.preventDefault()
    comecarTecla(e)
    agir({ tipo: 'mudar-barbela', mudanca })
  }

  /** `valor` em mm: o comprimento, ou a altura do lado puxado. */
  function puxar(alca: Alca, valor: number, pico = f.pico) {
    if (deitada(alca)) return agir({ tipo: 'forma', mudanca: { comprimento: prender(meio(valor), ALCANCE.comprimento) } })
    const parado = alturaDoLado(arraste?.forma ?? f, alca === 'dorso' ? -1 : 1)
    const [baixo, alto] = ALCANCE.altura, [pouco, muito] = ALCANCE.ventre
    // `ventre` vai de 0,2 a 0,8 nas duas pontas, então o limite serve para qualquer lado.
    const lado = prender(valor, [Math.max(baixo - parado, (parado * pouco) / muito), Math.min(alto - parado, (parado * muito) / pouco)])
    const altura = lado + parado
    agir({ tipo: 'forma', mudanca: { altura, ventre: (alca === 'ventre' ? lado : parado) / altura, pico: prender(pico, ALCANCE.pico) } })
  }

  function terminar() {
    if (!arraste) return
    setArraste(null)
    agir({ tipo: 'terminar-gesto' })
  }

  /** Segurar a seta é um gesto só. */
  function comecarTecla(e: KeyboardEvent) { if (!e.repeat) agir({ tipo: 'comecar-gesto' }) }
  function soltarTecla() { if (!arraste) agir({ tipo: 'terminar-gesto' }) }

  function teclaNaPeca(e: KeyboardEvent, i: number) {
    if (arraste) return
    const passo = e.shiftKey ? 5 : 1
    const setas: Record<string, [number, number]> = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, passo], ArrowDown: [0, -passo] }
    const p = isca.pecas[i]
    const [x, , z] = p.posicao
    if (e.key in setas) {
      // A argola só tem dois lugares: o dorso e a barriga.
      const subir = setas[e.key][1]
      const altura = subir && p.tipo === 'pendurado' ? subir : z + subir
      comecarTecla(e)
      agir({ tipo: 'selecionar', indice: i })
      agir({ tipo: 'mover-peca', indice: i, x: x + setas[e.key][0], z: altura })
    } else if (e.key === 'Delete' || e.key === 'Backspace') agir({ tipo: 'remover', indice: i })
    else if (e.key === 'Enter' || e.key === ' ') agir({ tipo: 'selecionar', indice: i })
    else return
    e.preventDefault()
  }

  function teclaNaAlca(e: KeyboardEvent, alca: Alca) {
    if (arraste) return
    const passo = e.shiftKey ? 5 : 1
    const cresce = { nariz: 'ArrowLeft', cauda: 'ArrowRight', dorso: 'ArrowUp', ventre: 'ArrowDown' }[alca]
    const diminui = { nariz: 'ArrowRight', cauda: 'ArrowLeft', dorso: 'ArrowDown', ventre: 'ArrowUp' }[alca]
    const lado = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const sinal = e.key === cresce ? 1 : e.key === diminui ? -1 : 0
    if (sinal || (alca === 'dorso' && lado)) comecarTecla(e)
    if (sinal) puxar(alca, (deitada(alca) ? f.comprimento : alturaDoLado(f, alca === 'dorso' ? 1 : -1)) + sinal * passo)
    else if (alca === 'dorso' && lado) puxar('dorso', alturaDoLado(f, 1), f.pico + 0.01 * lado * passo)
    else return
    e.preventDefault()
  }

  function teclaNoCorte(e: KeyboardEvent, i: number) {
    const lado = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (arraste || !lado) return
    e.preventDefault()
    comecarTecla(e)
    agir({ tipo: 'mover-corte', indice: i, lugar: (cortes[i].x + lado * (e.shiftKey ? 5 : 1)) / f.comprimento })
  }

  const medidaDaBarbela = f.barbela && `${numero(t, f.barbela.comprimento)} mm, ${numero(t, f.barbela.angulo, 0)}°`
  const errada = resultado?.estado === 'erro' ? resultado.peca : bloqueada
  const centros = resultado && resultado.estado !== 'erro' ? resultado : null
  const nomes: Record<Alca, string> = { nariz: t.puxarNariz, cauda: t.puxarCauda, dorso: t.puxarDorso, ventre: t.puxarVentre }
  const base = vista.y + vista.h - 5 * px

  return (
    <svg
      id="corte" ref={svg} role="group" aria-label={t.corte} viewBox={`${vista.x} ${vista.y} ${vista.w} ${vista.h}`}
      onPointerMove={mover} onLostPointerCapture={terminar}
    >
      <g transform={`translate(${desvio})`}>
        {raiz && pontaFina && <path className="barbela" d={`M${raiz[0]} ${-raiz[2]}L${pontaFina}`} strokeWidth={Math.max(ESPESSURA, 3 * px)} />}
        <path className="corpo" d={caminho} strokeWidth={2 * px} />
        <line className="eixo" x2={f.comprimento} strokeWidth={px} strokeDasharray={`${6 * px} ${5 * px}`} />

        {cortes.map((c, i) => (
          <g key={i} className="articulacao" aria-hidden="true">
            <path className="vao" d={`M${c.x} ${c.dorso - px}V${c.ventre + px}`} strokeWidth={2 * VAO.meio + 4 * px} />
            <path className="fenda" d={`M${c.x} ${c.dorso - 2 * px}V${c.ventre + 2 * px}`} strokeWidth={2 * VAO.meio} />
            <path className="pino" d={`M${c.x - VAO.pino} ${c.dorso + px}V${c.ventre - px}`} strokeWidth={1.2} />
          </g>
        ))}

        <g className="regua" strokeWidth={px}>
          <line x2={f.comprimento} y1={base} y2={base} />
          {Array.from({ length: Math.floor(f.comprimento / 10) + 1 }, (_, i) => (
            <line key={i} x1={i * 10} x2={i * 10} y1={base} y2={base - (i % 5 ? 5 : 11) * px} />
          ))}
          <text x={f.comprimento} y={base - 15 * px} fontSize={14 * px} textAnchor="end">{numero(t, f.comprimento)} mm</text>
        </g>

        {isca.pecas.map((p, i) => (
          <g
            key={i} role="button" tabIndex={0} aria-pressed={i === estado.selecionada}
            aria-label={t.descricao(nomeDaPeca(t, p), numero(t, p.massa, 2), numero(t, p.posicao[0], 0)) + (i === errada ? t.foraDoLugar : '')}
            className={`peca ${i === estado.selecionada ? 'escolhida' : ''} ${i === errada ? 'errada' : ''}`}
            transform={`translate(${p.posicao[0]} ${-p.posicao[2]})`}
            onPointerDown={pegar} onKeyDown={(e) => teclaNaPeca(e, i)} onKeyUp={soltarTecla} onBlur={soltarTecla}
          >
            <circle className="toque" r={Math.max(p.tipo === 'interno' ? p.diametro / 2 : 0, DEDO * px)} />
            {p.tipo === 'interno' && <circle className="bola" r={p.diametro / 2} strokeWidth={2 * px} />}
            {i === errada && p.tipo !== 'interno' && <circle className="bola" r={9 * px} strokeWidth={2 * px} />}
            {i === errada && <text className="alerta" y={6 * px} fontSize={17 * px} strokeWidth={3 * px} textAnchor="middle">!</text>}
            {p.tipo === 'pendurado' && (
              <g transform={`scale(${Math.cbrt(p.massa / (p.modelo === 'argola' ? 0.15 : 1.2))})`} strokeWidth={2.4 * px}>
                {p.modelo === 'garateia' && <path className="fio" d="M0 1.2V9.5M0 8.6q-.6 4-3.6 3.2T-4.6 7.6M0 8.6q.6 4 3.6 3.2T4.6 7.6" />}
                <circle className="aro" r={p.modelo === 'argola' ? 2 : 1.4} />
              </g>
            )}
          </g>
        ))}

        {centros && (
          <g className="centros" strokeWidth={3 * px} aria-hidden="true">
            <path className="massa" d={flecha(centros.centroMassa[0], -centros.centroMassa[2], 1, px)} />
            <path className="volume" d={flecha(centros.centroVolume[0], -centros.centroVolume[2], -1, px)} />
          </g>
        )}

        {ALCAS.map((a) => (
          <g
            key={a} className={`alca ${deitada(a) ? 'deitada' : 'em-pe'}`} transform={`translate(${alcas[a]})`}
            role="slider" tabIndex={0} aria-label={nomes[a]} aria-orientation={deitada(a) ? 'horizontal' : 'vertical'}
            aria-valuenow={meio(deitada(a) ? f.comprimento : f.altura)}
            aria-valuemin={ALCANCE[deitada(a) ? 'comprimento' : 'altura'][0]} aria-valuemax={ALCANCE[deitada(a) ? 'comprimento' : 'altura'][1]}
            onPointerDown={pegar} onKeyDown={(e) => teclaNaAlca(e, a)} onKeyUp={soltarTecla} onBlur={soltarTecla}
          >
            <circle className="toque" r={DEDO * px} />
            <path strokeWidth={2.2} vectorEffect="non-scaling-stroke" transform={`scale(${px}) rotate(${deitada(a) ? 0 : 90})`} d="M-4-5-9 0l5 5M4-5 9 0 4 5" />
          </g>
        ))}

        {cortes.map((c, i) => (
          <g
            key={i} className="alca deitada" transform={`translate(${alcaDoCorte(i)})`} role="slider" tabIndex={0} aria-label={t.moverCorte(i + 1)}
            aria-valuenow={Math.round(c.x)} aria-valuemin={0} aria-valuemax={Math.round(f.comprimento)}
            onPointerDown={pegar} onKeyDown={(e) => teclaNoCorte(e, i)} onKeyUp={soltarTecla} onBlur={soltarTecla}
          >
            <circle className="toque" r={DEDO * px} />
            <path strokeWidth={2.2} vectorEffect="non-scaling-stroke" transform={`scale(${px})`} d="M-4-5-9 0l5 5M4-5 9 0 4 5M0-6V6" />
          </g>
        ))}

        {alcaDaBarbela && f.barbela && (
          <g
            className="alca em-volta" transform={`translate(${alcaDaBarbela})`} role="slider" tabIndex={0} aria-label={t.puxarBarbela}
            aria-valuenow={Math.round(f.barbela.angulo)} aria-valuemin={BARBELA.angulo[0]} aria-valuemax={BARBELA.angulo[1]} aria-valuetext={medidaDaBarbela}
            onPointerDown={pegar} onKeyDown={teclaNaBarbela} onKeyUp={soltarTecla} onBlur={soltarTecla}
          >
            <circle className="toque" r={DEDO * px} />
            <path strokeWidth={2.2} vectorEffect="non-scaling-stroke" transform={`scale(${px})`} d="M-6-4-10 0l4 4M6-4 10 0 6 4M-4-6 0-10l4 4M-4 6 0 10l4-4" />
          </g>
        )}

        {pego && (
          <text
            className="medida-viva" fontSize={15 * px} strokeWidth={4 * px} textAnchor="middle"
            x={'peca' in pego ? isca.pecas[pego.peca].posicao[0] : 'corte' in pego ? cortes[pego.corte].x : 'barbela' in pego ? raiz?.[0] : alcas[pego.alca][0]}
            y={('alca' in pego ? alcas[pego.alca][1] : -alturaDoLado(f, 1)) - 14 * px}
          >
            {'barbela' in pego ? medidaDaBarbela : `${numero(t, 'peca' in pego ? isca.pecas[pego.peca].posicao[0] : 'corte' in pego ? cortes[pego.corte].x : deitada(pego.alca) ? f.comprimento : f.altura)} mm`}
          </text>
        )}
      </g>
    </svg>
  )
}

const flecha = (x: number, y: number, sentido: 1 | -1, px: number) =>
  `M${x} ${y}v${24 * px * sentido}m${-6 * px} ${-7 * px * sentido}l${6 * px} ${7 * px * sentido} ${6 * px} ${-7 * px * sentido}`
