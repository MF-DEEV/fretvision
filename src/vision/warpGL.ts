// Rectifies the neck on the GPU: one draw call per homography, then a small readback
import { CANON, CH, CW, mul, type Canon, type Warp } from './refine'
import type { Homography } from '../geometry/fretboard'

const VERT = `#version 300 es
in vec2 pos;
void main() { gl_Position = vec4(pos, 0.0, 1.0); }`

// gl_FragCoord.y - 0.5 is the canonical row, so readPixels rows come out top to bottom
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D img;
uniform mat3 M;
uniform vec2 size;
out vec4 o;
void main() {
  vec3 p = M * vec3(gl_FragCoord.xy - 0.5, 1.0);
  vec2 xy = p.xy / p.z;
  bool inside = xy.x >= 0.0 && xy.y >= 0.0 && xy.x <= size.x - 1.0 && xy.y <= size.y - 1.0;
  o = vec4(texture(img, (xy + 0.5) / size).rgb, inside ? 1.0 : 0.0);
}`

export type GLWarp = {
  // upload the current frame once, then warp it as often as needed
  upload: (source: TexImageSource, width: number, height: number) => void
  warp: Warp
  dispose: () => void
}

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(s) ?? 'shader error')
  return s
}

export function createGLWarp(): GLWarp {
  const canvas = new OffscreenCanvas(CW, CH)
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    preserveDrawingBuffer: true,
  })
  if (!gl) throw new Error('WebGL2 unavailable')
  const prog = gl.createProgram()!
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(prog) ?? 'link error')
  gl.useProgram(prog)

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  )
  const loc = gl.getAttribLocation(prog, 'pos')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.viewport(0, 0, CW, CH)

  const uM = gl.getUniformLocation(prog, 'M')
  const uSize = gl.getUniformLocation(prog, 'size')
  const px = new Uint8Array(CW * CH * 4)

  return {
    upload(source, width, height) {
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source,
      )
      gl.uniform2f(uSize, width, height)
    },
    warp(h: Homography): Canon {
      const m = mul(h, CANON) // canonical px -> image px
      gl.uniformMatrix3fv(uM, true, new Float32Array(m))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.readPixels(0, 0, CW, CH, gl.RGBA, gl.UNSIGNED_BYTE, px)
      const gray = new Float32Array(CW * CH)
      const rgb = new Uint8Array(CW * CH * 3)
      const valid = new Uint8Array(CW * CH)
      for (let i = 0; i < CW * CH; i++) {
        const r = px[i * 4]
        const g = px[i * 4 + 1]
        const b = px[i * 4 + 2]
        rgb[i * 3] = r
        rgb[i * 3 + 1] = g
        rgb[i * 3 + 2] = b
        gray[i] = 0.299 * r + 0.587 * g + 0.114 * b
        valid[i] = px[i * 4 + 3] > 127 ? 1 : 0
      }
      return { gray, rgb, valid }
    },
    dispose() {
      gl.deleteTexture(tex)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    },
  }
}
