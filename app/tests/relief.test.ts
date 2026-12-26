import * as THREE from 'three';
import { expect, it } from 'vitest';
import { std } from '../src/view/models';
import { relief } from '../src/view/surfaces';

it('relief bisa dilepas dan dipasang lagi tanpa menitipkan tekstur ke userData', () => {
  const [normalMap, roughnessMap] = [new THREE.Texture(), new THREE.Texture()];
  const mat = std(0xffffff, 1, { normalMap, roughnessMap });
  const root = new THREE.Mesh(new THREE.BoxGeometry(), mat);
  relief(root, false);
  expect(mat.normalMap).toBeNull();
  relief(root, true);
  expect([mat.normalMap, mat.roughnessMap]).toEqual([normalMap, roughnessMap]);
  // Menyalin bahan ikut menulis ulang isi userData. Tekstur di situ berarti gambarnya dikemas ulang tiap kali.
  expect(JSON.stringify(mat.userData)).toBe('{}');
});
