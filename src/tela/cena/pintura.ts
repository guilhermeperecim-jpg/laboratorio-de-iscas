import * as T from 'three'
import type { FormaCorpo } from '../../forma/malha.ts'
import type { Acabamento, Pintura } from '../../projeto/formato.ts'
import type { Ambiente, Cor } from './ambiente.ts'

/** Valores divididos por todos os materiais que tocam a água. */
export const agua = {
  uTempo: { value: 0 }, uOnda: { value: 0 }, uPixel: { value: 1 },
  /** O que a câmera enquadra, em mm: esquerda, baixo, direita, cima. */
  uJanela: { value: new T.Vector4() },
  /** Onde a lanterna bate (x, y) e o raio da luz, em mm. */
  uFacho: { value: new T.Vector3(0, 0, 1) },
}
/** As cores e perdas do ambiente, cada uma no uniform de mesmo nome. */
export const cerco = {
  ceuAlto: { value: new T.Vector3() }, ceuBaixo: { value: new T.Vector3() }, raso: { value: new T.Vector3() }, meio: { value: new T.Vector3() },
  fundo: { value: new T.Vector3() }, passa: { value: new T.Vector3() }, desce: { value: new T.Vector3() }, clarao: { value: new T.Vector3() },
  linha: { value: new T.Vector3() }, traco: { value: new T.Vector3() },
} satisfies Record<keyof Ambiente, { value: T.Vector3 }>

/** Altura da superfície em x (mm). `uOnda` vai de 0, água parada, a 1. */
export const ONDA = /* glsl */ `
uniform float uTempo; uniform float uOnda; uniform float uPixel;
float onda(float x) {
  float longa = 0.7 * sin(x * 0.055 + uTempo * 2.0) + 0.35 * sin(x * 0.13 - uTempo * 3.1);
  float anel = 1.5 * exp(-abs(x) * 0.011) * cos(abs(x) * 0.13 - uTempo * 7.0);
  return uOnda * (longa + anel);
}`

/** Cor da água num ponto da tela, com o clarão da lanterna. */
const RIO = /* glsl */ `
uniform vec4 uJanela; uniform vec3 uFacho; uniform vec3 raso; uniform vec3 meio; uniform vec3 fundo; uniform vec3 clarao; uniform vec3 linha;
vec3 rio(vec2 p, float fundura) {
  float f = clamp(fundura / max(-uJanela.y, 1.0), 0.0, 1.0);
  vec3 c = mix(mix(raso, meio, smoothstep(0.0, 0.42, f)), fundo, smoothstep(0.35, 1.0, f));
  vec2 d = (p - uFacho.xy) / uFacho.z;
  return c + clarao * exp(-0.7 * dot(d, d));
}`

/** Apaga na cor da água o que está submerso e desenha a linha da superfície por cima da isca. */
export function molhar<M extends T.Material>(material: M, mais?: (s: T.WebGLProgramParametersWithUniforms) => void): M {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, agua, cerco)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMundo; uniform vec3 passa; uniform vec3 desce;\n${ONDA}${RIO}`)
      .replace('#include <colorspace_fragment>', /* glsl */ `#include <colorspace_fragment>
        float fundura = onda(vMundo.x) - vMundo.y;
        float dentro = smoothstep(-0.5 * uPixel, 0.5 * uPixel, fundura);
        // A perda é da luz, não da cor da tela: por isso a ida e a volta pela potência 2,2.
        vec3 chega = passa * exp(-desce * max(fundura, 0.0));
        vec3 molhada = pow(mix(pow(rio(vMundo.xy, fundura), vec3(2.2)), pow(max(gl_FragColor.rgb, 0.0), vec3(2.2)), chega), vec3(1.0 / 2.2));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, molhada, dentro);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, linha, 0.85 * (1.0 - smoothstep(0.5 * uPixel, 1.5 * uPixel, abs(fundura))));`)
    mais?.(s)
  }
  // Sem isto, o Three.js reaproveita o programa de outro material: o texto da função é o mesmo.
  material.customProgramCacheKey = () => (mais ? 'pele' : 'molhado')
  return material
}

const NUMERO: Record<Pintura, number> = { tucunare: 0, lambari: 1, osso: 2 }
/** `metal` null: o da própria pintura. `prata` clareia a tinta; `arco` põe as cores do arco-íris e inclina cada escama para um lado. */
const ACABAMENTOS: Record<Acabamento, { aspero: number; verniz: number; metal: number | null; prata: number; arco: number }> = {
  fosca: { aspero: 0.9, verniz: 0.01, metal: 0, prata: 0, arco: 0 },
  verniz: { aspero: 0.38, verniz: 1, metal: null, prata: 0, arco: 0 },
  cromada: { aspero: 0.3, verniz: 1, metal: 0.82, prata: 0.55, arco: 0 },
  holografica: { aspero: 0.24, verniz: 1, metal: 0.8, prata: 0.3, arco: 1 },
}

const CORES = /* glsl */ `
varying vec3 vLugar;
uniform float uPintura; uniform vec3 uMedidas; uniform float uDentro; uniform float uPrata; uniform float uArco;
vec3 cor(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
float macio(float a, float b, float x) { return smoothstep(a, b, x); }
float arco() { return atan(vLugar.z, abs(vLugar.y)); }
const float GUELRA = 0.205;
/** Distância (mm) até a dobra da guelra; positiva para trás. */
float guelra() { return (vLugar.x - GUELRA + 0.055 * vLugar.z * vLugar.z) * uMedidas.x; }

/** x: relevo; y: contorno; z: sorteio da escama, de -1 a 1. Escamas em fileiras alternadas, com a borda virada para a cauda. */
vec3 escamas() {
  vec2 p = vec2(vLugar.x * uMedidas.x, arco() * uMedidas.y) / uMedidas.z;
  float nitidez = 1.0 - macio(0.18, 0.5, max(fwidth(p.x), fwidth(p.y)));
  float coluna = floor(p.x);
  float x = p.x - coluna;
  float y = fract(p.y + 0.5 * mod(coluna, 2.0)) - 0.5;
  float frente = length(vec2(x, y));
  float outra = fract(p.y + 0.5 * mod(coluna + 1.0, 2.0)) - 0.5;
  float d = frente < 0.72 ? frente : length(vec2(x - 1.0, outra));
  float onde = nitidez * macio(0.5, 4.0, guelra()) * (1.0 - macio(0.9, 0.97, vLugar.x));
  float par = frente < 0.72 ? 0.0 : 1.0;
  vec2 qual = vec2(coluna + par, floor(p.y + 0.5 * mod(coluna + par, 2.0)));
  float sorte = 2.0 * fract(sin(dot(qual, vec2(12.9898, 78.233))) * 43758.5453) - 1.0;
  return vec3(d, macio(0.52, 0.7, d), sorte) * onde;
}

vec3 pintar(vec3 escama) {
  float u = vLugar.x, v = vLugar.z;
  float g = guelra();
  vec3 c;
  if (uPintura < 0.5) {
    c = mix(cor(214., 222., 38.), cor(24., 74., 45.), macio(0.35, 0.86, v));
    c = mix(c, cor(255., 122., 26.), macio(0.2, 0.72, -v));
    c = mix(c, cor(226., 58., 20.), macio(0.5, 1.0, -v) * (1.0 - macio(0.1, 0.4, u)));
    float barra = 0.0;
    for (int i = 0; i < 4; i++) {
      float centro = 0.33 + float(i) * 0.135 + 0.012 * sin(v * 5.0 + float(i));
      float largura = 0.02 + 0.014 * v;
      barra = max(barra, 1.0 - macio(largura * 0.55, largura * 1.25, abs(u - centro)));
    }
    c = mix(c, cor(20., 32., 26.), 0.93 * barra * macio(-0.35, 0.15, v));
    float olho = length(vec2((u - 0.885) * uMedidas.x, arco() * uMedidas.y * 0.55)) / (uMedidas.y * 0.2);
    c = mix(c, cor(250., 214., 74.), 1.0 - macio(1.35, 1.6, olho));
    c = mix(c, cor(16., 20., 18.), 1.0 - macio(0.85, 1.05, olho));
  } else if (uPintura < 1.5) {
    c = mix(cor(196., 208., 212.), cor(52., 82., 100.), macio(0.3, 0.85, v));
    c = mix(c, cor(246., 246., 238.), macio(0.15, 0.7, -v));
    float faixa = (1.0 - macio(0.07, 0.2, abs(v - 0.12))) * macio(0.22, 0.4, u);
    c = mix(c, cor(38., 60., 78.), 0.72 * faixa);
    c = mix(c, cor(232., 92., 52.), 0.8 * macio(0.84, 1.0, u));
    c = mix(c, cor(226., 74., 60.), 0.75 * macio(0.35, 0.85, -v) * (1.0 - macio(0.04, 0.3, u)));
  } else {
    c = mix(cor(241., 232., 208.), cor(214., 196., 158.), macio(0.4, 1.0, v));
    c = mix(c, cor(252., 249., 238.), macio(0.2, 0.8, -v));
    c = mix(cor(190., 26., 22.), c, macio(-1.5, 3.5, g));
  }
  c = mix(c, vec3(0.9), uPrata * (0.35 + 0.65 * c.g));
  c *= 1.0 - 0.22 * escama.y;
  c *= 1.0 - 0.5 * (1.0 - macio(0.0, 0.7, abs(g))) * (1.0 - macio(0.72, 0.86, abs(v)));
  // Nas faces da articulação, o anel vai fechando até o centro: ali é o plástico na sombra.
  c *= 1.0 - 0.6 * (1.0 - macio(0.97, 0.995, length(vLugar.yz))) * step(0.03, u) * step(u, 0.97);
  float boca = abs(v + 0.12 + u * 1.6) * uMedidas.y;
  return c * (1.0 - 0.55 * (1.0 - macio(0.15, 0.45, boca)) * (1.0 - macio(0.035, 0.055, u)));
}`

/** Tinta com escamas e verniz, calculada na placa de vídeo: fica nítida em qualquer tamanho. */
export function criarPele() {
  const u = { uPintura: { value: 0 }, uMedidas: { value: new T.Vector3() }, uDentro: { value: 0 }, uPrata: { value: 0 }, uArco: { value: 0 } }
  const material = molhar(
    new T.MeshPhysicalMaterial({ roughness: 0.38, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 0.9 }),
    (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 lugar; varying vec3 vLugar;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLugar = lugar;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${CORES}`)
        .replace('#include <color_fragment>', 'vec3 escama = escamas();\ndiffuseColor.rgb = pintar(escama);\ndiffuseColor.a = mix(1.0, 0.22, uDentro);')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          float relevo = escama.x * 0.11 * uMedidas.z + 0.5 * macio(-0.9, 0.0, guelra()) * (1.0 - macio(0.0, 0.5, guelra())) * (1.0 - macio(0.72, 0.86, abs(vLugar.z)));
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(relevo) * r1 + dFdy(relevo) * r2));
          normal = normalize(normal + uArco * 0.3 * vec3(escama.z, fract(escama.z * 7.31) - 0.5, 0.0));
          vec3 arcoIris = 0.5 + 0.5 * cos(6.2832 * (dot(normal, vec3(1.1, 1.7, 0.6)) + 0.25 * escama.z + vec3(0.0, 0.33, 0.67)));
          diffuseColor.rgb = mix(diffuseColor.rgb, arcoIris * (0.35 + 0.65 * max(diffuseColor.g, 0.25)), 0.55 * uArco);`)
    },
  )
  return {
    material,
    pintar(p: Pintura, acabamento: Acabamento, f: FormaCorpo) {
      u.uPintura.value = NUMERO[p]
      const a = ACABAMENTOS[acabamento]
      material.metalness = a.metal ?? (p === 'lambari' ? 0.45 : 0.08)
      material.roughness = a.aspero
      material.clearcoat = a.verniz
      u.uPrata.value = a.prata
      u.uArco.value = a.arco
      const raio = (f.altura + f.largura) / 4
      u.uMedidas.value.set(f.comprimento, raio, Math.max(1.4, raio * 0.26))
    },
    /** 0 = pintada, 1 = translúcida. */
    porDentro(quanto: number) {
      u.uDentro.value = quanto
      const translucida = quanto > 0.001
      if (material.transparent !== translucida) {
        material.transparent = translucida
        material.depthWrite = !translucida
        material.needsUpdate = true
      }
    },
  }
}

/** Céu, linha d'água e água, num retângulo atrás de tudo. */
export function criarFundo() {
  const material = new T.ShaderMaterial({
    uniforms: { ...agua, ...cerco }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vTela; void main() { vTela = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vTela; uniform vec3 ceuAlto; uniform vec3 ceuBaixo;
      ${ONDA}${RIO}
      void main() {
        vec2 p = mix(uJanela.xy, uJanela.zw, vTela);
        float y = p.y - onda(p.x);
        vec3 ceu = mix(ceuBaixo, ceuAlto, clamp(p.y / max(uJanela.w, 1.0), 0.0, 1.0));
        float f = clamp(-y / max(-uJanela.y, 1.0), 0.0, 1.0);
        vec3 fluido = rio(p, -y);
        float raios = sin((p.x + p.y * 0.45) * 0.05 + uTempo * 0.25) * sin((p.x + p.y * 0.3) * 0.021 - uTempo * 0.17);
        fluido += raso * 0.135 * max(raios, 0.0) * exp(-f * 3.2) * smoothstep(0.0, 0.08, f);
        fluido += raso * 0.19 * exp(min(y, 0.0) / 2.2);
        vec3 c = mix(fluido, ceu, smoothstep(-0.5 * uPixel, 0.5 * uPixel, y));
        c = mix(c, linha, 0.95 * (1.0 - smoothstep(0.5 * uPixel, 1.5 * uPixel, abs(y))));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const malha = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  malha.frustumCulled = false
  malha.renderOrder = -10
  return malha
}

/** Contra o céu usa a cor do ambiente; contra a água é sempre claro. */
export const criarTraco = () => new T.ShaderMaterial({
  uniforms: { ...agua, traco: cerco.traco }, side: T.DoubleSide,
  vertexShader: 'varying vec3 vMundo; void main() { vMundo = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vMundo, 1.0); }',
  fragmentShader: `varying vec3 vMundo; uniform vec3 traco; ${ONDA} void main() { gl_FragColor = vec4(vMundo.y > onda(vMundo.x) ? traco : vec3(1.0, 0.965, 0.875), 1.0); }`,
})

/** O que o verniz reflete: céu em cima, água embaixo e duas janelas de luz, que à noite são só o luar. */
export function criarReflexo(gl: T.WebGLRenderer, a: Ambiente, noite: boolean): T.WebGLRenderTarget {
  const cor = (c: Cor) => ({ value: new T.Vector3(...c.map((v) => v ** 2.2)) })
  const ceu = new T.Mesh(
    new T.SphereGeometry(50, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide, uniforms: { alto: cor(a.ceuAlto), baixo: cor(a.ceuBaixo), rio: cor(a.meio) },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform vec3 alto; uniform vec3 baixo; uniform vec3 rio;
        void main() {
          float y = normalize(vDir).y;
          vec3 ceu = mix(baixo, alto, smoothstep(0.0, 0.9, y));
          gl_FragColor = vec4(mix(rio, ceu, smoothstep(-0.12, 0.06, y)), 1.0);
        }`,
    }),
  )
  const luz = new T.MeshBasicMaterial({ color: noite ? new T.Color(0.25, 0.32, 0.42) : new T.Color(9, 8.7, 8), side: T.DoubleSide })
  const janelas = [[-14, 24, 18, 16, 7], [22, 16, 16, 5, 14]].map(([x, y, z, l, a]) => {
    const j = new T.Mesh(new T.PlaneGeometry(l, a), luz)
    j.position.set(x, y, z)
    j.lookAt(0, 0, 0)
    return j
  })
  const cena = new T.Scene().add(ceu, ...janelas)
  const gerador = new T.PMREMGenerator(gl)
  const alvo = gerador.fromScene(cena, 0.02)
  gerador.dispose()
  luz.dispose()
  for (const m of [ceu, ...janelas]) { m.geometry.dispose(); (m.material as T.Material).dispose() }
  return alvo
}
