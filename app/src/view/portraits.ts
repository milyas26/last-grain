import * as THREE from 'three';
import { FOODS, type FoodName } from '@ayam/game/protocol';
import { Buddy } from './models';

const WIDE = 192;
const HIGH = 104;

export type Shots = Record<FoodName, string>;

/** Potret tiap karakter untuk tombol pilihan, difoto sekali dari model yang sama dengan di permainan. `standing` untuk ikon nyawa yang tempatnya sempit. */
export function portraits(): { lying: Shots; standing: Shots } {
  const canvas = document.createElement('canvas');
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setSize(WIDE, HIGH, false);
  gl.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  sun.position.set(-1, 2.4, 2);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xd9b98c, 1.9));
  const camera = new THREE.PerspectiveCamera(18, WIDE / HIGH, 0.1, 10);
  const buddy = new Buddy(false, FOODS[0]);
  scene.add(buddy.root);
  for (let i = 0; i < 60; i++) buddy.update(0.1, 0.5, 0, 0, 0, 0, 0);
  camera.position.set(0, buddy.height + 0.5, 0.86);
  camera.lookAt(0, buddy.height, 0);
  const shoot = () => {
    const shots = {} as Shots;
    for (const food of FOODS) {
      buddy.wear(food);
      gl.render(scene, camera);
      shots[food] = canvas.toDataURL();
    }
    return shots;
  };
  const lying = shoot();

  // Badannya tetap rebah, kameranya yang dimiringkan.
  gl.setSize(HIGH, WIDE, false);
  buddy.stand();
  camera.aspect = HIGH / WIDE;
  camera.fov = 30;
  camera.updateProjectionMatrix();
  camera.up.set(-1, 0, 0);
  camera.position.set(0, buddy.height, 1);
  camera.lookAt(0, buddy.height, 0);
  const standing = shoot();
  gl.dispose();
  gl.forceContextLoss();
  return { lying, standing };
}
