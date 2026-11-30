import { createRequire } from 'node:module';

// Run just the authored vertex function on approved display vertices. The
// scratch context has no scene, transport, telemetry or navigation.
export async function openChainShader({ hardware = false } = {}) {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.PLATFORM_PLAYWRIGHT || '../../client/node_modules/playwright');
  const browser = await chromium.launch({
    headless: !hardware,
    executablePath: process.env.PLATFORM_BROWSER,
    args: hardware ? ['--use-angle=d3d11'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    await page.goto('about:blank');
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) throw new Error('WebGL2 required for transform feedback');
      window.foldGl = gl;
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    });
    if (hardware ? !/d3d11/i.test(renderer) || /swiftshader|basic render driver/i.test(renderer) : !/swiftshader/i.test(renderer)) {
      throw new Error('Unexpected renderer for the authored fold comparison: ' + renderer);
    }
    async function prepare(source, positions) {
      await page.evaluate(({ source, positions }) => {
        const gl = window.foldGl;
        if (window.foldState) {
          gl.deleteBuffer(window.foldState.input);
          gl.deleteBuffer(window.foldState.output);
          gl.deleteProgram(window.foldState.program);
        }
        function compile(type, input) {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, input);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
          return shader;
        }
        const vertex = compile(gl.VERTEX_SHADER, '#version 300 es\nprecision highp float;\n'
          + 'layout(location=0) in vec3 position; out vec3 folded;\n' + source
          + '\nvoid main(){ folded=foldGantryChain(position); gl_Position=vec4(folded,1.0); }');
        const fragment = compile(gl.FRAGMENT_SHADER,
          '#version 300 es\nprecision highp float; out vec4 color; void main(){ color=vec4(0.0); }');
        const program = gl.createProgram();
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.transformFeedbackVaryings(program, ['folded'], gl.INTERLEAVED_ATTRIBS);
        gl.linkProgram(program);
        gl.deleteShader(vertex);
        gl.deleteShader(fragment);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        const input = gl.createBuffer(), output = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, input);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, output);
        gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, positions.length * 4, gl.STREAM_READ);
        window.foldState = { program, input, output, length: positions.length };
      }, { source, positions: Array.from(positions) });
    }
    const evaluate = (uniforms) => page.evaluate((uniforms) => {
      const gl = window.foldGl;
      const { program, output, length } = window.foldState;
      for (const [name, value] of Object.entries(uniforms)) {
        const location = gl.getUniformLocation(program, name);
        if (location === null) throw new Error('Missing runtime uniform ' + name);
        if (Array.isArray(value)) gl.uniform3fv(location, value);
        else gl.uniform1f(location, value);
      }
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, output);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, length / 3);
      gl.endTransformFeedback();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, output);
      const results = new Float32Array(length);
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, results);
      if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL transform feedback failed');
      return Array.from(results);
    }, uniforms);
    return { renderer, prepare, evaluate, close: () => browser.close() };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
