import React, { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useLoader, useStore, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader';
import { BrightnessContrast, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, BloomEffect, Effect, ToneMappingMode } from 'postprocessing';
import { ARCHITECTURE, LIGHTING, RENDER_FINISH } from './scenePalette';
import { applyHallFloorFinish, createConcreteNormalMap, createHallFloorFinish, HALL_FLOOR } from './hallFloorFinish';
import { applyBakedOcclusion, floorLightmapUV, hallLightmapUrl } from './hallLightmap';
import { applyHallProbe, useHallReflectionProbe } from './hallReflectionProbe';
import { applyHallPlanarReflection, useHallPlanarReflection } from './hallPlanarReflection';
import { useRealism } from './realismContext';

const BASE = process.env.PUBLIC_URL + '/assets/realism';

// The same photographed industrial interior supplies indirect light to desktop and XR.
export function HallEnvironment({ intensity = LIGHTING.environment }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const hdr = useLoader(RGBELoader, `${BASE}/machine_shop_02_1k.hdr`);
  const strength = useRef(intensity);
  strength.current = intensity;

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const environment = pmrem.fromEquirectangular(hdr);
    const previousRotation = scene.environmentRotation.clone();
    scene.environment = environment.texture;
    scene.environmentIntensity = strength.current;
    scene.environmentRotation.y = LIGHTING.environmentYaw;
    return () => {
      scene.environment = null;
      scene.environmentIntensity = 1;
      scene.environmentRotation.copy(previousRotation);
      environment.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, hdr]);
  useEffect(() => { scene.environmentIntensity = intensity; }, [scene, intensity]);

  return null;
}

export function HallFloor({ reflectionSize = 256, reflectionReady = true, planarReflection = false, planarResolution = 512, planarEvery = 2, anisotropyLimit = Infinity, compactTextures = false }) {
  const surfaceSuffix = compactTextures ? '-512' : '';
  const [albedo, surface, lightmap] = useLoader(THREE.TextureLoader, [
    `${BASE}/hall-concrete-albedo.webp`, `${BASE}/hall-concrete-surface${surfaceSuffix}.webp`, hallLightmapUrl(compactTextures),
  ]);
  const anisotropy = useThree(({ gl }) => Math.min(anisotropyLimit, gl.capabilities.getMaxAnisotropy()));
  const finish = useMemo(createHallFloorFinish, []);
  const normal = useMemo(() => createConcreteNormalMap(surface), [surface]);
  const meshRef = useRef(null);
  const material = useRef(null);
  const desktop = useRealism();
  const localReflection = desktop && reflectionSize > 0;
  const planarActive = desktop && planarReflection && reflectionReady && planarResolution > 0;
  const openness = useHallReflectionProbe(material, localReflection && reflectionReady, reflectionSize);
  const planarUniforms = useHallPlanarReflection(meshRef, {
    enabled: planarActive,
    resolution: planarResolution,
    every: planarEvery,
    strength: 0.84,
  });
  const finishShader = useMemo(() => (shader) => {
    applyHallFloorFinish(shader);
    applyBakedOcclusion(shader);
    if (localReflection) applyHallProbe(shader, openness, RENDER_FINISH.floor.probeIntensity);
    if (planarReflection && desktop) applyHallPlanarReflection(shader, planarUniforms);
  }, [desktop, localReflection, openness, planarReflection, planarUniforms]);
  useLayoutEffect(() => {
    if (material.current) material.current.needsUpdate = true;
  }, [finishShader]);
  const geometry = useMemo(() => {
    const mesh = new THREE.PlaneGeometry(HALL_FLOOR.width, HALL_FLOOR.length);
    floorLightmapUV(mesh);
    return mesh;
  }, []);
  useEffect(() => () => { finish.dispose(); geometry.dispose(); }, [finish, geometry]);
  useEffect(() => () => normal.dispose(), [normal]);

  useLayoutEffect(() => {
    albedo.colorSpace = THREE.SRGBColorSpace;
    lightmap.channel = 1;
    for (const texture of [albedo, surface, normal]) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(HALL_FLOOR.baysX, HALL_FLOOR.baysZ);
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
    }
  }, [albedo, surface, normal, lightmap, anisotropy]);

  return (
    <mesh ref={meshRef} name="hall-floor" geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
      <meshStandardMaterial ref={material} name="hall-concrete" {...ARCHITECTURE.floor} map={albedo}
        roughnessMap={surface} normalMap={normal}
        normalScale={[RENDER_FINISH.floor.microNormal, RENDER_FINISH.floor.microNormal]} aoMap={finish}
        lightMap={lightmap} lightMapIntensity={RENDER_FINISH.bakedIndirect} onBeforeCompile={finishShader}
        customProgramCacheKey={() => planarReflection && desktop ? 'concrete-planar' : localReflection ? 'concrete-probe' : 'concrete-environment'} />
    </mesh>
  );
}

// Alpha-to-coverage requires MSAA. The SMAA-only profile uses plain alpha cutouts.
function useCutoutsWithoutCoverage(multisampling) {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    if (multisampling > 0) return;
    const changed = new Set();
    const sweep = () => scene.traverse((object) => {
      if (!object.isMesh) return;
      for (const material of [].concat(object.material)) {
        if (!material?.alphaToCoverage || changed.has(material)) continue;
        material.alphaToCoverage = false;
        material.needsUpdate = true;
        changed.add(material);
      }
    });
    sweep();
    const timers = [setTimeout(sweep, 1500), setTimeout(sweep, 4500), setTimeout(sweep, 12000)];
    return () => {
      timers.forEach(clearTimeout);
      changed.forEach((material) => {
        material.alphaToCoverage = true;
        material.needsUpdate = true;
      });
    };
  }, [scene, multisampling]);
}

export const PostEffects = memo(function PostEffects({ aoQuality = 'medium', hdrMsaa = true, smaa = true, fullResAo = false,
  bloomEnabled = false, exposureValue = LIGHTING.exposure }) {
  const composerRef = useRef(null);
  const store = useStore();
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const pixels = useThree(({ size, viewport }) => hdrMsaa ? size.width * size.height * viewport.dpr ** 2 : 0);
  const supportedSamples = useMemo(() => {
    if (!hdrMsaa) return [];
    const context = gl.getContext();
    if (typeof context.getInternalformatParameter !== 'function') return [];
    if (!gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float')) return [];
    const samplesFor = (format) => context.getInternalformatParameter(context.RENDERBUFFER, format, context.SAMPLES);
    const color = samplesFor(context.RGBA16F);
    const depth = samplesFor(context.DEPTH_COMPONENT24);
    return [4, 2].filter((samples) => color?.includes(samples) && depth?.includes(samples));
  }, [gl, hdrMsaa]);
  // The two HDR buffers share a fixed multisample budget as the viewport grows.
  const multisampling = supportedSamples.find((samples) => samples * pixels <= 6_000_000) ?? 0;
  useLayoutEffect(() => {
    const composer = composerRef.current;
    composer.multisampling = multisampling;
    return () => { composer.multisampling = 0; };
  }, [multisampling]);
  useLayoutEffect(() => {
    // Fiber resizes the WebGL buffer before notifying this listener. Update
    // the composer targets in place to keep compiled passes during DPR changes.
    return store.subscribe(({ size, viewport }, previous) => {
      if (viewport.dpr !== previous.viewport.dpr) composerRef.current?.setSize(size.width, size.height, false);
    });
  }, [store]);
  useEffect(() => {
    const composer = composerRef.current;
    return () => composer?.dispose();
  }, [camera]);

  useCutoutsWithoutCoverage(multisampling);
  const bloom = useMemo(() => {
    if (!bloomEnabled) return null;
    const effect = new BloomEffect({
      ...RENDER_FINISH.bloom, mipmapBlur: true, blendFunction: BlendFunction.ADD,
    });
    const threshold = effect.luminanceMaterial;
    // Invalid HDR samples can contaminate a full block during mip downsampling.
    threshold.fragmentShader = threshold.fragmentShader.replace(
      'float l=luminance(texel.rgb);',
      'float l=luminance(texel.rgb); if (!(l >= 0.0 && l <= 65504.0)) { gl_FragColor = vec4(0.0); return; }',
    );
    return effect;
  }, [bloomEnabled]);
  // The composer bypasses renderer tone mapping. Apply exposure and a subtle
  // linear filmic shadow-density curve before the AgX display transform.
  const exposure = useMemo(() => new Effect('HallExposure', `
    uniform float hallExposure;
    void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
      vec3 color = inputColor.rgb;
      if (!(dot(color, color) >= 0.0 && dot(color, color) < 1e9)) color = vec3(0.0);
      color *= hallExposure;
      // Gentle linear toe anchors dark steel/rubber without crushing midtones.
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      float toe = mix(0.86, 1.0, smoothstep(0.0, 0.16, luma));
      outputColor = vec4(color * toe, inputColor.a);
    }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['hallExposure', new THREE.Uniform(LIGHTING.exposure)]]) }), []);
  useLayoutEffect(() => { exposure.uniforms.get('hallExposure').value = exposureValue; }, [exposure, exposureValue]);
  useEffect(() => () => exposure.dispose(), [exposure]);
  useEffect(() => () => bloom?.dispose(), [bloom]);
  return (
    <EffectComposer ref={composerRef} multisampling={0} frameBufferType={THREE.HalfFloatType}>
      {aoQuality && <N8AO {...RENDER_FINISH.contactAO} quality={aoQuality} halfRes={!fullResAo} />}
      {bloom && <primitive object={bloom} />}
      <primitive object={exposure} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <BrightnessContrast contrast={RENDER_FINISH.contrast} />
      <Vignette offset={0.22} darkness={RENDER_FINISH.vignette} />
      {smaa && !multisampling && <SMAA />}
    </EffectComposer>
  );
});
