import React, { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { IFARLAB_DOOR_OFFSET, IFARLAB_INSPECTION_OFFSET, IFARLAB_OFFSET } from './cellLayout';
import { CELL_SCENARIOS } from './cellScenarios';
import { WALKWAY } from './FactoryMarkings';
import { useRealism } from './realismContext';

const PAINT_Y = 0.009;
const FENCE_POST = [0.334, 1.1, 1.055];
const stations = [
  { id: 'quality-control', label: 'QUALITY CONTROL', number: CELL_SCENARIOS.inspection.number,
    offset: IFARLAB_INSPECTION_OFFSET, x: IFARLAB_OFFSET[0] + 0.45, width: 3.15 },
  { id: 'assembly', label: 'ASSEMBLY', number: CELL_SCENARIOS.door.number,
    offset: IFARLAB_DOOR_OFFSET, x: IFARLAB_DOOR_OFFSET[0] - 3.45, width: 2.1 },
];

function lettering(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function paint(width, height, text, arrow = false) {
  return lettering(width, height, (ctx) => {
    const center = width / 2;
    ctx.fillStyle = '#e8e5da';
    if (arrow) {
      ctx.save();
      ctx.translate(center, 73);
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -49);
      ctx.lineTo(53, 7);
      ctx.lineTo(18, 7);
      ctx.lineTo(18, 50);
      ctx.lineTo(-18, 50);
      ctx.lineTo(-18, 7);
      ctx.lineTo(-53, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.font = `900 ${arrow ? 110 : 174}px Arial, sans-serif`;
    ctx.fillText(text, center, arrow ? 211 : height / 2 + 10, width * 0.94);

    // Fixed positions keep the small chips in the paint stable across mounts.
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 1; i <= Math.round(width * 0.6); i += 1) {
      ctx.fillRect((i * 97 + i * i * 29) % width, (i * 137 + i * i * 11) % height,
        2 + i % 7, 1 + i % 3);
    }
  });
}

function numberPlate(tag) {
  return lettering(384, 256, (ctx) => {
    ctx.fillStyle = '#deddd4';
    ctx.fillRect(0, 0, 384, 256);
    ctx.fillStyle = '#263641';
    ctx.fillRect(9, 9, 366, 238);
    ctx.fillStyle = '#efeee5';
    ctx.font = '900 174px Arial, sans-serif';
    ctx.fillText(tag, 192, 140);
    for (const x of [25, 359]) {
      ctx.beginPath();
      ctx.arc(x, 128, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function FloorPaint({ name, map, position, width, depth }) {
  return (
    <mesh name={name} position={position} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial map={map} alphaTest={0.4} roughness={0.88} />
    </mesh>
  );
}

function StationWayfinding({ station }) {
  const { id, label, number, x, width, offset: [cellX, , cellZ] } = station;
  const tag = String(number).padStart(2, '0');
  const anisotropy = useThree(({ gl }) => Math.min(8, gl.capabilities.getMaxAnisotropy()));
  const maps = useMemo(() => {
    const direction = paint(Math.round(width * 320), 272, label, true);
    const floorTag = paint(320, 224, tag);
    const plate = numberPlate(tag);
    [direction, floorTag, plate].forEach((map) => { map.anisotropy = anisotropy; });
    return { direction, floorTag, plate };
  }, [anisotropy, label, tag, width]);
  useEffect(() => () => Object.values(maps).forEach((map) => map.dispose()), [maps]);

  const plateWidth = 0.33;
  const plateHeight = 0.22;
  return (
    <group name={`factory-wayfinding-${id}`}>
      <FloorPaint name={`floor-direction-${id}`} map={maps.direction}
        position={[x, PAINT_Y, WALKWAY.z + 0.45]} width={width} depth={0.75} />
      <FloorPaint name={`floor-station-${tag}`} map={maps.floorTag}
        position={[cellX - 1.536, PAINT_Y, cellZ + 1.7]} width={0.47} depth={0.29} />
      <group name={`fence-station-${tag}`} position={[cellX + FENCE_POST[0], FENCE_POST[1], cellZ + FENCE_POST[2]]}>
        <mesh>
          <boxGeometry args={[plateWidth, plateHeight, 0.018]} />
          <meshStandardMaterial color="#737b80" metalness={0.6} roughness={0.48} />
        </mesh>
        <mesh position={[0, 0, 0.0095]}>
          <planeGeometry args={[plateWidth, plateHeight]} />
          <meshStandardMaterial map={maps.plate} roughness={0.62} />
        </mesh>
      </group>
    </group>
  );
}

export default function FactoryWayfinding() {
  const realistic = useRealism();
  if (!realistic) return null;
  return stations.map((station) => <StationWayfinding key={station.id} station={station} />);
}
