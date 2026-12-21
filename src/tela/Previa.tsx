import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { FormaCorpo } from '../forma/malha.ts'
import { VISTAS, type Vista } from './cena/pecas.ts'
import { Previa as Cena } from './cena/previa.ts'
import type { Textos } from './textos.ts'

/** As peças que estão no STL, para conferir antes de baixar. */
export function Previa({ t, stl, forma }: { t: Textos; stl: ArrayBuffer; forma: FormaCorpo }) {
  const caixa = useRef<HTMLDivElement>(null)
  const cena = useRef<Cena | null>(null)
  const [vista, setVista] = useState<Vista>('montada')
  const [sem3D, setSem3D] = useState(false)

  useEffect(() => {
    try { cena.current = new Cena(caixa.current!, stl, forma) } catch { setSem3D(true) }
    return () => { cena.current?.fechar(); cena.current = null }
  }, [])

  function girar(e: KeyboardEvent) {
    const passo = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }[e.key]
    if (!passo) return
    e.preventDefault()
    cena.current?.girar(passo[0], passo[1])
  }

  if (sem3D) return <p>{t.semPrevia}</p>
  return (
    <>
      <div className="mesa" ref={caixa} role="img" tabIndex={0} aria-label={t.previa} onKeyDown={girar}><span aria-hidden="true">{t.arraste}</span></div>
      <fieldset className="opcoes" aria-label={t.comoVer}>
        {VISTAS.map((v) => (
          <label key={v}><input type="radio" name="vista" checked={vista === v} onChange={() => { setVista(v); cena.current?.ver(v) }} />{t.vistas[v]}</label>
        ))}
      </fieldset>
    </>
  )
}
