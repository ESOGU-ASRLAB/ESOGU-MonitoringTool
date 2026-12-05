import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

const BLUR_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BLUR_FRAGMENT = `
  uniform sampler2D tSource;
  uniform vec2 uStep;
  varying vec2 vUv;

  vec3 safeSample(vec2 uv) {
    vec3 c = texture2D(tSource, clamp(uv, vec2(0.002), vec2(0.998))).rgb;
    return (dot(c, c) >= 0.0 && dot(c, c) < 1e6) ? c : vec3(0.0);
  }

  void main() {
    vec3 sum = safeSample(vUv) * 0.227027;
    sum += (safeSample(vUv + uStep * 1.384615) + safeSample(vUv - uStep * 1.384615)) * 0.316216;
    sum += (safeSample(vUv + uStep * 3.230769) + safeSample(vUv - uStep * 3.230769)) * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0,
);

const FLOOR_NORMAL = new THREE.Vector3(0, 1, 0);

/**
 * Renders a mirrored, blurred HDR view of the hall from the concrete floor plane
 * for physically-based Fresnel specular reflections in High/Ultra/Photorealistic.
 */
export function useHallPlanarReflection(meshRef, { enabled = false, resolution = 512, every = 2, strength = 0.72 } = {}) {
  const gl = useThree((state) => state.gl);
  const frame = useRef(0);
  const hasRendered = useRef(false);

  const uniforms = useMemo(() => ({
    tPlanarSharp: { value: null },
    tPlanarBlur: { value: null },
    planarMatrix: { value: new THREE.Matrix4() },
    planarStrength: { value: 0 },
  }), []);

  const scratch = useMemo(() => ({
    reflectorPos: new THREE.Vector3(),
    eye: new THREE.Vector3(),
    lookAt: new THREE.Vector3(),
    viewDir: new THREE.Vector3(),
    up: new THREE.Vector3(),
    rot: new THREE.Matrix4(),
    plane: new THREE.Plane(),
    clip: new THREE.Vector4(),
    q: new THREE.Vector4(),
    mirrorCam: new THREE.PerspectiveCamera(),
    blurCam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    blurScene: new THREE.Scene(),
    blurGeo: new THREE.PlaneGeometry(2, 2),
    blurMat: new THREE.ShaderMaterial({
      vertexShader: BLUR_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
      uniforms: { tSource: { value: null }, uStep: { value: new THREE.Vector2() } },
      depthTest: false,
      depthWrite: false,
    }),
  }), []);

  useEffect(() => {
    const quad = new THREE.Mesh(scratch.blurGeo, scratch.blurMat);
    quad.frustumCulled = false;
    scratch.blurScene.add(quad);
    return () => {
      scratch.blurScene.remove(quad);
      scratch.blurGeo.dispose();
      scratch.blurMat.dispose();
    };
  }, [scratch]);

  const targets = useMemo(() => {
    if (!enabled || resolution <= 0) return null;
    const hasHalfFloat = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
    const type = hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type, depthBuffer: false, stencilBuffer: false };
    const sharp = new THREE.WebGLRenderTarget(resolution, resolution, { ...opts, depthBuffer: true });
    const temp = new THREE.WebGLRenderTarget(resolution, resolution, opts);
    const blurred = new THREE.WebGLRenderTarget(resolution, resolution, opts);
    return { sharp, temp, blurred };
  }, [gl, enabled, resolution]);

  useEffect(() => {
    hasRendered.current = false;
    frame.current = 0;
    uniforms.tPlanarSharp.value = targets?.sharp.texture ?? null;
    uniforms.tPlanarBlur.value = targets?.blurred.texture ?? null;
    uniforms.planarStrength.value = 0;
    return () => {
      uniforms.tPlanarSharp.value = null;
      uniforms.tPlanarBlur.value = null;
      uniforms.planarStrength.value = 0;
      targets?.sharp.dispose();
      targets?.temp.dispose();
      targets?.blurred.dispose();
    };
  }, [targets, uniforms]);

  useFrame(({ gl: renderer, scene, camera }) => {
    const floor = meshRef.current;
    if (!enabled || !targets || !floor || renderer.xr.isPresenting || !camera.isPerspectiveCamera) {
      uniforms.planarStrength.value = 0;
      return;
    }

    frame.current += 1;
    if (hasRendered.current && frame.current % every !== 0) return;

    const s = scratch;
    s.reflectorPos.setFromMatrixPosition(floor.matrixWorld);
    s.eye.setFromMatrixPosition(camera.matrixWorld);
    if (s.eye.y <= s.reflectorPos.y + 0.02) {
      uniforms.planarStrength.value = 0;
      return;
    }

    // Mirror camera position, look target, and up vector across the horizontal floor plane y = reflectorPos.y.
    const planeY = s.reflectorPos.y;
    s.mirrorCam.position.set(s.eye.x, 2 * planeY - s.eye.y, s.eye.z);
    s.rot.extractRotation(camera.matrixWorld);
    s.lookAt.set(0, 0, -1).applyMatrix4(s.rot).add(s.eye);
    s.lookAt.y = 2 * planeY - s.lookAt.y;
    s.up.set(0, 1, 0).applyMatrix4(s.rot);
    s.up.y = -s.up.y;
    s.mirrorCam.up.copy(s.up);
    s.mirrorCam.lookAt(s.lookAt);
    s.mirrorCam.near = camera.near;
    s.mirrorCam.far = camera.far;
    s.mirrorCam.fov = camera.fov;
    s.mirrorCam.aspect = camera.aspect;
    s.mirrorCam.updateMatrixWorld();
    s.mirrorCam.projectionMatrix.copy(camera.projectionMatrix);

    // Oblique near-clip plane slightly above floor decals/markings so overlays never bleed into reflections.
    s.plane.setFromNormalAndCoplanarPoint(FLOOR_NORMAL, s.viewDir.set(s.reflectorPos.x, planeY + 0.024, s.reflectorPos.z));
    s.plane.applyMatrix4(s.mirrorCam.matrixWorldInverse);
    s.clip.set(s.plane.normal.x, s.plane.normal.y, s.plane.normal.z, s.plane.constant);
    const p = s.mirrorCam.projectionMatrix.elements;
    s.q.set((Math.sign(s.clip.x) + p[8]) / p[0], (Math.sign(s.clip.y) + p[9]) / p[5], -1.0, (1.0 + p[10]) / p[14]);
    s.clip.multiplyScalar(2.0 / s.clip.dot(s.q));
    p[2] = s.clip.x;
    p[6] = s.clip.y;
    p[10] = s.clip.z + 1.0;
    p[14] = s.clip.w;

    // World-space projective lookup matrix for the mirrored texture.
    uniforms.planarMatrix.value
      .copy(BIAS_MATRIX)
      .multiply(s.mirrorCam.projectionMatrix)
      .multiply(s.mirrorCam.matrixWorldInverse);

    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadowEnabled = renderer.shadowMap.enabled;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevVisible = floor.visible;

    try {
      floor.visible = false;
      renderer.xr.enabled = false;
      renderer.shadowMap.enabled = false;
      renderer.shadowMap.autoUpdate = false;

      renderer.setRenderTarget(targets.sharp);
      renderer.state.buffers.depth.setMask(true);
      renderer.clear(true, true, false);
      renderer.render(scene, s.mirrorCam);

      // Two-pass separable Gaussian blur for realistic rough-concrete reflection diffusion.
      const invRes = 1 / resolution;
      s.blurMat.uniforms.tSource.value = targets.sharp.texture;
      s.blurMat.uniforms.uStep.value.set(invRes * 1.45, 0);
      renderer.setRenderTarget(targets.temp);
      renderer.render(s.blurScene, s.blurCam);

      s.blurMat.uniforms.tSource.value = targets.temp.texture;
      s.blurMat.uniforms.uStep.value.set(0, invRes * 2.0);
      renderer.setRenderTarget(targets.blurred);
      renderer.render(s.blurScene, s.blurCam);

      hasRendered.current = true;
      uniforms.planarStrength.value = strength;
    } finally {
      floor.visible = prevVisible;
      renderer.xr.enabled = prevXr;
      renderer.shadowMap.enabled = prevShadowEnabled;
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.setRenderTarget(prevTarget);
    }
  });

  return uniforms;
}

export function applyHallPlanarReflection(shader, uniforms) {
  shader.uniforms.tPlanarSharp = uniforms.tPlanarSharp;
  shader.uniforms.tPlanarBlur = uniforms.tPlanarBlur;
  shader.uniforms.planarMatrix = uniforms.planarMatrix;
  shader.uniforms.planarStrength = uniforms.planarStrength;

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      uniform mat4 planarMatrix;
      varying vec4 vPlanarUv;`)
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vPlanarUv = planarMatrix * (modelMatrix * vec4(transformed, 1.0));`);

  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform sampler2D tPlanarSharp;
      uniform sampler2D tPlanarBlur;
      uniform float planarStrength;
      varying vec4 vPlanarUv;`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (planarStrength > 0.001 && vPlanarUv.w > 0.001) {
        vec2 planarCoord = vPlanarUv.xy / vPlanarUv.w;
        vec2 normalPerturb = (geometryNormal.xy - normalize(vNormal).xy) * 0.018;
        vec2 planarUv = clamp(planarCoord + normalPerturb, vec2(0.002), vec2(0.998));
        vec3 sharpSample = texture2D(tPlanarSharp, planarUv).rgb;
        vec3 blurSample = texture2D(tPlanarBlur, planarUv).rgb;
        float floorGloss = clamp(1.0 - material.roughness, 0.0, 1.0);
        vec3 planarColor = mix(blurSample, sharpSample, smoothstep(0.18, 0.72, floorGloss) * 0.74);
        if (!(dot(planarColor, planarColor) >= 0.0 && dot(planarColor, planarColor) < 1e6)) planarColor = vec3(0.0);
        float floorNdotV = clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
        float sealerFresnel = 0.055 + 0.44 * pow(1.0 - floorNdotV, 2.8);
        float glossMask = smoothstep(0.08, 0.62, floorGloss);
        float planarAlpha = clamp(planarStrength * glossMask * sealerFresnel, 0.0, 0.56);
        reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, planarColor * (0.95 + 0.35 * (1.0 - floorNdotV)), planarAlpha);
        reflectedLight.indirectDiffuse *= 1.0 - 0.30 * planarAlpha;
      }`);
}
