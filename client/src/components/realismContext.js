import { createContext, useContext } from 'react';

// Whether the realistic look (Realism.js) is on, for scene parts that dress
// differently under it. Provided inside the Canvas by DigitalTwin.
export const RealismContext = createContext(false);
export const useRealism = () => useContext(RealismContext);

// Clearcoat (MeshPhysicalMaterial) is reserved for High/Ultra profiles so
// Balanced/Performance avoid heavy dual-lobe PBR shaders across 100+ links.
export const ClearcoatContext = createContext(false);
export const useClearcoat = () => useContext(ClearcoatContext);
