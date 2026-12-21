import { useEffect, useRef } from 'react'
import { ler, escrever, type Leitura, type Projeto } from '../projeto/formato.ts'
import { doLink } from '../projeto/link.ts'
import { iniciar, reduzir, type Estado } from './estado.ts'
import type { Aviso } from './textos.ts'

const CHAVE = 'laboratorio-de-iscas:isca'
/** A isca que um link tirou do lugar: volta com um desfazer, mesmo depois de fechar a página. */
const CHAVE_ANTERIOR = 'laboratorio-de-iscas:isca-anterior'
const limparEndereco = () => history.replaceState(null, '', location.pathname + location.search)

/** Abre a isca do link, se houver; a que estava guardada fica a um desfazer de distância. */
export function comecar(exemplo: Projeto): { estado: Estado; aviso: Aviso | null } {
  let guardada: Leitura | null = null
  let anterior: Leitura | null = null
  try {
    const texto = localStorage.getItem(CHAVE)
    if (texto) guardada = ler(texto)
    const antes = localStorage.getItem(CHAVE_ANTERIOR)
    if (antes) anterior = ler(antes)
  } catch { /* sem armazenamento: o aviso aparece ao tentar guardar */ }
  let estado = iniciar(anterior?.ok ? anterior.projeto : guardada?.ok ? guardada.projeto : exemplo)
  if (anterior?.ok && guardada?.ok) estado = reduzir(estado, { tipo: 'abrir', projeto: guardada.projeto })

  const link = doLink(location.hash)
  if (link?.ok) {
    const comLink = reduzir(estado, { tipo: 'abrir', projeto: link.projeto })
    return { estado: comLink, aviso: guardada?.ok && comLink.atual !== estado.atual ? 'veio-do-link' : null }
  }
  if (link?.motivo === 'estragado') limparEndereco()
  const falhou = link ?? guardada
  if (!falhou || falhou.ok) return { estado, aviso: null }
  return { estado, aviso: falhou.motivo === 'versao-nova' ? 'versao-nova' : link ? 'link-estragado' : 'guardada-estragada' }
}

/** Guarda sozinho depois da primeira mudança. Só olhar um link não troca a isca guardada. */
export function useGuardar(projeto: Projeto, aoFalhar: () => void) {
  const intocado = useRef<Projeto | null>(projeto)
  const pendente = useRef<Projeto | null>(null)
  const avisou = useRef(false)

  function gravar() {
    if (!pendente.current) return
    try {
      localStorage.setItem(CHAVE, escrever(pendente.current))
      pendente.current = null
    } catch {
      if (!avisou.current) aoFalhar()
      avisou.current = true
    }
  }

  useEffect(() => {
    if (projeto === intocado.current) return
    if (intocado.current) {
      try {
        // Antes da primeira troca, separa a que está guardada se esta página não começou dela.
        const minha = localStorage.getItem(CHAVE)
        if (minha && (location.hash || !ler(minha).ok)) localStorage.setItem(CHAVE_ANTERIOR, minha)
      } catch { /* o aviso vem de gravar() */ }
      limparEndereco()
    }
    intocado.current = null
    pendente.current = projeto
    const espera = setTimeout(gravar, 400)
    return () => clearTimeout(espera)
  }, [projeto])

  useEffect(() => {
    // Colar um link com a página aberta só muda o que vem depois do #; recarregar passa pelo mesmo caminho de sempre.
    const colouLink = () => { if (doLink(location.hash)) location.reload() }
    const saindo = () => { if (document.visibilityState === 'hidden') gravar() }
    addEventListener('hashchange', colouLink)
    addEventListener('pagehide', gravar)
    document.addEventListener('visibilitychange', saindo)
    return () => {
      removeEventListener('hashchange', colouLink)
      removeEventListener('pagehide', gravar)
      document.removeEventListener('visibilitychange', saindo)
    }
  }, [])
}

export function baixar(nome: string, conteudo: string | ArrayBuffer, tipo: string) {
  const endereco = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  Object.assign(document.createElement('a'), { href: endereco, download: nome }).click()
  // O navegador ainda pode estar lendo o arquivo logo depois do clique.
  setTimeout(() => URL.revokeObjectURL(endereco), 60_000)
}
