// Each vertex samples one cell of the photo. The same index gives it a place
// on a spherical spiral, so unfolding the sphere reconstructs the exact frame.
const vertex = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec2 grid, viewport, frame;
uniform float seconds, fold;
out vec3 pigment;

void main() {
  float i = float(gl_VertexID);
  vec2 cell = vec2(mod(i, grid.x), floor(i / grid.x));
  vec2 uv = (cell + 0.5) / grid;
  vec2 flatPosition = (uv - .5) * frame;
  float latitude = 2. * (i + .5) / (grid.x * grid.y) - 1.;
  float ring = sqrt(max(0., 1. - latitude * latitude));
  float phase = i * 2.39996323;
  float angle = phase + .47 * seconds;
  vec3 ball = vec3(ring * cos(angle), latitude, ring * sin(angle));
  ball.yz = mat2(.94, -.342, .342, .94) * ball.yz;
  // Independent drifting grains soften the silhouette and break up the spiral.
  float seed = fract(sin(i * .731) * 4387.57);
  float t = seconds * (1. + seed);
  ball.xy += .038 * vec2(sin(t + phase * 1.7), cos(t * 1.3 + phase * 2.3));
  float radius = min(viewport.x * .395, viewport.y * .385);
  vec2 position = mix(flatPosition, ball.xy * radius, fold);
  gl_Position = vec4(position * vec2(2., -2.) / viewport, -.85 * ball.z * fold, 1.);
  float pitch = frame.x / grid.x;
  float grain = radius * 1.72 / sqrt(grid.x * grid.y);
  gl_PointSize = max(1., mix(pitch + .6, grain * (1. + .28 * ball.z), fold));
  pigment = textureLod(photo, uv, 0.).rgb * (1. + fold * (.34 * ball.z + .05));
}`

const fragment = `#version 300 es
precision highp float;
in vec3 pigment;
out vec4 pixel;
void main() {
  pixel = vec4(pigment, 1.);
}`

export function particleRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false })
  if (!gl) return null
  const pipeline = gl.createProgram()
  if (!pipeline) return null
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) {
      gl.deleteProgram(pipeline)
      return null
    }
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(pipeline, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(pipeline)
  if (!gl.getProgramParameter(pipeline, gl.LINK_STATUS)) {
    gl.deleteProgram(pipeline)
    return null
  }
  gl.useProgram(pipeline)
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(16 / 255, 16 / 255, 15 / 255, 1)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  const location = (name: string) => gl.getUniformLocation(pipeline, name)
  const grid = location('grid')
  const viewport = location('viewport')
  const frame = location('frame')
  const fold = location('fold')
  const seconds = location('seconds')
  let count = 0

  return {
    prepare(image: HTMLImageElement) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
    },
    resize(width: number, height: number) {
      const density = Math.min(devicePixelRatio, 2)
      canvas.width = Math.round(canvas.clientWidth * density)
      canvas.height = Math.round(canvas.clientHeight * density)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(viewport, canvas.width, canvas.height)
      gl.uniform2f(frame, width * density, height * density)
      const pitch = Math.max(2.6, Math.sqrt((width * height) / 34000))
      const columns = Math.max(1, Math.round(width / pitch))
      const rows = Math.max(1, Math.round(height / pitch))
      count = columns * rows
      gl.uniform2f(grid, columns, rows)
    },
    draw(amount: number, time: number) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform1f(seconds, time)
      gl.uniform1f(fold, amount)
      gl.drawArrays(gl.POINTS, 0, count)
    },
    dispose() {
      gl.deleteTexture(texture)
      gl.deleteProgram(pipeline)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
