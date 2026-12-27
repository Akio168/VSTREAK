// The `three` side of the 3D body. Imported only by Body3D, which is loaded when the body first appears.
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groupOfPart, isBackdropPart } from '@/ui/body/modelParts';
import { MUSCLE_GROUPS, type MuscleGroup, type MuscleLevels } from '@/ui/bodyGroups';
import type { AppTheme } from '@/ui/theme';

/** How far the other muscles fade into the card when one is selected. */
const DIMMING = 0.72;

type Part = { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; group: MuscleGroup | null; backdrop: boolean };

export type BodyScene = {
  draw: () => void;
  paint: (theme: AppTheme, levels: MuscleLevels, selected: MuscleGroup | null) => void;
  /** Radians about the vertical axis; 0 shows the front. */
  rotation: () => number;
  setRotation: (radians: number) => void;
  /** The muscle under a point given as fractions of the view from its top left. */
  pick: (x: number, y: number) => MuscleGroup | null;
  dispose: () => void;
};

/** One mesh, so one draw call, for each named part. Without this, turning is too slow. */
function mergeMeshes(node: THREE.Object3D): void {
  const children = node.children as THREE.Mesh[];
  if (children.length < 2 || !children.every((child) => child.isMesh)) return;
  const copies = children.map((child) => {
    child.updateMatrix();
    return child.geometry.clone().applyMatrix4(child.matrix);
  });
  const merged = mergeGeometries(copies);
  copies.forEach((copy) => copy.dispose());
  if (!merged) return; // parts that cannot be joined are drawn one by one
  children.forEach((child) => child.geometry.dispose());
  node.clear();
  node.add(new THREE.Mesh(merged));
}

/** Null if the view went away while the model was being read: its context must not be touched then. */
export async function createBodyScene(
  gl: ExpoWebGLRenderingContext,
  model: ArrayBuffer,
  isWanted: () => boolean,
): Promise<BodyScene | null> {
  // React Native has `navigator` without `userAgent`, which the loader reads unguarded.
  if (typeof navigator.userAgent !== 'string') (navigator as { userAgent?: string }).userAgent = 'ReactNative';
  const gltf = await new GLTFLoader().parseAsync(model, '');
  if (!isWanted()) return null;

  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
  // three only needs a size, a style and event methods from the canvas.
  const canvas = {
    width, height, style: {}, clientWidth: width, clientHeight: height,
    addEventListener() {}, removeEventListener() {},
  };
  const renderer = new THREE.WebGLRenderer({
    canvas: canvas as unknown as HTMLCanvasElement,
    context: gl as unknown as WebGL2RenderingContext,
    alpha: true,
  });
  renderer.setPixelRatio(1); // the drawing buffer is already in physical pixels
  renderer.setSize(width, height, false);
  // A shader that does not link would otherwise only be logged, leaving an empty view.
  renderer.debug.onShaderError = () => {
    throw new Error('The body could not be drawn: shader error');
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, width / height, 0.01, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x555560, 2));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(1, 2, 3);
  camera.add(key);
  scene.add(camera);

  const parts: Part[] = [];
  for (const node of gltf.scene.children) {
    mergeMeshes(node);
    node.traverse((object) => {
      if (!(object as THREE.Mesh).isMesh) return;
      const mesh = object as Part['mesh'];
      if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
      mesh.material = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
      // The name of the top-level node, not of the mesh, says what a part is.
      parts.push({ mesh, group: groupOfPart(node.name), backdrop: isBackdropPart(node.name) });
    });
  }

  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  gltf.scene.position.sub(box.getCenter(new THREE.Vector3()));
  const turn = new THREE.Group();
  turn.add(gltf.scene);
  scene.add(turn);
  camera.position.set(0, 0, (size.y / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.08 + size.z);

  // Picking draws one pixel with a flat colour per group (its red value is the group's number) and reads it
  // back. Casting a ray through the model is too slow on a phone.
  const idMaterials = [null, ...MUSCLE_GROUPS].map((_, id) => {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    material.color.setRGB(id / 255, 0, 0);
    return material;
  });
  const idTarget = new THREE.WebGLRenderTarget(1, 1);
  const pixel = new Uint8Array(4);

  return {
    draw() {
      renderer.render(scene, camera);
      gl.endFrameEXP(); // every frame needs this
    },
    paint({ colors }, levels, selected) {
      const card = new THREE.Color(colors.card);
      for (const { mesh, group, backdrop } of parts) {
        mesh.material.color.set(group ? colors.heat[levels[group]] : backdrop ? colors.bodyBackdrop : colors.bodyNeutral);
        if (selected && group !== selected) mesh.material.color.lerp(card, DIMMING);
      }
    },
    rotation: () => turn.rotation.y,
    setRotation(radians) {
      turn.rotation.y = radians;
    },
    pick(x, y) {
      const painted = parts.map((part) => part.mesh.material);
      for (const { mesh, group } of parts) {
        (mesh as THREE.Mesh).material = idMaterials[group ? MUSCLE_GROUPS.indexOf(group) + 1 : 0];
      }
      const px = Math.min(width - 1, Math.max(0, Math.floor(x * width)));
      const py = Math.min(height - 1, Math.max(0, Math.floor(y * height)));
      camera.setViewOffset(width, height, px, py, 1, 1);
      renderer.setRenderTarget(idTarget);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(idTarget, 0, 0, 1, 1, pixel);
      renderer.setRenderTarget(null);
      camera.clearViewOffset();
      parts.forEach((part, i) => {
        part.mesh.material = painted[i];
      });
      return pixel[0] ? MUSCLE_GROUPS[pixel[0] - 1] : null;
    },
    dispose() {
      for (const { mesh } of parts) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      idMaterials.forEach((material) => material.dispose());
      idTarget.dispose();
      renderer.dispose();
    },
  };
}
