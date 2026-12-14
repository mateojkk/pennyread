import { useEffect, useRef, useState } from 'react';

const VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261204_012027_448324b2-f1f7-48a8-8981-0699adc017d7.mp4';
const STILL_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_011841_525d6bab-30c3-4351-8bc6-64494d1c6e19.png&w=1600&q=88';

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uMix;

vec4 keyBlue(vec4 c) {
  float m = max(c.r, c.g);
  float d = c.b - m;
  float alpha = 1.0 - smoothstep(0.05, 0.26, d);
  float b = min(c.b, m + 0.02);
  return vec4(c.r * alpha, c.g * alpha, b * alpha, alpha);
}

void main() {
  vec4 a = keyBlue(texture2D(uTexA, vUv));
  vec4 b = keyBlue(texture2D(uTexB, vUv));
  gl_FragColor = mix(a, b, uMix);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createTexture(gl: WebGLRenderingContext, source: TexImageSource): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return tex;
}

export function GrassHillsCanvas({
  pointerNorm,
}: {
  pointerNorm: React.MutableRefObject<{ x: number; y: number; active: boolean }>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    });
    if (!gl) {
      setFallback(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      setFallback(true);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      setFallback(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFallback(true);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTexA = gl.getUniformLocation(prog, 'uTexA');
    const uTexB = gl.getUniformLocation(prog, 'uTexB');
    const uMix = gl.getUniformLocation(prog, 'uMix');
    gl.uniform1i(uTexA, 0);
    gl.uniform1i(uTexB, 1);

    let destroyed = false;
    let stillTex: WebGLTexture | null = null;
    const frameTextures: WebGLTexture[] = [];

    const drawPair = (texA: WebGLTexture, texB: WebGLTexture, mixVal: number) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texB);
      gl.uniform1f(uMix, mixVal);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const stillImg = new Image();
    stillImg.crossOrigin = 'anonymous';
    stillImg.onload = () => {
      if (destroyed) return;
      stillTex = createTexture(gl, stillImg);
      if (stillTex && frameTextures.length === 0) {
        drawPair(stillTex, stillTex, 0);
      }
    };
    stillImg.src = STILL_URL;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let video: HTMLVideoElement | null = null;
    if (!reducedMotion) {
      video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = VIDEO_URL;

      const offscreen = document.createElement('canvas');
      offscreen.width = 1440;
      offscreen.height = 617;
      const octx = offscreen.getContext('2d');
      let lastCaptureTime = -1;
      const maxFrames = 42;

      const captureFrame = () => {
        if (destroyed || !video || !octx) return;
        if (video.readyState >= 2 && video.currentTime - lastCaptureTime >= 0.118) {
          lastCaptureTime = video.currentTime;
          octx.drawImage(video, 0, 0, offscreen.width, offscreen.height);
          const t = createTexture(gl, offscreen);
          if (t) frameTextures.push(t);
        }
        if (!video.ended && frameTextures.length < maxFrames) {
          if ('requestVideoFrameCallback' in video) {
            (video as HTMLVideoElement & { requestVideoFrameCallback: (cb: () => void) => void }).requestVideoFrameCallback(captureFrame);
          } else {
            window.setTimeout(captureFrame, 110);
          }
        }
      };

      video.addEventListener('loadeddata', () => {
        if (destroyed || !video) return;
        video
          .play()
          .then(() => {
            captureFrame();
          })
          .catch(() => {
            // Keep still texture if autoplay is restricted
          });
      });
    }

    let smoothPos = 0.5;
    let smoothPx = 0;
    let smoothPy = 0;
    let rafId = 0;

    const render = (nowMs: number) => {
      if (destroyed) return;
      const tSec = nowMs * 0.001;
      const idleSway = Math.sin(tSec * 0.72) * 0.055 + Math.sin(tSec * 1.18 + 1.2) * 0.035;
      const target = pointerNorm.current.active
        ? Math.min(1, Math.max(0, pointerNorm.current.x + idleSway * 0.45))
        : Math.min(1, Math.max(0, 0.5 + idleSway));

      smoothPos += (target - smoothPos) * 0.075;

      const targetPx = (pointerNorm.current.x - 0.5) * -12;
      const targetPy = (pointerNorm.current.y - 0.5) * -5;
      smoothPx += (targetPx - smoothPx) * 0.08;
      smoothPy += (targetPy - smoothPy) * 0.08;

      if (!reducedMotion) {
        canvas.style.transform = `translate3d(${smoothPx.toFixed(2)}px, ${smoothPy.toFixed(2)}px, 0)`;
      }

      if (frameTextures.length >= 2 && !reducedMotion) {
        const scaled = smoothPos * (frameTextures.length - 1);
        const i0 = Math.floor(scaled);
        const i1 = Math.min(frameTextures.length - 1, i0 + 1);
        const frac = scaled - i0;
        drawPair(frameTextures[i0], frameTextures[i1], frac);
      } else if (stillTex) {
        drawPair(stillTex, stillTex, 0);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      destroyed = true;
      window.cancelAnimationFrame(rafId);
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
      if (stillTex) gl.deleteTexture(stillTex);
      frameTextures.forEach((t) => gl.deleteTexture(t));
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [pointerNorm]);

  if (fallback) {
    return <div className="glp-grass-fallback" aria-hidden="true" />;
  }

  return (
    <canvas
      ref={canvasRef}
      width={1440}
      height={617}
      className="glp-grass-canvas"
      aria-hidden="true"
    />
  );
}
