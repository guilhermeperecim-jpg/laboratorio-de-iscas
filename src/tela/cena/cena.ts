import * as T from 'three'
import { alturaDoLado, alturaDosOlhais, parteDe, partes, raioRelativo, VAO } from '../../forma/malha.ts'
import { criarNado, LIMITE, type Nado } from '../../fisica/nado.ts'
import type { Peca } from '../../fisica/massa.ts'
import type { Resultado } from '../../simular.ts'
import type { Projeto } from '../../projeto/formato.ts'
import { parado, passoCorpo, passoGarateia, passoMola, type Alvo, type Corpo3D, type Mola } from '../movimento.ts'
import { ANEIS, criarCasco, geometriaArgola, geometriaBarbela, geometriaGarateia, geometriaPitao } from './modelo.ts'
import { criarCorrente } from './corrente.ts'
import { orientar } from './orientacao.ts'
import { ambiente, type CorDaAgua, type Luz } from './ambiente.ts'
import { agua, cerco, criarFundo, criarPele, criarReflexo, criarTraco, molhar } from './pintura.ts'

const Y = new T.Vector3(0, 1, 0)
const GIRO_INICIAL = -0.42
/** Onde fica o centro da isca na largura da tela: à direita do texto. */
const MEIO = 0.64
/** Onde o olho fica: fração do comprimento, e altura dentro da seção. */
const OLHO = { u: 0.115, z: 0.32 }
/** No recolhimento, a câmera sobe até aqui para mostrar o nado. */
const DO_ALTO = 0.95
/** E a isca corre um pouco de viés, para a linha passar por baixo do texto. */
const VIES = 0.26
/** Quanto a isca com barbela gira e guina para cada lado: a medida no ensaio em tanque, e não uma conta. */
const BALANCO = (15 * Math.PI) / 180

interface Presa { parte: number; pitao: T.Mesh; pendente: T.Group; malha: T.Mesh; x: Mola; z: Mola; antes: T.Vector3 | null; atras: number }

export class Cena {
  private gl: T.WebGLRenderer
  private cena = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, -600, 600)
  /** Gira com o arraste; dentro dele a vertical é sempre a da água. */
  private mesa = new T.Group()
  private corpo = new T.Group()
  /** Uma por parte do corpo, cada uma presa na anterior. A primeira é o próprio `corpo`. */
  private elos: { grupo: T.Group; casco: ReturnType<typeof criarCasco>; malha: T.Mesh; olhais: T.Mesh[]; matriz: T.Matrix4 }[] = []
  private pele = criarPele()
  private reflexo: T.WebGLRenderTarget
  private luz: Luz = 'dia'
  private ambiente = ambiente('cha', 'dia')
  /** 1 = dia, 0 = noite; a cor da água muda junto, sem pulo. */
  private dia = 1
  private sol = new T.DirectionalLight()
  private claridade = new T.HemisphereLight(0xeaf5ff, 0xa9743a)
  private lanterna = new T.SpotLight(0xfff1d6, 0, 0, 0.1, 0.75, 0)
  /** Onde está o mouse, em fração da cena; sem mouse, a lanterna aponta para a isca. */
  private mira: { x: number; y: number } | null = null
  private aco = molhar(new T.MeshStandardMaterial({ color: 0x9aa5aa, roughness: 0.24, metalness: 0.95 }))
  private chumbo = molhar(new T.MeshStandardMaterial({ color: 0x9aa7b2, roughness: 0.5, metalness: 0.6 }))
  private formas = {
    garateia: geometriaGarateia(), argola: geometriaArgola(), pitao: geometriaPitao(), esfera: new T.SphereGeometry(1, 32, 24),
  }
  private olhos: T.Group[] = []
  private presas: Presa[] = []
  private pesos: T.Mesh[] = []
  private arco = new T.Mesh(new T.BufferGeometry(), criarTraco())
  private rotulo = document.createElement('span')
  private corrente = criarCorrente()
  /** Em m/s: a escolhida e a do momento. `quanto` vai de 0, parada, a 1, recolhendo. */
  private puxada = { alvo: 0, agora: 0, quanto: 0, inclinacao: 0, varre: 40, segue: 0, ritmo: 0 }
  /** Balanço de quem tem barbela: em que ponto da volta está, e quanto gira e guina agora. */
  private volta = { fase: 0, gira: 0, guina: 0 }
  private barbela = new T.Mesh(new T.BufferGeometry(), molhar(new T.MeshPhysicalMaterial({ color: 0xe4f1f2, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.55, side: T.DoubleSide })))
  private nado: Nado | null = null
  /** Orientação da isca sem o balanço do nado. */
  private reta = new T.Quaternion()

  private projeto: Projeto | null = null
  private resultado: Extract<Resultado, { postura: unknown }> | null = null
  private estado: Corpo3D = { cima: [0, 0, 1], velCima: [0, 0, 0], nivel: { x: -70, v: 0 } }
  private linha: Mola = { x: 0.38, v: 0 }
  private escala: Mola = { x: 0, v: 0 }
  private dentro: Mola = { x: 0, v: 0 }
  private querDentro = 0
  private giro = { angulo: GIRO_INICIAL, v: 0, dedo: null as number | null, quando: 0 }
  /** Quanto falta para o nariz apontar para a esquerda, em radianos. */
  private torto = 0
  private quadro = 0
  private antes = 0
  private calmo = matchMedia('(prefers-reduced-motion: reduce)')
  private aoMudarTamanho = new ResizeObserver(() => this.medir())
  private lado = { w: 1, h: 1, celular: false, largo: false, meio: MEIO }
  private caixa: HTMLElement

  constructor(caixa: HTMLElement) {
    this.caixa = caixa
    this.gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.gl.toneMapping = T.NeutralToneMapping
    this.gl.toneMappingExposure = 1.05
    this.reflexo = criarReflexo(this.gl, this.ambiente, false)
    this.cena.environment = this.reflexo.texture
    this.sol.position.set(-70, 130, 90)
    this.cena.add(this.sol, this.claridade, this.lanterna, this.lanterna.target, criarFundo(), this.mesa)
    this.iluminar(1)
    this.mesa.add(this.corpo, this.arco, this.corrente.grupo)
    // Primeiro sobe a câmera, depois gira a isca.
    this.mesa.rotation.order = 'XYZ'
    this.arco.frustumCulled = false
    this.criarOlhos()
    this.barbela.renderOrder = 3
    this.corpo.add(this.barbela)

    const tela = this.gl.domElement
    this.rotulo.className = 'rotulo-angulo'
    this.rotulo.setAttribute('aria-hidden', 'true')
    caixa.append(tela, this.rotulo)
    tela.addEventListener('pointerdown', this.pegar)
    tela.addEventListener('pointermove', this.arrastar)
    tela.addEventListener('pointermove', this.mirar)
    tela.addEventListener('pointerleave', this.largarMira)
    for (const fim of ['pointerup', 'pointercancel'] as const) tela.addEventListener(fim, this.soltar)
    tela.addEventListener('webglcontextrestored', this.refazerReflexo)
    this.aoMudarTamanho.observe(caixa)
    this.medir()
  }

  mostrar(p: Projeto) {
    if (p === this.projeto) return
    const forma = p.isca.forma
    if (forma !== this.projeto?.isca.forma) {
      this.dividir(forma)
      this.barbela.visible = !!forma.barbela
      if (forma.barbela) { this.barbela.geometry.dispose(); this.barbela.geometry = geometriaBarbela(forma) }
    }
    if (p.isca !== this.projeto?.isca && this.nado) this.nado = criarNado(p.isca, this.nado)
    this.pele.pintar(p.pintura, p.acabamento, forma)
    this.projeto = p
    this.porOlhos()
    this.porPecas(p.isca.pecas)
    this.acordar()
  }

  assentar(r: Resultado) {
    // Com erro não há posição nova: a isca fica onde estava.
    if (r.estado === 'erro') return
    this.resultado = r
    this.acordar()
  }

  cercar(cor: CorDaAgua, luz: Luz) {
    this.luz = luz
    this.ambiente = ambiente(cor, luz)
    this.refazerReflexo()
  }

  /** `velocidade` em m/s; zero volta a isca ao repouso. `medido` ajusta o enquadramento e a inclinação. */
  recolher(velocidade: number, medido: { inclinacao: number; varre: number; nariz: number; barbela?: { vezes: number } } | null) {
    this.puxada.alvo = velocidade
    if (medido) { this.puxada.inclinacao = medido.inclinacao; this.puxada.varre = Math.max(medido.varre, medido.nariz); this.puxada.ritmo = medido.barbela?.vezes ?? 0 }
    this.acordar()
  }

  porDentro(sim: boolean) {
    this.querDentro = sim ? 1 : 0
    this.acordar()
  }

  girar(radianos: number) {
    this.giro.v += radianos * 4
    this.acordar()
  }

  fechar() {
    cancelAnimationFrame(this.quadro)
    this.quadro = -1
    this.aoMudarTamanho.disconnect()
    this.cena.traverse((o) => {
      if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() }
    })
    Object.values(this.formas).forEach((g) => g.dispose())
    this.reflexo.dispose()
    this.gl.dispose()
    this.gl.domElement.remove()
    this.rotulo.remove()
  }

  private medir() {
    const w = this.caixa.clientWidth, h = this.caixa.clientHeight
    if (!w || !h) return
    // A mesma medida do estilo.css: `w` não conta a barra de rolagem.
    const celular = matchMedia('(max-width: 759px)').matches
    this.lado = { w, h, celular, largo: matchMedia('(min-width: 1341px)').matches, meio: celular ? 0.5 : w < 1000 ? 0.7 : MEIO }
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.gl.setSize(w, h)
    this.escala.x = 0
    if (this.quadro !== -1) this.pintarQuadro(0)
    this.acordar()
  }

  private dividir(f: Projeto['isca']['forma']) {
    const n = partes(f)
    while (this.elos.length < n) {
      const grupo = this.elos.length ? new T.Group() : this.corpo
      const casco = this.elos.length ? criarCasco(ANEIS / 2) : criarCasco(), malha = new T.Mesh(casco.geometria, this.pele.material)
      malha.frustumCulled = false
      malha.renderOrder = 2
      const olhais = this.elos.length ? [1, -1].map(() => new T.Mesh(this.formas.pitao, this.aco)) : []
      this.elos.at(-1)?.grupo.add(grupo)
      grupo.add(malha, ...olhais)
      this.elos.push({ grupo, casco, malha, olhais, matriz: new T.Matrix4() })
    }
    this.elos.forEach((elo, k) => {
      if (k) elo.grupo.visible = k < n
      if (k >= n) return
      elo.casco.moldar(f, k)
      elo.olhais.forEach((o, i) => {
        const c = f.cortes![k - 1]
        o.position.set(c * f.comprimento - 0.6, 0, (i ? -1 : 1) * alturaDosOlhais(f, c))
        o.quaternion.setFromUnitVectors(Y, new T.Vector3(-1, 0, 0))
      })
    })
  }

  private criarOlhos() {
    const material = (cor: number, roughness = 0.12) => molhar(new T.MeshPhysicalMaterial({ color: cor, roughness, clearcoat: 1, clearcoatRoughness: 0.04 }))
    const [borda, iris, pupila] = [material(0x1c2422, 0.5), material(0xf0c838), material(0x080a0a)]
    const aro = new T.TorusGeometry(1, 0.13, 10, 36)
    for (const lado of [1, -1]) {
      const olho = new T.Group()
      const disco = new T.Mesh(this.formas.esfera, iris)
      disco.scale.set(1, 1, 0.45)
      const centro = new T.Mesh(this.formas.esfera, pupila)
      centro.scale.set(0.52, 0.52, 0.36)
      centro.position.z = 0.17
      olho.add(new T.Mesh(aro, borda), disco, centro)
      olho.userData.lado = lado
      this.olhos.push(olho)
      this.corpo.add(olho)
    }
  }

  private porOlhos() {
    const f = this.projeto!.isca.forma
    const r = raioRelativo(f, OLHO.u)
    const meia = f.largura / 2, dorso = alturaDoLado(f, 1)
    const c = Math.sqrt(1 - OLHO.z ** 2)
    const tamanho = Math.min(3.2, r * dorso * 0.34, r * f.altura * 0.2, f.comprimento * 0.05)
    const subida = (raioRelativo(f, OLHO.u + 0.01) - raioRelativo(f, OLHO.u - 0.01)) / (0.02 * f.comprimento)
    for (const olho of this.olhos) {
      const lado = olho.userData.lado as number
      olho.position.set(OLHO.u * f.comprimento, lado * meia * r * c, dorso * r * OLHO.z)
      olho.scale.setScalar(tamanho)
      const fora = new T.Vector3(-subida, (lado * c) / meia, OLHO.z / dorso).normalize()
      olho.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), fora)
    }
  }

  private porPecas(pecas: Peca[]) {
    const f = this.projeto!.isca.forma
    const internos = pecas.filter((p) => p.tipo === 'interno')
    while (this.pesos.length < internos.length) {
      const m = new T.Mesh(this.formas.esfera, this.chumbo)
      this.pesos.push(m)
      this.corpo.add(m)
    }
    this.pesos.forEach((m, i) => {
      const p = internos[i]
      m.visible = !!p
      if (p) { this.elos[parteDe(f, p.posicao[0])].grupo.add(m); m.position.set(...p.posicao); m.scale.setScalar(p.diametro / 2) }
    })

    const presas = pecas.filter((p) => p.tipo === 'pendurado')
    while (this.presas.length < presas.length) {
      const pitao = new T.Mesh(this.formas.pitao, this.aco)
      const pendente = new T.Group()
      const malha = new T.Mesh(this.formas.garateia, this.aco)
      pendente.add(malha)
      this.mesa.add(pendente)
      this.presas.push({ parte: 0, pitao, pendente, malha, x: { x: 0, v: 0 }, z: { x: 0, v: 0 }, antes: null, atras: 1 })
    }
    this.presas.forEach((presa, i) => {
      const p = presas[i]
      presa.pitao.visible = presa.pendente.visible = !!p
      if (!p) { presa.antes = null; return }
      const [x, , z] = p.posicao
      const naPonta = x < 0.03 * f.comprimento || x > 0.97 * f.comprimento
      presa.parte = parteDe(f, x)
      this.elos[presa.parte].grupo.add(presa.pitao)
      presa.pitao.position.set(...p.posicao)
      presa.pitao.quaternion.setFromUnitVectors(Y, naPonta ? new T.Vector3(x < f.comprimento / 2 ? -1 : 1, 0, 0) : new T.Vector3(0, 0, Math.sign(z)))
      presa.malha.geometry = this.formas[p.modelo]
      const tamanho = Math.cbrt(p.massa / (p.modelo === 'argola' ? 0.15 : 1.2))
      presa.malha.scale.setScalar(tamanho)
      presa.malha.rotation.y = p.modelo === 'argola' ? 0.9 : 0
      presa.atras = 0.8 * tamanho
    })
  }

  /** O reflexo é desenhado uma vez só e se perde junto com a placa de vídeo. */
  private refazerReflexo = () => {
    this.reflexo.dispose()
    this.reflexo = criarReflexo(this.gl, this.ambiente, this.luz === 'noite')
    this.cena.environment = this.reflexo.texture
    this.acordar()
  }

  private pegar = (e: PointerEvent) => {
    if (e.button !== 0 || this.giro.dedo !== null) return
    this.gl.domElement.setPointerCapture(e.pointerId)
    this.giro = { ...this.giro, dedo: e.clientX, quando: e.timeStamp, v: 0 }
  }

  private arrastar = (e: PointerEvent) => {
    if (this.giro.dedo === null || !this.gl.domElement.hasPointerCapture(e.pointerId)) return
    const passo = (e.clientX - this.giro.dedo) * 0.009
    const dt = Math.max(1, e.timeStamp - this.giro.quando) / 1000
    this.giro = { angulo: this.giro.angulo + passo, v: 0.6 * this.giro.v + (0.4 * passo) / dt, dedo: e.clientX, quando: e.timeStamp }
    this.acordar()
  }

  private soltar = (e: PointerEvent) => {
    if (!this.gl.domElement.hasPointerCapture(e.pointerId)) return
    // Parou antes de soltar: não sai girando sozinha.
    if (e.timeStamp - this.giro.quando > 80 || this.calmo.matches) this.giro.v = 0
    this.giro.dedo = null
    this.acordar()
  }

  private mirar = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    this.mira = { x: e.offsetX / this.lado.w, y: e.offsetY / this.lado.h }
    if (this.luz === 'noite') this.acordar()
  }

  private largarMira = () => {
    this.mira = null
    if (this.luz === 'noite') this.acordar()
  }

  /** Anda `quanto` (0 a 1) até as cores e a luz escolhidas. Diz se falta muito. */
  private iluminar(quanto: number): boolean {
    let falta = 0
    for (const nome of Object.keys(cerco) as (keyof typeof cerco)[]) {
      const alvo = new T.Vector3(...this.ambiente[nome])
      cerco[nome].value.lerp(alvo, quanto)
      falta = Math.max(falta, cerco[nome].value.distanceTo(alvo))
    }
    const dia = this.luz === 'dia' ? 1 : 0
    this.dia += (dia - this.dia) * quanto
    this.sol.color.set(0x9db8dc).lerp(new T.Color(0xfff6e6), this.dia)
    this.sol.intensity = 0.16 + 2.04 * this.dia
    this.claridade.intensity = 0.05 + 0.85 * this.dia
    this.lanterna.intensity = 7 * (1 - this.dia)
    return Math.max(falta, Math.abs(dia - this.dia)) > 0.003
  }

  /** Leva a lanterna até o mouse ou, sem ele, até a isca. Diz se ela ainda anda. */
  private apontar(quanto: number): boolean {
    const c = this.camera, f = agua.uFacho.value
    const alvo = this.mira
      ? new T.Vector2(c.left + this.mira.x * (c.right - c.left), c.top + this.mira.y * (c.bottom - c.top))
      : new T.Vector2(-0.18 * this.projeto!.isca.forma.comprimento, -this.estado.nivel.x + 4)
    f.x += (alvo.x - f.x) * quanto
    f.y += (alvo.y - f.y) * quanto
    f.z = 0.4 * this.projeto!.isca.forma.comprimento + 8
    this.lanterna.position.set(f.x - 30, f.y + 45, 240)
    this.lanterna.target.position.set(f.x, f.y, 0)
    this.lanterna.angle = Math.atan((1.25 * f.z) / 246)
    return this.luz === 'noite' && Math.hypot(alvo.x - f.x, alvo.y - f.y) > 0.3
  }

  private acordar = () => {
    if (this.quadro !== 0) return
    this.caixa.dataset.movimento = 'sim'
    this.antes = 0
    this.quadro = requestAnimationFrame(this.andar)
  }

  private andar = (agora: number) => {
    const dt = this.antes ? (agora - this.antes) / 1000 : 1 / 60
    this.antes = agora
    if (this.pintarQuadro(dt)) {
      this.quadro = requestAnimationFrame(this.andar)
    } else {
      this.quadro = 0
      this.caixa.dataset.movimento = 'nao'
    }
  }

  /** Avança `dt` segundos, desenha e diz se ainda há o que mover. */
  private pintarQuadro(dt: number): boolean {
    if (!this.projeto) return false
    const { w, h, celular, largo, meio } = this.lado
    const f = this.projeto.isca.forma
    const r = this.resultado
    const calmo = this.calmo.matches
    const fundo = r !== null && r.estado !== 'boia'

    const u = this.puxada, puxando = u.alvo > 0
    u.agora = calmo ? u.alvo : u.agora + (u.alvo - u.agora) * (1 - Math.exp(-3 * dt))
    u.quanto = calmo ? +puxando : u.quanto + (+puxando - u.quanto) * (1 - Math.exp(-3.5 * dt))
    if (Math.abs(u.quanto - +puxando) < 0.004) u.quanto = +puxando

    // Recolhendo, a superfície sai por cima da tela.
    const linhaParada = fundo ? (celular ? 0.27 : 0.17) : celular ? 0.42 : 0.38, linha = puxando ? -0.12 : linhaParada
    this.linha = calmo ? { x: linha, v: 0 } : passoMola(this.linha, linha, dt, 0.8, 0.95)
    // Embaixo ficam os botões, ou o texto no celular.
    const embaixo = h - (celular ? 96 : 54), livre = embaixo - h * linhaParada
    // Em cima, o cabeçalho e, onde cabem na cena, os controles das partes e do recolhimento.
    const emCima = celular ? 84 : largo ? 98 : 56
    const inclinada = r?.postura.tipo === 'definida' && r.postura.inclinacao ? Math.abs(Math.sin((r.postura.inclinacao * Math.PI) / 180)) : 0
    const metade = (f.comprimento * inclinada + f.altura * Math.sqrt(1 - inclinada ** 2)) / 2
    // Fundura do centro da isca que boia, em mm.
    const centro = r?.estado === 'boia' && r.postura.tipo === 'definida' ? r.postura.nivel! - r.postura.cima[0] * (f.comprimento / 2) : 0
    // Entre o cabeçalho e os botões, onde a isca recolhida corre.
    const [teto, chao] = celular ? [98, h - 110] : [96, h - 58]
    // Nas curvas muito largas a isca ficaria pequena demais: ali a câmera anda de lado com ela.
    const guinando = f.barbela && partes(f) === 1 && !calmo
    const faixa = guinando ? f.comprimento * Math.sin(BALANCO + (celular ? 0 : VIES)) : Math.min(u.varre, 0.9 * f.comprimento)
    const maior = Math.min(w / (celular ? 118 : 200), (w * (celular ? 0.8 : 0.52)) / f.comprimento)
    const pxParada = Math.min(maior, ...(fundo ? [(0.92 * Math.min(livre, embaixo - emCima)) / (2 * metade + 24)] : [livre / (centro + metade + 22), (h * linhaParada - (celular || largo ? 84 : 44)) / Math.max(1, metade - centro + 4)]))
    const px = puxando ? Math.min(maior, (chao - teto) / ((faixa + f.largura) * Math.sin(DO_ALTO) + (f.altura + 20) * Math.cos(DO_ALTO))) : pxParada
    this.escala = calmo || !this.escala.x ? { x: px, v: 0 } : passoMola(this.escala, px, dt, 1, 0.95)
    const e = this.escala.x
    const c = this.camera
    c.left = (-w * meio) / e
    c.right = (w * (1 - meio)) / e
    c.top = (h * this.linha.x) / e
    c.bottom = (-h * (1 - this.linha.x)) / e
    c.updateProjectionMatrix()
    agua.uJanela.value.set(c.left, c.bottom, c.right, c.top)
    agua.uPixel.value = 1 / e

    // Sem resultado ainda, espera acima da água.
    let alvo: Alvo = { cima: this.estado.cima, nivel: this.estado.nivel.x }
    if (r) {
      const parada = r.postura.tipo === 'definida' ? r.postura.cima : this.estado.cima
      const nivel = r.estado === 'boia' ? centro : Math.max(livre * (r.estado === 'afunda' ? 0.48 : 0.4), emCima - h * linhaParada + (metade + 8) * pxParada) / pxParada
      const a = (u.inclinacao * Math.PI) / 180
      alvo = { cima: puxando ? [-Math.sin(a), 0, Math.cos(a)] : parada, nivel }
      this.estado = calmo ? { cima: alvo.cima, velCima: [0, 0, 0], nivel: { x: nivel, v: 0 } } : passoCorpo(this.estado, alvo, dt)
      if (u.quanto > 0) {
        // Na tela, a isca vai direto de um lugar ao outro; é a superfície que sobe ou vem até ela.
        const y0 = linhaParada * h + nivel * pxParada, y = y0 + ((teto + chao) / 2 - y0) * u.quanto
        alvo.nivel = (y - this.linha.x * h) / e
        this.estado.nivel = { x: alvo.nivel, v: 0 }
      }
    }
    if (u.quanto > 0 && !calmo) (this.nado ??= criarNado(this.projeto.isca)).passo(dt, u.agora)
    else this.nado = null
    // A articulada já nada pelas forças da água; a inteira gira e guina no ritmo calculado, um quarto de volta fora de passo.
    const forca = guinando ? BALANCO * u.quanto : 0
    this.volta.fase += 2 * Math.PI * u.ritmo * Math.min(dt, 0.1)
    this.volta.gira = forca * Math.sin(this.volta.fase)
    this.volta.guina = forca * Math.cos(this.volta.fase)
    const desvio = u.quanto * (this.nado?.lado ?? 0), meia = 0.55 * faixa
    u.segue = Math.max(desvio - meia, Math.min(desvio + meia, u.segue * Math.exp(-0.4 * dt)))
    this.posicionar(calmo ? 1 : 1 - Math.exp(-4 * dt))

    if (this.giro.dedo === null) {
      this.giro.angulo += (this.giro.v * (1 - Math.exp(-3 * dt))) / 3
      this.giro.v *= Math.exp(-3 * dt)
    } else if (dt > 0) this.giro.v *= Math.exp(-6 * dt)
    this.mesa.rotation.set(DO_ALTO * u.quanto, this.giro.angulo + ((celular ? 0 : VIES) - GIRO_INICIAL) * u.quanto, 0)
    // Gira em torno da isca, e não do ponto da superfície acima dela.
    const centroDaIsca = new T.Vector3(0, -this.estado.nivel.x, 0)
    this.mesa.position.copy(centroDaIsca).sub(centroDaIsca.clone().applyEuler(this.mesa.rotation)).add(new T.Vector3(0, 0, u.segue).applyEuler(this.mesa.rotation))
    this.mesa.updateMatrixWorld()
    const ultimo = this.elos[partes(f) - 1]
    this.corrente.andar(calmo ? 0 : dt, calmo ? 0 : u.quanto, 1000 * u.agora, this.corpo.position.clone(), new T.Vector3(f.comprimento, 0, 0).applyMatrix4(ultimo.matriz), c.right - c.left)

    this.dentro = calmo ? { x: this.querDentro, v: 0 } : passoMola(this.dentro, this.querDentro, dt, 1.6, 0.95)
    this.pele.porDentro(Math.max(0, Math.min(1, this.dentro.x)))

    const balanco = this.pendurar(dt, calmo)
    const agito = Math.min(1, Math.abs(this.estado.nivel.v) / 60 + Math.hypot(...this.estado.velCima) / 5)
    agua.uOnda.value = calmo ? 0 : Math.min(1, agua.uOnda.value * Math.exp(-dt / 1.6) + agito * dt * 5)
    agua.uTempo.value += Math.min(dt, 0.1)
    const mudando = this.iluminar(calmo ? 1 : 1 - Math.exp(-6 * dt))
    const apontando = this.apontar(calmo ? 1 : 1 - Math.exp(-14 * dt))
    this.desenharArco(e)
    this.gl.render(this.cena, c)

    return (!calmo && u.quanto > 0) || mudando || apontando || this.giro.dedo !== null || Math.abs(this.giro.v) > 0.01 || balanco || agua.uOnda.value > 0.01 ||
      !parado(this.estado, alvo) || this.torto > 0.002 ||
      Math.abs(this.linha.x - linha) > 2e-4 || Math.abs(this.escala.x - px) > 1e-3 * px || Math.abs(this.dentro.x - this.querDentro) > 0.002
  }

  private posicionar(quanto: number) {
    const f = this.projeto!.isca.forma
    this.torto = orientar(this.reta, this.estado.cima, quanto)
    // Com barbela, guina em torno do meio do corpo.
    const { gira, guina } = this.volta
    const centro = new T.Vector3(f.comprimento / 2, 0, 0).applyQuaternion(this.reta).applyAxisAngle(Y, guina)
    // O nado gira cada parte em torno do nariz ou do pino da frente dela.
    const forca = this.puxada.quanto, angulos = this.nado?.angulos ?? []
    this.corpo.position.set(-centro.x, -centro.y - this.estado.nivel.x, -centro.z - forca * (this.nado?.lado ?? 0))
    this.corpo.quaternion.setFromAxisAngle(Y, forca * (angulos[0] ?? 0) + guina).multiply(this.reta).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), gira))
    this.corpo.updateMatrix()
    this.elos.forEach(({ grupo, matriz }, k) => {
      if (!k) { matriz.copy(grupo.matrix); return }
      if (k >= partes(f)) return
      const dobra = forca * Math.max(-LIMITE, Math.min(LIMITE, (angulos[k] ?? 0) - (angulos[k - 1] ?? 0)))
      const pino = f.cortes![k - 1] * f.comprimento - VAO.pino
      grupo.rotation.z = dobra
      grupo.position.set(pino * (1 - Math.cos(dobra)), -pino * Math.sin(dobra), 0)
      grupo.updateMatrix()
      matriz.multiplyMatrices(this.elos[k - 1].matriz, grupo.matrix)
    })
  }

  /** Prende cada peça no pitão; ela pende para baixo e atrasa com o movimento. */
  private pendurar(dt: number, calmo: boolean): boolean {
    let mexendo = false
    for (const p of this.presas) {
      if (!p.pendente.visible) continue
      const laco = new T.Vector3(0, 2.3, 0).applyQuaternion(p.pitao.quaternion).add(p.pitao.position).applyMatrix4(this.elos[p.parte].matriz)
      if (dt > 0 && p.antes && !calmo) {
        const v = laco.clone().sub(p.antes).divideScalar(dt)
        p.x = passoGarateia(p.x, v.x - 1000 * this.puxada.agora, dt)
        p.z = passoGarateia(p.z, v.z - this.giro.v * laco.x, dt)
      } else if (calmo) { p.x = { x: 0, v: 0 }; p.z = { x: 0, v: 0 } }
      p.antes = laco
      p.pendente.position.copy(laco)
      p.pendente.position.y += p.atras
      p.pendente.rotation.set(-p.z.x, 0, p.x.x)
      mexendo ||= Math.abs(p.x.x) + Math.abs(p.z.x) > 0.002 || Math.abs(p.x.v) + Math.abs(p.z.v) > 0.01
    }
    return mexendo
  }

  /** Arco entre o horizonte e o eixo da isca, do lado do nariz, com o número em graus. */
  private desenharArco(e: number) {
    const f = this.projeto!.isca.forma
    const nariz = new T.Vector3(-1, 0, 0).applyQuaternion(this.corpo.quaternion)
    const angulo = Math.asin(Math.max(-1, Math.min(1, nariz.y)))
    const graus = (angulo * 180) / Math.PI
    const mostra = this.puxada.quanto === 0 && this.resultado?.postura.tipo === 'definida' && Math.abs(graus) >= 1.5
    this.arco.visible = mostra
    this.rotulo.hidden = !mostra
    if (!mostra) return
    const raio = f.comprimento * 0.5 + 9
    const meia = 0.7 / e
    const partes = 28
    const pontos: number[] = []
    const faixa = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number) =>
      pontos.push(x1, y1, 0, x2, y2, 0, x3, y3, 0, x2, y2, 0, x4, y4, 0, x3, y3, 0)
    for (let i = 0; i < partes; i++) {
      const [a, b] = [i, i + 1].map((k) => (angulo * k) / partes)
      const p = (t: number, r: number): [number, number] => [-r * Math.cos(t), r * Math.sin(t)]
      faixa(...p(a, raio - meia), ...p(a, raio + meia), ...p(b, raio - meia), ...p(b, raio + meia))
    }
    faixa(-raio - 4, -meia, -raio - 4, meia, -raio + 7, -meia, -raio + 7, meia)
    let posicao = this.arco.geometry.getAttribute('position') as T.BufferAttribute | undefined
    if (!posicao) this.arco.geometry.setAttribute('position', (posicao = new T.BufferAttribute(new Float32Array(pontos.length), 3)))
    posicao.set(pontos)
    posicao.needsUpdate = true
    this.arco.position.y = -this.estado.nivel.x

    // O afastamento é em pixels de tela, para o número não encostar na linha quando a isca vira.
    const p = new T.Vector2(-Math.cos(angulo / 2) * Math.cos(this.giro.angulo), Math.sin(angulo / 2))
    p.multiplyScalar(raio + 19 / (e * Math.max(0.2, p.length())))
    p.y -= this.estado.nivel.x
    const { w, h, meio } = this.lado
    this.rotulo.textContent = `${Math.round(Math.abs(graus))}°`
    this.rotulo.dataset.dentro = String(p.y < 0)
    this.rotulo.style.transform = `translate(${w * meio + p.x * e}px, ${h * this.linha.x - p.y * e}px) translate(-50%, -50%)`
  }
}
