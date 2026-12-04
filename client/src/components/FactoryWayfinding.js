import React, { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { IFARLAB_COPY_OFFSET, IFARLAB_DOOR_OFFSET, IFARLAB_INSPECTION_OFFSET, IFARLAB_OFFSET } from './cellLayout';
import { CELL_SCENARIOS } from './cellScenarios';
import { WALKWAY } from './FactoryMarkings';
import { useRealism } from './realismContext';

const PAINT_Y = 0.009;
// The end posts of the front guard, with the plates kept at guard height.
const NAME_POST = [-2.77, 1.06, 1.067];
const NUMBER_POST = [1.564, 1.06, 1.067];
const stations = [
  { scenario: CELL_SCENARIOS.pickPlace, offset: IFARLAB_OFFSET },
  { scenario: CELL_SCENARIOS.screwdriving, offset: IFARLAB_COPY_OFFSET },
  { scenario: CELL_SCENARIOS.inspection, offset: IFARLAB_INSPECTION_OFFSET,
    floor: { id: 'quality-control', label: 'QUALITY CONTROL', x: IFARLAB_OFFSET[0] + 0.45, width: 3.15 } },
  { scenario: CELL_SCENARIOS.door, offset: IFARLAB_DOOR_OFFSET,
    floor: { id: 'assembly', label: 'ASSEMBLY', x: IFARLAB_DOOR_OFFSET[0] - 3.45, width: 2.1 } },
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

function fencePlate(text, width, height, fontSize) {
  return lettering(width, height, (ctx) => {
    ctx.fillStyle = '#deddd4';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#263641';
    ctx.fillRect(6, 6, width - 12, height - 12);
    ctx.fillStyle = '#efeee5';
    ctx.font = `800 ${fontSize}px Arial, sans-serif`;
    ctx.fillText(text, width / 2, height * 0.54, width - 68);
    for (const x of [19, width - 19]) {
      ctx.beginPath();
      ctx.arc(x, height / 2, 4, 0, Math.PI * 2);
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

function FencePlate({ name, position, map, width, height }) {
  return (
    <group name={name} position={position}>
      <mesh>
        <boxGeometry args={[width, height, 0.018]} />
        <meshStandardMaterial color="#737b80" metalness={0.6} roughness={0.48} />
      </mesh>
      <mesh position={[0, 0, 0.0095]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial map={map} roughness={0.62} />
      </mesh>
    </group>
  );
}

function StationWayfinding({ station }) {
  const { scenario: { number, title }, floor, offset: [cellX, , cellZ] } = station;
  const tag = String(number).padStart(2, '0');
  const anisotropy = useThree(({ gl }) => Math.min(8, gl.capabilities.getMaxAnisotropy()));
  const maps = useMemo(() => {
    const textures = {
      number: fencePlate(tag, 256, 172, 121),
      title: fencePlate(title, 640, 128, 79),
    };
    if (floor) {
      textures.direction = paint(Math.round(floor.width * 320), 272, floor.label, true);
      textures.floorTag = paint(320, 224, tag);
    }
    Object.values(textures).forEach((map) => { map.anisotropy = anisotropy; });
    return textures;
  }, [anisotropy, floor, tag, title]);
  useEffect(() => () => Object.values(maps).forEach((map) => map.dispose()), [maps]);

  return (
    <group name={`factory-wayfinding-${floor?.id ?? tag}`}>
      {floor && <>
        <FloorPaint name={`floor-direction-${floor.id}`} map={maps.direction}
          position={[floor.x, PAINT_Y, WALKWAY.z + 0.45]} width={floor.width} depth={0.75} />
        <FloorPaint name={`floor-station-${tag}`} map={maps.floorTag}
          position={[cellX - 1.536, PAINT_Y, cellZ + 1.7]} width={0.47} depth={0.29} />
      </>}
      <group position={[cellX, 0, cellZ]}>
        <FencePlate name={`fence-station-name-${tag}`} position={NAME_POST} map={maps.title} width={0.79} height={0.158} />
        <FencePlate name={`fence-station-${tag}`} position={NUMBER_POST} map={maps.number} width={0.30} height={0.20} />
      </group>
    </group>
  );
}

export default function FactoryWayfinding() {
  const realistic = useRealism();
  if (!realistic) return null;
  return stations.map((station) => <StationWayfinding key={station.scenario.number} station={station} />);
}
