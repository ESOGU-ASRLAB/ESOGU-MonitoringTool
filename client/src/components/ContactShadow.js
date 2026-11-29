import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { Matrix4, Quaternion, Euler, Vector3 } from 'three';
import { useRealism } from './realismContext';

const FLOOR_ROTATION = [-Math.PI / 2, 0, 0];
const ignoreRay = () => null;
const vertexShader = `
  varying vec2 footprint;
  void main() {
    footprint = 2.0 * uv - 1.0;
    vec4 point = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      point = instanceMatrix * point;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * point;
  }`;
const fragmentShader = `
  varying vec2 footprint;
  uniform float opacity;
  void main() {
    float edge = length(footprint);
    float alpha = opacity * (1.0 - smoothstep(0.12, 1.0, edge));
    gl_FragColor = vec4(0.021, 0.020, 0.019, alpha);
  }`;

function FootprintMaterial({ opacity }) {
  const uniforms = useMemo(() => ({ opacity: { value: opacity } }), [opacity]);
  return <shaderMaterial uniforms={uniforms} transparent depthWrite={false} vertexShader={vertexShader} fragmentShader={fragmentShader} />;
}

export default function ContactShadow({ position, rotation = FLOOR_ROTATION, size, opacity = 0.49 }) {
  if (!useRealism()) return null;
  return <mesh position={position} rotation={rotation} renderOrder={-1} raycast={ignoreRay}>
    <planeGeometry args={size} />
    <FootprintMaterial opacity={opacity} />
  </mesh>;
}

export function ContactShadowBatch({ footprints, opacity }) {
  const ref = useRef(null);
  const realistic = useRealism();
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const rotation = new Quaternion().setFromEuler(new Euler(...FLOOR_ROTATION));
    const matrix = new Matrix4(), translation = new Vector3(), size = new Vector3();
    footprints.forEach((footprint, index) => {
      translation.fromArray(footprint.position);
      size.set(...footprint.size, 1);
      mesh.setMatrixAt(index, matrix.compose(translation, rotation, size));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [footprints, realistic]);
  if (!realistic || !footprints.length) return null;
  return <instancedMesh name="warehouse-contact-shadows" ref={ref} args={[null, null, footprints.length]} renderOrder={-1} raycast={ignoreRay}>
    <planeGeometry />
    <FootprintMaterial opacity={opacity} />
  </instancedMesh>;
}
