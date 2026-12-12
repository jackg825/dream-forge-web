import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import * as preview from '../src/lib/preview-scene.ts';

function load(file, modules) {
  const source = readFileSync(new URL('../src/components/viewer/' + file, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: id => modules[id] });
  return exports;
}

test('retry evicts the correct rejected loader key including the signature', () => {
  const cleared = [];
  const { clearModelCache } = load('ModelViewer.tsx', {
    react: { forwardRef: fn => fn },
    '@react-three/drei': { useGLTF: { clear: url => cleared.push(['gltf', url]) } },
    '@react-three/fiber': { useLoader: { clear: (loader, url) => cleared.push([loader, url]) } },
    'three/examples/jsm/loaders/STLLoader.js': { STLLoader: 'stl' },
    'three/examples/jsm/loaders/FBXLoader.js': { FBXLoader: 'fbx' },
  });
  for (const ext of ['STL', 'fbx', 'glb', 'gltf']) {
    const url = 'https://example.test/model.' + ext + '?signature=signed.stl';
    clearModelCache(url);
    assert.deepEqual(cleared.pop(), [ext === 'STL' ? 'stl' : ext === 'fbx' ? 'fbx' : 'gltf', url]);
  }
});

test('layout effect replay removes the old preview and constructs fresh local materials', () => {
  const effects = [];
  const { usePreviewScene } = load('usePreviewScene.ts', {
    react: { useRef: current => ({ current }), useLayoutEffect: setup => effects.push(setup) },
    '@/lib/preview-scene': preview,
  });
  const { root, scene } = usePreviewScene(new THREE.BoxGeometry(), null, 'wireframe', {});
  root.current = new THREE.Group();
  const mount = () => effects.map(setup => setup()).filter(Boolean);
  const cleanup = mount();
  const first = scene.current.object.children[0].material;
  let disposed = 0;
  first.addEventListener('dispose', () => disposed++);
  cleanup.forEach(fn => fn());
  assert.equal(disposed, 1);
  assert.equal(root.current.children.length, 0);
  const secondCleanup = mount();
  assert.equal(root.current.children.length, 1);
  assert.notEqual(scene.current.object.children[0].material, first);
  secondCleanup.forEach(fn => fn());
});
