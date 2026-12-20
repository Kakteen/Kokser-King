import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from './meshOptimizer.ts';

test('mergeStaticGroupByMaterial merges same-material meshes and preserves material identity', () => {
  const root = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: '#ff0000' });
  const matB = new THREE.MeshStandardMaterial({ color: '#00ff00' });

  const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matA);
  m1.position.set(2, 0, 0);
  const m2 = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), matA);
  m2.position.set(-2, 0, 0);
  const m3 = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), matB);

  const wrapper = new THREE.Group();
  wrapper.add(m1, m2);
  root.add(wrapper, m3);

  mergeStaticGroupByMaterial(root);

  const meshes = root.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
  assert.equal(meshes.length, 2, 'Expected m1+m2 merged and singleton m3 kept');
  const mergedA = meshes.find((m) => m.material === matA);
  assert.ok(mergedA, 'Merged mesh must retain exact matA instance');
  assert.equal(mergedA.geometry.attributes.position.count, 72, 'Two boxes = 72 vertices');
  assert.ok(!root.children.includes(wrapper), 'Empty wrapper group should be pruned');
});

test('mergeStaticGroupByMaterial respects skipObjects subtrees', () => {
  const root = new THREE.Group();
  const skip = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const staticA = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  const staticB = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  const dynamicMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  skip.add(dynamicMesh);
  root.add(staticA, staticB, skip);

  mergeStaticGroupByMaterial(root, new Set([skip]));

  assert.equal(skip.children.length, 1);
  assert.equal(skip.children[0], dynamicMesh);
  assert.equal(root.children.length, 2, 'Merged mesh + untouched skip group');
});

test('mergeStaticGroupByMaterial merges LineSegments and normalizes missing UVs', () => {
  const root = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#123456' });
  const lineMat = new THREE.LineBasicMaterial({ color: '#000000' });

  const geoWithUv = new THREE.BoxGeometry(1, 1, 1);
  const geoNoUv = new THREE.BoxGeometry(1, 1, 1);
  geoNoUv.deleteAttribute('uv');

  const m1 = new THREE.Mesh(geoWithUv, mat);
  const m2 = new THREE.Mesh(geoNoUv, mat);
  const l1 = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), lineMat);
  const l2 = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 1, 1)), lineMat);
  root.add(m1, m2, l1, l2);

  mergeStaticGroupByMaterial(root);

  const meshes = root.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
  const lines = root.children.filter((c): c is THREE.LineSegments => (c as THREE.LineSegments).isLineSegments);
  assert.equal(meshes.length, 1);
  assert.equal(lines.length, 1);
  assert.equal(meshes[0].geometry.attributes.position.count, 72);
});
