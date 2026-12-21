import { Component, type ReactNode } from 'react'

interface State { erro: boolean }

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { erro: false }

  static getDerivedStateFromError(): State {
    return { erro: true }
  }

  render() {
    if (!this.state.erro) return this.props.children
    const en = !navigator.language.toLowerCase().startsWith('pt')
    return (
      <main style={{ maxWidth: 480, margin: '18vh auto', padding: '0 24px', textAlign: 'center', display: 'grid', gap: 14 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700 }}>{en ? 'Something went wrong' : 'Algo deu errado'}</h1>
        <p>{en ? 'Reload the page to restore the application.' : 'Recarregue a página para voltar ao aplicativo.'}</p>
        <div>
          <button type="button" onClick={() => location.reload()}>{en ? 'Reload' : 'Recarregar'}</button>
        </div>
      </main>
    )
  }
}
