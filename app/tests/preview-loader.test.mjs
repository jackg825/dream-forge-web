import test from 'node:test';
import assert from 'node:assert/strict';
import { readLocalModel } from '../src/lib/modelAnalysis.ts';

test('local OBJ analysis preserves original units and releases owned resources', async () => {
  const file = new File(['v 5 0 0\nv 8 0 0\nv 8 2 0\nf 1 2 3\n'], 'triangle.OBJ');
  const model = await readLocalModel(file);
  assert.equal(model.info.fileName, 'triangle.OBJ');
  assert.equal(model.info.vertexCount, 3);
  assert.equal(model.info.faceCount, 1);
  assert.deepEqual(model.info.boundingBox, { width: 3, height: 2, depth: 0 });
  const mesh = model.group.children[0];
  let released = 0;
  mesh.geometry.addEventListener('dispose', () => { released++; });
  mesh.material.addEventListener('dispose', () => { released++; });
  model.dispose();
  assert.equal(released, 2);
});

test('local STL parsing reads a non-indexed mesh', async () => {
  const file = new File([`solid triangle
    facet normal 0 0 1
      outer loop
        vertex 0 0 0
        vertex 3 0 0
        vertex 0 4 0
      endloop
    endfacet
endsolid triangle`], 'triangle.stl');
  const model = await readLocalModel(file);
  assert.equal(model.info.faceCount, 1);
  assert.deepEqual(model.info.boundingBox, { width: 3, height: 4, depth: 0 });
  model.dispose();
});

test('empty local mesh fails before the viewer is mounted', async () => {
  await assert.rejects(() => readLocalModel(new File(['# no vertices'], 'empty.obj')), /Empty model/);
});

test('GLTF files cannot fetch external buffers or textures from a local preview', async () => {
  for (const property of ['buffers', 'images']) {
    const gltf = { asset: { version: '2.0' }, [property]: [{ uri: 'https://example.invalid/external' }] };
    await assert.rejects(() => readLocalModel(new File([JSON.stringify(gltf)], 'external.gltf')), /External resource/);
  }
});

test('a self-contained GLB preserves its mesh translation and material colors', async () => {
  // A complete GLB with one JSON chunk and one binary triangle.
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]);
  const document = JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, translation: [5, 0, 0] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 2, 0] }],
    bufferViews: [{ buffer: 0, byteLength: positions.byteLength }],
    buffers: [{ byteLength: positions.byteLength }],
  });
  const json = document.padEnd(Math.ceil(document.length / 4) * 4);
  const length = 12 + 8 + json.length + 8 + positions.byteLength;
  const model = await readLocalModel(new File([
    new Uint32Array([0x46546c67, 2, length, json.length, 0x4e4f534a]),
    json, new Uint32Array([positions.byteLength, 0x004e4942]), positions,
  ], 'shape.glb'));
  assert.equal(model.info.faceCount, 1);
  assert.equal(model.info.center.x, 5.5);
  assert.equal(model.group.children[0].material.color.getHexString(), 'ff0000');
  model.dispose();
});
