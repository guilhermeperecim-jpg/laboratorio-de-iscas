import { useEffect, useLayoutEffect, useReducer, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { EXEMPLOS } from '../exemplos.ts'
import type { Isca, Resultado } from '../simular.ts'
import { Cena } from './cena/cena.ts'
import { Corpo, Material, PecaEscolhida } from './Controles.tsx'
import { iniciar, reduzir, type Pintura, type Projeto } from './estado.ts'
import { criarMotor } from './motor.ts'
import { Prancha } from './Prancha.tsx'
import { TEXTOS, type Lingua, type Textos } from './textos.ts'
import { Veredito } from './Veredito.tsx'

const ABERTURA: Record<keyof typeof EXEMPLOS, Projeto> = {
  boia: { isca: EXEMPLOS.boia, pintura: 'tucunare' },
  suspensa: { isca: EXEMPLOS.suspensa, pintura: 'lambari' },
  afunda: { isca: EXEMPLOS.afunda, pintura: 'osso' },
}
const CHAVE_LINGUA = 'laboratorio-de-iscas:lingua'

function linguaInicial(): Lingua {
  try {
    const salva = localStorage.getItem(CHAVE_LINGUA)
    if (salva === 'pt' || salva === 'en') return salva
  } catch { /* sem armazenamento, segue a língua do navegador */ }
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

const massaDasPecas = (i: Isca) => i.pecas.reduce((s, p) => s + p.massa, 0)

export function App() {
  const [lingua, setLingua] = useState(linguaInicial)
  const t = TEXTOS[lingua]
  const [estado, agir] = useReducer(reduzir, ABERTURA.boia, iniciar)
  const [calculado, setCalculado] = useState<{ r: Resultado; isca: Isca } | null>(null)
  const [dentro, setDentro] = useState(false)
  const motor = useRef<ReturnType<typeof criarMotor>>(null)
  const { isca, pintura } = estado.atual

  useEffect(() => {
    motor.current = criarMotor((r, i) => setCalculado({ r, isca: i }))
    return () => motor.current?.fechar()
  }, [])
  useEffect(() => { motor.current?.pedir(isca) }, [isca])

  useEffect(() => {
    document.documentElement.lang = t.codigo
    document.title = t.titulo
  }, [t])

  useEffect(() => {
    const atalho = (e: globalThis.KeyboardEvent) => {
      const escrevendo = e.target instanceof HTMLElement && 'digitando' in e.target.dataset
      const tecla = e.key.toLowerCase()
      if (!(e.ctrlKey || e.metaKey) || escrevendo || (tecla !== 'z' && tecla !== 'y')) return
      e.preventDefault()
      agir({ tipo: tecla === 'y' || e.shiftKey ? 'refazer' : 'desfazer' })
    }
    // O número digitado precisa valer antes de o toque mudar a seleção ou começar um arraste.
    const largarCampo = (e: PointerEvent) => {
      const foco = document.activeElement
      if (foco instanceof HTMLElement || foco instanceof SVGElement) if (!foco.contains(e.target as Node)) foco.blur()
    }
    addEventListener('keydown', atalho)
    addEventListener('pointerdown', largarCampo, true)
    return () => { removeEventListener('keydown', atalho); removeEventListener('pointerdown', largarCampo, true) }
  }, [])

  function trocarLingua() {
    const nova = lingua === 'pt' ? 'en' : 'pt'
    setLingua(nova)
    try { localStorage.setItem(CHAVE_LINGUA, nova) } catch { /* só não lembra na próxima visita */ }
  }

  const r = calculado?.r ?? null
  const massaCorpo = calculado && calculado.r.estado !== 'erro' ? Math.max(0.1, calculado.r.massa - massaDasPecas(calculado.isca)) : 7

  return (
    <>
      <Palco t={t} projeto={estado.atual} resultado={r} dentro={dentro} falando={estado.gesto === 'nenhum'}>
        <header>
          <strong>{t.titulo}</strong>
          <div role="group" aria-label={t.exemplos} className="exemplos">
            {(Object.keys(ABERTURA) as (keyof typeof ABERTURA)[]).map((e) => (
              <button key={e} type="button" onClick={() => agir({ tipo: 'abrir', projeto: ABERTURA[e] })}>{t.exemplo[e]}</button>
            ))}
          </div>
          <div>
            <button type="button" aria-label={t.desfazer} title={t.desfazer} disabled={!estado.passado.length} onClick={() => agir({ tipo: 'desfazer' })}><Volta /></button>
            <button type="button" aria-label={t.refazer} title={t.refazer} disabled={!estado.futuro.length} onClick={() => agir({ tipo: 'refazer' })}><Volta espelhada /></button>
            <button type="button" onClick={trocarLingua}>{t.outraLingua}</button>
          </div>
        </header>
      </Palco>

      <div className="aparencia">
        <fieldset>
          <legend>{t.pintura}</legend>
          {(Object.keys(t.pinturas) as Pintura[]).map((p) => (
            <label key={p}>
              <input type="radio" name="pintura" checked={pintura === p} onChange={() => agir({ tipo: 'pintura', pintura: p })} />
              <i className={`amostra ${p}`} />{t.pinturas[p]}
            </label>
          ))}
        </fieldset>
        <button type="button" aria-pressed={dentro} onClick={() => setDentro(!dentro)}>{t.porDentro}</button>
      </div>

      <main>
        <div className="corte">
          <Prancha t={t} estado={estado} agir={agir} resultado={r} />
          <div className="acoes">
            {(['chumbo', 'garateia', 'argola'] as const).map((p) => (
              <button key={p} type="button" onClick={() => agir({ tipo: 'adicionar', peca: p })}>{t.adicionar[p]}</button>
            ))}
            <span className="legenda">
              <span><b className="massa">↓</b> {t.centroPeso}</span>
              <span><b className="volume">↑</b> {t.centroVolume}</span>
            </span>
          </div>
        </div>
        <Corpo t={t} estado={estado} agir={agir} />
        <div className="coluna">
          <PecaEscolhida t={t} estado={estado} agir={agir} />
          <Material t={t} estado={estado} agir={agir} massaCorpo={massaCorpo} />
        </div>
        <details><summary>{t.ignora}</summary><p>{t.ignorado}</p></details>
      </main>
    </>
  )
}

interface PalcoProps { t: Textos; projeto: Projeto; resultado: Resultado | null; dentro: boolean; falando: boolean; children: ReactNode }

/** Junta a cena 3D, que tem laço próprio, com os textos por cima dela. */
function Palco({ t, projeto, resultado, dentro, falando, children }: PalcoProps) {
  const caixa = useRef<HTMLDivElement>(null)
  const cena = useRef<Cena | null>(null)
  const [sem3D, setSem3D] = useState(false)

  useLayoutEffect(() => {
    try { cena.current = new Cena(caixa.current!) } catch { setSem3D(true) }
    return () => { cena.current?.fechar(); cena.current = null }
  }, [])
  useLayoutEffect(() => cena.current?.mostrar(projeto), [projeto])
  useLayoutEffect(() => { if (resultado) cena.current?.assentar(resultado) }, [resultado])
  useLayoutEffect(() => cena.current?.porDentro(dentro), [dentro])

  // Com erro, os textos ficam onde estavam: a isca também não sai do lugar.
  const lugar = useRef('boia')
  if (resultado && resultado.estado !== 'erro') lugar.current = resultado.estado

  function girar(e: KeyboardEvent) {
    const lado = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!lado) return
    e.preventDefault()
    cena.current?.girar(lado * 0.25)
  }

  return (
    <section id="palco" data-estado={lugar.current}>
      <div id="cena" ref={caixa} tabIndex={sem3D ? undefined : 0} role="img" aria-label={t.cena} onKeyDown={girar} />
      {children}
      <Veredito t={t} resultado={resultado} falando={falando} />
      {sem3D && <p className="sem-3d" role="status">{t.sem3D}</p>}
    </section>
  )
}

const Volta = ({ espelhada = false }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2"
    strokeLinecap="round" strokeLinejoin="round" style={espelhada ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M9 3 4 8l5 5M4 8h10a6 6 0 0 1 0 12h-3" />
  </svg>
)
