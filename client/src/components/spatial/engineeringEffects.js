import { sectionPlane } from './spatialModel';

export function within(node, ancestor) {
  if (!ancestor) return false;
  for (let next = node; next; next = next.parent) if (next === ancestor) return true;
  return false;
}

export function cellNodes(scene, cell) {
  if (!cell) return [];
  const names = cell.sceneObjects ?? [cell.object];
  return names.map((name) => scene.getObjectByName(name)).filter(Boolean);
}

function underAny(node, roots) {
  return roots.some((root) => within(node, root));
}

function hasSceneClipping(scene) {
  let active = false;
  scene.traverse((object) => {
    if (active || !object.isMesh || !object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.some((material) => material?.clippingPlanes?.length)) active = true;
  });
  return active;
}

/** Keep animated .visible, transforms and shared materials under their original owners. */
export function applyEngineering({ scene, renderer, settings, cells, assets, projection, supportingIds = [] }) {
  const isolated = settings.isolate && (assets.has(settings.isolate)
    ? [assets.get(settings.isolate)] : cells.get(settings.isolate));
  const hidden = settings.hidden.map((id) => assets.get(id)).filter(Boolean);
  const supports = settings.supporting ? [] : supportingIds.map((id) => assets.get(id)).filter(Boolean);
  const blocked = [...hidden, ...supports];
  for (const name of ['engineering-decoration', 'factory-shell', 'engineering-workers']) {
    const hide = name === 'engineering-workers' ? !settings.workers : projection || !settings.scenery;
    const node = hide && scene.getObjectByName(name);
    if (node) blocked.push(node);
  }
  const engineering = [...cells.values()].flat();
  const helpers = scene.getObjectByName('spatial-helpers');
  const clipping = settings.section.enabled ? sectionPlane(settings.section) : null;
  const originalClipping = renderer.localClippingEnabled;
  if (clipping) renderer.localClippingEnabled = true;
  const originals = new Map();
  const modifiedMaterials = new Map();
  const alterMaterial = (material) => {
    if (!modifiedMaterials.has(material)) {
      const copy = material.clone();
      copy.onBeforeCompile = material.onBeforeCompile;
      copy.customProgramCacheKey = material.customProgramCacheKey;
      if (clipping) {
        copy.clippingPlanes = [...(material.clippingPlanes ?? []), clipping];
        copy.clipShadows = true;
      }
      if (settings.wireframe) copy.wireframe = true;
      if (settings.xray) {
        copy.transparent = true;
        copy.opacity = Math.min(material.opacity, settings.opacity);
        copy.depthWrite = false;
        copy.alphaToCoverage = false;
        // Front-face-only X-Ray halves transparent fragment overdraw on DoubleSide STLs.
        copy.side = 0; // THREE.FrontSide
      }
      modifiedMaterials.set(material, copy);
    }
    return modifiedMaterials.get(material);
  };
  scene.traverse((object) => {
    if (!object.isMesh || !object.material || object.name.endsWith('-pick-target')) return;
    const inCell = underAny(object, engineering);
    const keepOnIsolation = object.name === 'hall-floor' || within(object, helpers);
    const hide = underAny(object, blocked) || (isolated?.length && !keepOnIsolation && !underAny(object, isolated));
    const style = !hide && inCell && (clipping || settings.xray || settings.wireframe);
    if (!hide && !style) return;
    const original = { mask: object.layers.mask, material: object.material, castShadow: object.castShadow };
    originals.set(object, original);
    if (hide) object.layers.mask = 0;
    if (style) {
      original.override = Array.isArray(object.material) ? object.material.map(alterMaterial) : alterMaterial(object.material);
      object.material = original.override;
      if (settings.xray) object.castShadow = false;
    }
  });
  return () => {
    for (const [object, original] of originals) {
      object.layers.mask = original.mask;
      object.castShadow = original.castShadow;
      if (original.override === object.material) object.material = original.material;
    }
    modifiedMaterials.forEach((material) => material.dispose());
    if (clipping) renderer.localClippingEnabled = originalClipping || hasSceneClipping(scene);
  };
}
