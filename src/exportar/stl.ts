/** STL binário: 80 bytes livres, quantos triângulos, e 50 bytes para cada um. Vértices em mm. */
export function escreverStl(posicoes: Float32Array, indices: Uint32Array): ArrayBuffer {
  const total = indices.length / 3
  const v = new DataView(new ArrayBuffer(84 + 50 * total))
  v.setUint32(80, total, true)
  for (let t = 0; t < total; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => posicoes.subarray(3 * indices[3 * t + k], 3 * indices[3 * t + k] + 3))
    const [p, q] = [b, c].map((x) => [x[0] - a[0], x[1] - a[1], x[2] - a[2]])
    const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    const tamanho = Math.hypot(...n) || 1
    ;[...n.map((x) => x / tamanho), ...a, ...b, ...c].forEach((x, i) => v.setFloat32(84 + 50 * t + 4 * i, x, true))
  }
  return v.buffer
}
