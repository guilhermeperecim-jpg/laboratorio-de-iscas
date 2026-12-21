import * as T from 'three'
import type { FormaCorpo } from '../../forma/malha.ts'
import type { Pintura } from '../../projeto/formato.ts'

/** Valores divididos por todos os materiais que tocam a água. */
export const agua = { uTempo: { value: 0 }, uOnda: { value: 0 }, uPixel: { value: 1 } }

/** Altura da superfície em x (mm). `uOnda` vai de 0, água parada, a 1. */
export const ONDA = /* glsl */ `
uniform float uTempo; uniform float uOnda; uniform float uPixel;
float onda(float x) {
  float longa = 0.7 * sin(x * 0.055 + uTempo * 2.0) + 0.35 * sin(x * 0.13 - uTempo * 3.1);
  float anel = 1.5 * exp(-abs(x) * 0.011) * cos(abs(x) * 0.13 - uTempo * 7.0);
  return uOnda * (longa + anel);
}`

/** Escurece e amarela o que está debaixo d'água e desenha a linha da superfície por cima da isca. */
export function molhar<M extends T.Material>(material: M, mais?: (s: T.WebGLProgramParametersWithUniforms) => void): M {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, agua)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMundo;\n${ONDA}`)
      .replace('#include <colorspace_fragment>', /* glsl */ `#include <colorspace_fragment>
        float fundura = onda(vMundo.x) - vMundo.y;
        float dentro = smoothstep(-0.5 * uPixel, 0.5 * uPixel, fundura);
        vec3 molhada = mix(gl_FragColor.rgb * vec3(1.0, 0.86, 0.62), vec3(0.42, 0.24, 0.09), clamp(0.08 + fundura * 0.0035, 0.0, 0.42));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, molhada, dentro);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.98, 0.91), 0.85 * (1.0 - smoothstep(0.5 * uPixel, 1.5 * uPixel, abs(fundura))));`)
    mais?.(s)
  }
  // Sem isto, o Three.js reaproveita o programa de outro material: o texto da função é o mesmo.
  material.customProgramCacheKey = () => (mais ? 'pele' : 'molhado')
  return material
}

const NUMERO: Record<Pintura, number> = { tucunare: 0, lambari: 1, osso: 2 }

const CORES = /* glsl */ `
varying vec3 vLugar;
uniform float uPintura; uniform vec3 uMedidas; uniform float uDentro;
vec3 cor(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
float macio(float a, float b, float x) { return smoothstep(a, b, x); }
float arco() { return atan(vLugar.z, abs(vLugar.y)); }
const float GUELRA = 0.205;
/** Distância (mm) até a dobra da guelra; positiva para trás. */
float guelra() { return (vLugar.x - GUELRA + 0.055 * vLugar.z * vLugar.z) * uMedidas.x; }

/** x: relevo; y: contorno. Escamas em fileiras alternadas, com a borda virada para a cauda. */
vec2 escamas() {
  vec2 p = vec2(vLugar.x * uMedidas.x, arco() * uMedidas.y) / uMedidas.z;
  float nitidez = 1.0 - macio(0.18, 0.5, max(fwidth(p.x), fwidth(p.y)));
  float coluna = floor(p.x);
  float x = p.x - coluna;
  float y = fract(p.y + 0.5 * mod(coluna, 2.0)) - 0.5;
  float frente = length(vec2(x, y));
  float outra = fract(p.y + 0.5 * mod(coluna + 1.0, 2.0)) - 0.5;
  float d = frente < 0.72 ? frente : length(vec2(x - 1.0, outra));
  float onde = nitidez * macio(0.5, 4.0, guelra()) * (1.0 - macio(0.9, 0.97, vLugar.x));
  return vec2(d, macio(0.52, 0.7, d)) * onde;
}

vec3 pintar(vec2 escama) {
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
  c *= 1.0 - 0.22 * escama.y;
  c *= 1.0 - 0.5 * (1.0 - macio(0.0, 0.7, abs(g))) * (1.0 - macio(0.72, 0.86, abs(v)));
  float boca = abs(v + 0.12 + u * 1.6) * uMedidas.y;
  return c * (1.0 - 0.55 * (1.0 - macio(0.15, 0.45, boca)) * (1.0 - macio(0.035, 0.055, u)));
}`

/** Tinta com escamas e verniz, calculada na placa de vídeo: fica nítida em qualquer tamanho. */
export function criarPele() {
  const u = { uPintura: { value: 0 }, uMedidas: { value: new T.Vector3() }, uDentro: { value: 0 } }
  const material = molhar(
    new T.MeshPhysicalMaterial({ roughness: 0.38, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 0.9 }),
    (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 lugar; varying vec3 vLugar;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLugar = lugar;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${CORES}`)
        .replace('#include <color_fragment>', 'vec2 escama = escamas();\ndiffuseColor.rgb = pintar(escama);\ndiffuseColor.a = mix(1.0, 0.22, uDentro);')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          float relevo = escama.x * 0.11 * uMedidas.z + 0.5 * macio(-0.9, 0.0, guelra()) * (1.0 - macio(0.0, 0.5, guelra())) * (1.0 - macio(0.72, 0.86, abs(vLugar.z)));
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(relevo) * r1 + dFdy(relevo) * r2));`)
    },
  )
  return {
    material,
    pintar(p: Pintura, f: FormaCorpo) {
      u.uPintura.value = NUMERO[p]
      material.metalness = p === 'lambari' ? 0.45 : 0.08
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
  const uniforms = { ...agua, uJanela: { value: new T.Vector4() } }
  const material = new T.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vTela; void main() { vTela = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vTela; uniform vec4 uJanela;
      ${ONDA}
      void main() {
        vec2 p = mix(uJanela.xy, uJanela.zw, vTela);
        float y = p.y - onda(p.x);
        vec3 ceu = mix(vec3(0.945, 0.965, 0.965), vec3(0.815, 0.875, 0.91), clamp(p.y / max(uJanela.w, 1.0), 0.0, 1.0));
        float f = clamp(-y / max(-uJanela.y, 1.0), 0.0, 1.0);
        vec3 rio = mix(vec3(0.765, 0.55, 0.24), vec3(0.51, 0.31, 0.115), smoothstep(0.0, 0.42, f));
        rio = mix(rio, vec3(0.2, 0.095, 0.035), smoothstep(0.35, 1.0, f));
        float raios = sin((p.x + p.y * 0.45) * 0.05 + uTempo * 0.25) * sin((p.x + p.y * 0.3) * 0.021 - uTempo * 0.17);
        rio += vec3(0.10, 0.075, 0.035) * max(raios, 0.0) * exp(-f * 3.2) * smoothstep(0.0, 0.08, f);
        rio += vec3(0.14, 0.11, 0.06) * exp(min(y, 0.0) / 2.2);
        vec3 c = mix(rio, ceu, smoothstep(-0.5 * uPixel, 0.5 * uPixel, y));
        c = mix(c, vec3(1.0, 0.98, 0.91), 0.95 * (1.0 - smoothstep(0.5 * uPixel, 1.5 * uPixel, abs(y))));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const malha = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  malha.frustumCulled = false
  malha.renderOrder = -10
  return { malha, janela: uniforms.uJanela.value }
}

/** Escuro contra o céu, claro contra a água. */
export const criarTraco = () => new T.ShaderMaterial({
  uniforms: agua, side: T.DoubleSide,
  vertexShader: 'varying vec3 vMundo; void main() { vMundo = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vMundo, 1.0); }',
  fragmentShader: `varying vec3 vMundo; ${ONDA} void main() { gl_FragColor = vec4(vMundo.y > onda(vMundo.x) ? vec3(0.086, 0.149, 0.18) : vec3(1.0, 0.965, 0.875), 1.0); }`,
})

/** O que o verniz reflete: céu claro em cima, rio embaixo e duas janelas de luz. */
export function criarReflexo(gl: T.WebGLRenderer): T.WebGLRenderTarget {
  const ceu = new T.Mesh(
    new T.SphereGeometry(50, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          float y = normalize(vDir).y;
          vec3 alto = mix(vec3(0.75, 0.82, 0.86), vec3(0.5, 0.66, 0.8), smoothstep(0.0, 0.9, y));
          gl_FragColor = vec4(mix(vec3(0.22, 0.12, 0.045), alto, smoothstep(-0.12, 0.06, y)), 1.0);
        }`,
    }),
  )
  const luz = new T.MeshBasicMaterial({ color: new T.Color(9, 8.7, 8), side: T.DoubleSide })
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
