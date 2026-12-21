import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { FormaCorpo } from '../../forma/malha.ts'
import { separarPecas, type Vista } from './pecas.ts'

/** De onde a câmera olha primeiro. O nariz fica à esquerda, e Z aponta para cima. */
const OLHAR: Record<Vista, T.Vector3> = {
  montada: new T.Vector3(-0.45, -1, 0.32).normalize(),
  dentro: new T.Vector3(0, -0.62, 1).normalize(),
  mesa: new T.Vector3(-0.3, -1, 0.75).normalize(),
}
const DURA = 550
interface Pose { p: T.Vector3; q: T.Quaternion }
const soltar = (m: T.Matrix4): Pose => { const p = new T.Vector3(), q = new T.Quaternion(); m.decompose(p, q, new T.Vector3()); return { p, q } }

/** As peças do STL, para girar com o dedo ou o mouse. Só desenha quando algo se mexe. */
export class Previa {
  private gl = new T.WebGLRenderer({ antialias: true, alpha: true })
  private cena = new T.Scene()
  private camera = new T.PerspectiveCamera(26, 1, 1, 3000)
  private orbita: OrbitControls
  private pecas: { malha: T.Mesh; poses: Record<Vista, T.Matrix4> }[]
  private ida: { inicio: number; de: Pose[]; para: Pose[]; olho: [T.Vector3, T.Vector3]; alvo: [T.Vector3, T.Vector3] } | null = null
  private vista: Vista = 'montada'
  private quadro = 0
  private calmo = matchMedia('(prefers-reduced-motion: reduce)')
  private aoMudarTamanho = new ResizeObserver(() => this.medir())
  private caixa: HTMLElement

  constructor(caixa: HTMLElement, stl: ArrayBuffer, forma: FormaCorpo) {
    this.caixa = caixa
    const material = new T.MeshStandardMaterial({ color: 0xe2a83e, roughness: 0.55 })
    this.pecas = separarPecas(stl, forma).map(({ geometria, poses }) => ({ malha: new T.Mesh(geometria, material), poses }))
    const luz = new T.DirectionalLight(0xffffff, 2.4)
    luz.position.set(-60, 120, 80)
    // A luz acompanha a câmera: nenhum lado fica no escuro.
    this.camera.add(luz)
    this.camera.up.set(0, 0, 1)
    // Um quadrado por centímetro.
    const mesa = new T.GridHelper(400, 40, 0x9fb2bb, 0xc3d0d6).rotateX(Math.PI / 2)
    mesa.position.z = -0.05
    this.cena.add(this.camera, new T.HemisphereLight(0xffffff, 0x8d8170, 1.3), mesa, ...this.pecas.map((p) => p.malha))

    const tela = this.gl.domElement
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.orbita = new OrbitControls(this.camera, tela)
    this.orbita.enablePan = false
    this.orbita.enableDamping = !this.calmo.matches
    this.orbita.addEventListener('change', this.acordar)
    this.orbita.addEventListener('start', this.pegou)
    // A roda e o dedo na vertical continuam rolando o painel; Ctrl + roda e a pinça aproximam.
    tela.style.touchAction = 'pan-y'
    caixa.addEventListener('wheel', this.rolar, { capture: true })
    caixa.append(tela)
    this.aoMudarTamanho.observe(caixa)
    this.medir()
  }

  private rolar = (e: WheelEvent) => { if (!e.ctrlKey) e.stopPropagation() }
  private pegou = () => { if (this.ida) { this.andar(1); this.ida = null } }

  /** Onde cada peça fica nesta vista, e de onde a câmera pega todas. */
  private enquadrar() {
    const caixas = this.pecas.map(({ malha, poses }) => malha.geometry.boundingBox!.clone().applyMatrix4(poses[this.vista]))
    const toda = caixas.reduce((a, b) => a.union(b), new T.Box3())
    // Montada, ela flutua: a barriga e a barbela descem abaixo da linha do meio.
    const sobe = this.vista === 'montada' ? 8 - toda.min.z : 0
    const para = this.pecas.map(({ poses }) => soltar(poses[this.vista]))
    for (const { p } of para) p.z += sobe
    toda.translate(new T.Vector3(0, 0, sobe))
    const alvo = toda.getCenter(new T.Vector3()), t = toda.getSize(new T.Vector3()), olhar = OLHAR[this.vista]
    const abre = Math.tan((this.camera.fov * Math.PI) / 360)
    const alto = t.z * Math.hypot(olhar.x, olhar.y) + t.y * olhar.z
    const longe = Math.max(alto / 2 / abre, t.x / 2 / abre / this.camera.aspect) * 1.12 + t.y / 2
    return { para, alvo, olho: alvo.clone().addScaledVector(olhar, longe), longe }
  }

  ver(vista: Vista, jaLa = false) {
    this.vista = vista
    const { para, alvo, olho, longe } = this.enquadrar()
    this.orbita.minDistance = longe * 0.3
    this.orbita.maxDistance = longe * 1.8
    this.ida = {
      inicio: performance.now(), para, de: this.pecas.map(({ malha }) => ({ p: malha.position.clone(), q: malha.quaternion.clone() })),
      olho: [this.camera.position.clone(), olho], alvo: [this.orbita.target.clone(), alvo],
    }
    if (jaLa || this.calmo.matches) this.pegou()
    this.acordar()
  }

  girar(lado: number, cima: number) {
    this.pegou()
    const olho = new T.Spherical().setFromVector3(this.camera.position.clone().sub(this.orbita.target).applyAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2))
    olho.theta += lado
    olho.phi = T.MathUtils.clamp(olho.phi - cima, 0.01, Math.PI - 0.01)
    this.camera.position.setFromSpherical(olho).applyAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2).add(this.orbita.target)
    this.acordar()
  }

  private andar(t: number) {
    const { de, para, olho, alvo } = this.ida!, s = t * t * (3 - 2 * t)
    this.pecas.forEach(({ malha }, i) => {
      malha.position.lerpVectors(de[i].p, para[i].p, s)
      malha.quaternion.slerpQuaternions(de[i].q, para[i].q, s)
    })
    this.camera.position.lerpVectors(olho[0], olho[1], s)
    this.orbita.target.lerpVectors(alvo[0], alvo[1], s)
  }

  private medir() {
    const { clientWidth: w, clientHeight: h } = this.caixa
    if (!w || !h) return
    this.gl.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.ver(this.vista, true)
  }

  private acordar = () => {
    if (this.quadro) return
    this.caixa.dataset.estado = 'movendo'
    this.quadro = requestAnimationFrame(this.pintar)
  }

  private pintar = () => {
    if (this.ida) {
      const t = Math.min(1, (performance.now() - this.ida.inicio) / DURA)
      this.andar(t)
      if (t === 1) this.ida = null
    }
    // `quadro` ainda ocupado: o aviso de mudança da própria órbita não pede outro quadro.
    const segue = this.orbita.update() || this.ida
    this.gl.render(this.cena, this.camera)
    this.quadro = segue ? requestAnimationFrame(this.pintar) : 0
    if (!segue) this.caixa.dataset.estado = 'parada'
  }

  fechar() {
    cancelAnimationFrame(this.quadro)
    this.quadro = -1
    this.aoMudarTamanho.disconnect()
    this.orbita.dispose()
    this.caixa.removeEventListener('wheel', this.rolar, { capture: true })
    this.cena.traverse((o) => { if (o instanceof T.Mesh || o instanceof T.LineSegments) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
    this.gl.dispose()
    this.gl.forceContextLoss()
    this.gl.domElement.remove()
  }
}
