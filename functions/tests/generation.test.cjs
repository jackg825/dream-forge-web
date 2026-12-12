const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const ts = require('typescript');
const sharp = require('sharp');

const sourceRoot = path.join(__dirname, '../src');
class HttpsError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const callable = { runWith() { return this; }, https: { onCall: (handler) => handler } };
const firebaseFunctions = {
  region: () => callable,
  https: { HttpsError },
  logger: { info() {}, warn() {}, error() {} },
};

// Load current TypeScript, not checked-in build output; provider calls are always mocked.
function sourceLoader(overrides = {}) {
  const cache = new Map();
  function load(filename) {
    filename = path.resolve(sourceRoot, filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const requireFromFile = createRequire(filename);
    const requireSource = (id) => {
      if (Object.hasOwn(overrides, id)) return overrides[id];
      if (id === 'firebase-functions' || id === 'firebase-functions/v1') return firebaseFunctions;
      if (id === 'axios' || id === 'firebase-admin') throw new Error(`Missing mock for ${id}`);
      if (id.startsWith('.')) {
        const target = path.resolve(path.dirname(filename), `${id}.ts`);
        if (fs.existsSync(target)) return load(target);
      }
      return requireFromFile(id);
    };
    const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    vm.runInNewContext(output, {
      module, exports: module.exports, require: requireSource,
      Buffer, console, process: { env: { GEMINI_API_KEY: 'test-key' } }, setTimeout, clearTimeout,
    }, { filename });
    return module.exports;
  }
  return load;
}

const palette = ['#112233', '#445566', '#778899'];
async function imageResponse() {
  const data = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#112233' } }).png().toBuffer();
  return { data: { candidates: [{ content: { parts: [
    { thought: true, inlineData: { data: 'discard', mimeType: 'image/png' } },
    { inlineData: { data: data.toString('base64'), mimeType: 'image/png' } },
    { text: 'COLORS: #000000, #FFFFFF, #999999' },
  ] } }] } };
}

for (const [model, apiModel] of [
  ['gemini-2.5-flash', 'gemini-2.5-flash-image'],
  ['gemini-2.5-flash-image', 'gemini-2.5-flash-image'],
  ['gemini-3-pro-image-preview', 'gemini-3-pro-image'],
]) {
  test(`${model}: every generation path honors the model and edited palette`, async () => {
    const requests = [];
    const load = sourceLoader({ axios: { post: async (...args) => { requests.push(args); return imageResponse(); } } });
    const options = {
      geminiModel: model, colorCount: 7, colorPalette: palette, style: 'chibi', detectedAngle: 'front',
      hint: 'Make the left ear shorter', userDescription: 'Edited description',
      imageAnalysis: { promptDescription: 'Old description', colorPalette: palette },
    };
    const { generateStyledReference } = load('gemini/styled-reference-generator.ts');
    const result = await generateStyledReference('source', 'image/png', options);
    assert.deepEqual(Array.from(result.colorPalette), palette);
    assert.notEqual(result.imageBase64, 'discard');
    const { generateCompositeView } = load('gemini/composite-view-generator.ts');
    const composite = await generateCompositeView('source', 'image/png', { ...options, selectedStyle: options.style });
    assert.equal((await sharp(Buffer.from(composite.front.imageBase64, 'base64')).metadata()).width, 512);
    const { MultiViewGenerator } = load('gemini/multi-view-generator.ts');
    const generator = new MultiViewGenerator('test-key', 'simplified-mesh', options.userDescription, options.imageAnalysis, model, options.style, options);
    const corrected = await generator.generateSingleViewFromReference('source', 'image/png', 'front', 'front', palette, options.hint);
    assert.notEqual(corrected.imageBase64, 'discard');
    await generator.generateMeshView('source', 'image/png', 'left', options.hint);
    assert.equal(requests.length, 4);
    for (const [url, body] of requests) {
      assert.ok(url.endsWith(`/${apiModel}:generateContent`));
      const prompt = body.contents[0].parts.find((part) => part.text).text;
      assert.match(prompt, /Use 3 subject colors/);
      assert.equal(prompt.match(/USER COLOR REQUIREMENTS ===\nUse/g)?.length, 1);
      assert.equal(body.generationConfig.imageConfig.aspectRatio, '1:1');
      for (const color of palette) assert.ok(prompt.includes(color));
    }
    assert.match(requests[2][1].contents[0].parts[1].text, /Make the left ear shorter/);
    assert.match(requests[3][1].contents[0].parts[1].text, /Make the left ear shorter/);
    for (const index of [0, 1, 3]) {
      const prompt = requests[index][1].contents[0].parts[1].text;
      assert.match(prompt, /Edited description/);
      assert.doesNotMatch(prompt, /Old description/);
      assert.match(prompt, /CHIBI/);
    }
    assert.equal(requests[1][1].generationConfig.imageConfig.imageSize, model.includes('pro') ? '2K' : undefined);
  });
}

test('top references fail before any image API call', async () => {
  let calls = 0;
  const load = sourceLoader({ axios: { post: async () => { calls++; return imageResponse(); } } });
  const { generateStyledReference } = load('gemini/styled-reference-generator.ts');
  await assert.rejects(generateStyledReference('source', 'image/png', { detectedAngle: 'top', style: 'none' }), { code: 'failed-precondition' });
  const { MultiViewGenerator } = load('gemini/multi-view-generator.ts');
  const generator = new MultiViewGenerator('test-key');
  await assert.rejects(generator.generateViewsFromStyledReference('source', 'image/png', 'top', []), { code: 'failed-precondition' });
  assert.equal(calls, 0);
});

test('crop preserves native pixels, quadrant order and rejects distorted boards', async () => {
  const { cropCompositeView } = sourceLoader()('gemini/image-cropper.ts');
  const colors = ['#FF0000', '#00FF00', '#0000FF', '#FFFF00'];
  const quadrants = await Promise.all(colors.map((background) => sharp({ create: { width: 16, height: 16, channels: 3, background } }).png().toBuffer()));
  const board = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#000000' } }).composite(quadrants.map((input, i) => ({ input, left: i % 2 * 16, top: Math.floor(i / 2) * 16 }))).png().toBuffer();
  const crops = await cropCompositeView(board);
  for (const [index, angle] of ['front', 'back', 'left', 'right'].entries()) {
    const { data, info } = await sharp(crops[angle]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const expected = await sharp(quadrants[index]).raw().toBuffer();
    assert.equal(info.width, 16);
    assert.equal(info.height, 16);
    assert.deepEqual(data, expected);
  }
  for (const [width, height] of [[31, 31], [64, 32]]) {
    const malformed = await sharp({ create: { width, height, channels: 3, background: '#FFFFFF' } }).png().toBuffer();
    await assert.rejects(cropCompositeView(malformed), { code: 'failed-precondition' });
  }
});

function firestoreFixture(pipeline) {
  const docs = new Map([['pipelines/p1', pipeline], ['users/u1', { credits: 100, tier: 'premium' }]]);
  let nextId = 0;
  let transactionQueue = Promise.resolve();
  const timestamp = (millis) => ({ toMillis: () => millis });
  function copy(value) {
    if (!value || typeof value !== 'object' || value.toMillis) return value;
    if (Array.isArray(value)) return value.map(copy);
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, copy(child)]));
  }
  function update(id, changes) {
    const doc = copy(docs.get(id) || {});
    for (const [key, value] of Object.entries(changes)) {
      const parts = key.split('.');
      let target = doc;
      for (const part of parts.slice(0, -1)) target = target[part] ||= {};
      const last = parts.at(-1);
      if (value?.deleteField) delete target[last];
      else if (value?.increment !== undefined) target[last] = (target[last] || 0) + value.increment;
      else target[last] = copy(value);
    }
    docs.set(id, doc);
  }
  const db = {
    collection: (collection) => ({ doc: (id = `attempt${++nextId}`) => ({
      id, path: `${collection}/${id}`,
      async get() { return { ref: this, exists: docs.has(`${collection}/${id}`), data: () => copy(docs.get(`${collection}/${id}`)) }; },
      update: async (changes) => update(`${collection}/${id}`, changes),
      set: async (value) => docs.set(`${collection}/${id}`, copy(value)),
    }) }),
    runTransaction(fn) {
      const result = transactionQueue.then(async () => {
        const writes = [];
        const transaction = {
          get: (ref) => ref.get(),
          update: (ref, changes) => writes.push(() => update(ref.path, changes)),
          set: (ref, value) => writes.push(() => docs.set(ref.path, copy(value))),
        };
        const value = await fn(transaction);
        writes.forEach((write) => write());
        return value;
      });
      transactionQueue = result.catch(() => {});
      return result;
    },
  };
  const firestore = Object.assign(() => db, {
    Timestamp: { now: () => timestamp(Date.now()), fromMillis: timestamp },
    FieldValue: { serverTimestamp: () => timestamp(Date.now()), delete: () => ({ deleteField: true }), increment: (increment) => ({ increment }), arrayUnion: (...items) => items },
  });
  return { docs, db, firestore };
}

function pipelineFixture(overrides = {}) {
  const meshImages = Object.fromEntries(['front', 'back', 'left', 'right'].map((angle) => [angle, { url: `old-${angle}`, storagePath: `original/${angle}.png`, colorPalette: palette }]));
  return { userId: 'u1', status: 'images-ready', creditsCharged: { views: 5, mesh: 0, texture: 0 }, settings: { selectedStyle: 'none', geminiModel: 'gemini-3-pro-image-preview', colorCount: 3 }, inputImages: [{ url: 'original' }], imageAnalysis: { detectedViewAngle: 'front', colorPalette: palette }, meshImages, styledReferenceAngle: 'front', regenerationsUsed: 0, ...overrides };
}
const context = { auth: { uid: 'u1', token: { email_verified: true } } };
function pipelineHarness(pipeline, generateView = async () => ({ imageBase64: 'new', mimeType: 'image/png', colorPalette: palette }), dependencyOverrides = {}) {
  const fixture = firestoreFixture(pipeline);
  const calls = [];
  const uploads = [];
  const generator = { generateSingleViewFromReference: async (...args) => { calls.push(args); return generateView(...args); }, generateMeshView: async (...args) => { calls.push(args); return generateView(...args); } };
  const unusedProvider = {};
  const overrides = {
    'firebase-admin': { firestore: fixture.firestore },
    '../gemini/multi-view-generator': { createMultiViewGenerator: () => generator },
    '../gemini/styled-reference-generator': { generateStyledReference: async () => { throw new Error('Unexpected whole-reference generation'); } },
    '../gemini/composite-view-generator': { generateCompositeView: async () => { throw new Error('Unexpected composite generation'); } },
    '../providers/meshy/client': unusedProvider,
    '../providers/tripo/client': unusedProvider,
    '../providers/hunyuan/client': unusedProvider,
    '../providers/meshy/retexture': unusedProvider,
    '../providers/factory': unusedProvider,
    '../utils/credits': {},
    '../rodin/client': unusedProvider,
    '../utils/storage-validation': { downloadValidatedImageAsBase64: async (url) => ({ base64: url, mimeType: 'image/png' }) },
    '../storage': { uploadBase64: async (base64, storagePath) => { uploads.push(storagePath); return `new-${storagePath}`; } },
    ...dependencyOverrides,
  };
  const load = sourceLoader(overrides);
  return { ...fixture, calls, uploads, api: load('handlers/pipeline.ts'), load };
}

test('top pipeline is rejected before debit, preserving a recoverable draft', async () => {
  const harness = pipelineHarness(pipelineFixture({ status: 'draft', imageAnalysis: { detectedViewAngle: 'top', colorPalette: palette } }));
  await assert.rejects(harness.api.generatePipelineImages({ pipelineId: 'p1' }, context), { code: 'failed-precondition' });
  assert.equal(harness.docs.get('users/u1').credits, 100);
  assert.equal(harness.docs.get('pipelines/p1').status, 'draft');
  assert.equal(harness.calls.length, 0);
});

test('draft edits survive two-phase generation with the expected model, charge, and four stored views', async () => {
  const options = [];
  const harness = pipelineHarness(pipelineFixture({ status: 'draft', meshImages: {} }), undefined, {
    '../gemini/styled-reference-generator': {
      generateStyledReference: async (_data, _type, config) => {
        options.push(config);
        return { sourceAngle: config.detectedAngle, colorPalette: config.colorPalette, imageBase64: 'source', mimeType: 'image/png' };
      },
    },
    '../gemini/multi-view-generator': {
      createMultiViewGenerator: (_mode, userDescription, _analysis, geminiModel, selectedStyle, colors) => ({
        async generateViewsFromStyledReference(data, _type, sourceAngle) {
          options.push({ userDescription, geminiModel, style: selectedStyle, ...colors });
          assert.equal(data, 'source');
          assert.equal(sourceAngle, 'left');
          return Object.fromEntries(['front', 'back', 'right'].map((angle) => [angle, { imageBase64: angle, mimeType: 'image/png' }]));
        },
      }),
    },
  });
  const edit = {
    pipelineId: 'p1', userDescription: 'Edited description', selectedStyle: 'chibi', geminiModel: 'gemini-2.5-flash',
    imageAnalysis: { detectedViewAngle: 'left', colorPalette: ['#aa3344', '#AA3344', ...palette] },
  };
  await harness.api.updatePipelineAnalysis(edit, context);
  await harness.api.generatePipelineImages({ pipelineId: 'p1' }, context);
  for (const config of options) {
    assert.equal(config.geminiModel, 'gemini-2.5-flash-image');
    assert.equal(config.style, 'chibi');
    assert.equal(config.userDescription, edit.userDescription);
    assert.equal(config.colorCount, 4);
    assert.deepEqual(Array.from(config.colorPalette), ['#AA3344', ...palette]);
  }
  const pipeline = harness.docs.get('pipelines/p1');
  assert.equal(options.length, 2);
  assert.equal(pipeline.settings.colorCount, 4);
  assert.equal(pipeline.status, 'images-ready');
  assert.equal(pipeline.styledReferenceAngle, 'left');
  assert.deepEqual(Object.keys(pipeline.meshImages).sort(), ['back', 'front', 'left', 'right']);
  assert.equal(new Set(harness.uploads).size, 4);
  assert.equal(harness.docs.get('users/u1').credits, 97);
  await assert.rejects(harness.api.updatePipelineAnalysis(edit, context), { code: 'failed-precondition' });
});

test('clearing one or two swatches restores a valid default, including stale draft counts', async () => {
  const harness = pipelineHarness(pipelineFixture({ status: 'draft' }));
  const edit = (colorPalette) => harness.api.updatePipelineAnalysis({
    pipelineId: 'p1', imageAnalysis: { detectedViewAngle: 'front', colorPalette },
  }, context);
  for (const count of [1, 2]) {
    await edit(palette.slice(0, count));
    assert.equal(harness.docs.get('pipelines/p1').settings.colorCount, count);
    await edit([]);
    assert.equal(harness.docs.get('pipelines/p1').settings.colorCount, 7);
  }
  harness.docs.get('pipelines/p1').settings.colorCount = 1;
  await edit([]);
  assert.equal(harness.docs.get('pipelines/p1').settings.colorCount, 7);
  harness.docs.get('pipelines/p1').settings.colorCount = 9;
  await edit([]);
  assert.equal(harness.docs.get('pipelines/p1').settings.colorCount, 9);
  await harness.api.resetPipelineStep({ pipelineId: 'p1', targetStep: 'images-ready', keepResults: true }, context);
  await harness.api.regeneratePipelineImage({ pipelineId: 'p1', angle: 'front', viewType: 'mesh' }, context);
  assert.equal(harness.calls.length, 1);
});

test('retaining Flash views while changing a draft to Pro cannot unlock Pro corrections', async () => {
  const harness = pipelineHarness(pipelineFixture({
    creditsCharged: { views: 3 }, settings: { geminiModel: 'gemini-2.5-flash-image' },
  }));
  const reset = (targetStep) => harness.api.resetPipelineStep({ pipelineId: 'p1', targetStep, keepResults: true }, context);
  await reset('draft');
  await harness.api.updatePipelineAnalysis({
    pipelineId: 'p1', imageAnalysis: { colorPalette: palette }, geminiModel: 'gemini-3-pro-image-preview',
  }, context);
  await reset('images-ready');
  const correct = () => harness.api.regeneratePipelineImage({ pipelineId: 'p1', angle: 'front', viewType: 'mesh' }, context);
  await assert.rejects(correct(), { code: 'failed-precondition' });
  assert.equal(harness.docs.get('pipelines/p1').regenerationsUsed, 0);
  assert.equal(harness.calls.length, 0);
  harness.docs.get('pipelines/p1').settings.geminiModel = 'gemini-2.5-flash-image';
  await correct();
  assert.equal(harness.calls.length, 1);
});

test('reset cannot skip a paid step and incomplete images cannot unlock free corrections', async () => {
  const harness = pipelineHarness(pipelineFixture({ status: 'draft', meshImages: {} }));
  for (const targetStep of ['images-ready', 'mesh-ready']) {
    await assert.rejects(harness.api.resetPipelineStep({ pipelineId: 'p1', targetStep, keepResults: true }, context),
      { code: 'failed-precondition' });
  }
  const pipeline = harness.docs.get('pipelines/p1');
  assert.equal(pipeline.status, 'draft');
  pipeline.status = 'images-ready';
  await assert.rejects(harness.api.regeneratePipelineImage({ pipelineId: 'p1', angle: 'front', viewType: 'mesh' }, context),
    { code: 'failed-precondition' });
  assert.equal(pipeline.regenerationsUsed, 0);
  assert.equal(harness.calls.length, 0);
});

test('unsupported colors, malformed IDs, and tier downgrades are rejected before charging or consuming a correction', async () => {
  const harness = pipelineHarness(pipelineFixture());
  const request = { pipelineId: 'p1', angle: 'back', viewType: 'mesh' };
  const pipeline = harness.docs.get('pipelines/p1');
  await assert.rejects(harness.api.generatePipelineImages({ pipelineId: 'a/b/c' }, context), { code: 'invalid-argument' });
  await assert.rejects(harness.api.regeneratePipelineImage({ ...request, hint: 'x'.repeat(101) }, context), { code: 'invalid-argument' });
  for (const colorPalette of [['not hex'], Array(13).fill('#AA00BB')]) {
    pipeline.imageAnalysis.colorPalette = colorPalette;
    await assert.rejects(harness.api.generatePipelineImages(request, context), { code: 'invalid-argument' });
    await assert.rejects(harness.api.regeneratePipelineImage(request, context), { code: 'invalid-argument' });
  }
  pipeline.imageAnalysis.colorPalette = palette;
  harness.docs.get('users/u1').tier = 'free';
  await assert.rejects(harness.api.generatePipelineImages(request, context), { code: 'permission-denied' });
  await assert.rejects(harness.api.regeneratePipelineImage(request, context), { code: 'permission-denied' });
  assert.equal(harness.docs.get('users/u1').credits, 100);
  assert.equal(harness.docs.get('pipelines/p1').regenerationsUsed, 0);
  assert.equal(harness.calls.length, 0);
});

test('a draft model change between lookup and transaction requires a fresh credit decision', async () => {
  const harness = pipelineHarness(pipelineFixture({ status: 'draft' }));
  const run = harness.db.runTransaction;
  harness.db.runTransaction = (callback) => {
    harness.docs.get('pipelines/p1').settings.geminiModel = 'gemini-2.5-flash-image';
    return run(callback);
  };
  await assert.rejects(harness.api.generatePipelineImages({ pipelineId: 'p1' }, context), { code: 'aborted' });
  assert.equal(harness.docs.get('users/u1').credits, 100);
  assert.equal(harness.docs.get('pipelines/p1').status, 'draft');
});

test('correcting the reference changes only that view and passes its hint', async () => {
  const original = pipelineFixture();
  const harness = pipelineHarness(original);
  const result = await harness.api.regeneratePipelineImage({ pipelineId: 'p1', viewType: 'mesh', angle: 'front', hint: 'Shorten left ear' }, context);
  const current = harness.docs.get('pipelines/p1');
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.calls[0][0], 'old-front');
  assert.equal(harness.calls[0][2], 'front');
  assert.equal(harness.calls[0][3], 'front');
  assert.equal(harness.calls[0][5], 'Shorten left ear');
  assert.equal(result.regeneratedAllViews, false);
  assert.equal(current.regenerationsUsed, 1);
  assert.equal(current.regenerationClaim, undefined);
  assert.match(harness.uploads[0], /\/views\/attempt\d+\/mesh_front\.png$/);
  for (const angle of ['back', 'left', 'right']) assert.deepEqual(current.meshImages[angle], original.meshImages[angle]);
});

test('a failed provider call preserves existing images but still uses a correction attempt', async () => {
  const original = pipelineFixture({ regenerationsUsed: 3 });
  const harness = pipelineHarness(original, async () => { throw new Error('Provider unavailable'); });
  await assert.rejects(harness.api.regeneratePipelineImage({ pipelineId: 'p1', viewType: 'mesh', angle: 'left' }, context), { code: 'internal' });
  const current = harness.docs.get('pipelines/p1');
  assert.equal(current.regenerationsUsed, 4);
  assert.equal(current.regenerationClaim, undefined);
  assert.deepEqual(current.meshImages, original.meshImages);
  assert.equal(harness.uploads.length, 0);
});

test('active correction blocks another correction and full generation/reset actions until commit', async () => {
  let finish;
  const waiting = new Promise((resolve) => { finish = resolve; });
  const harness = pipelineHarness(pipelineFixture(), async () => { await waiting; return { imageBase64: 'new', mimeType: 'image/png' }; });
  const first = harness.api.regeneratePipelineImage({ pipelineId: 'p1', viewType: 'mesh', angle: 'front' }, context);
  while (!harness.calls.length) await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(harness.api.regeneratePipelineImage({ pipelineId: 'p1', viewType: 'mesh', angle: 'left' }, context), { code: 'failed-precondition' });
  await assert.rejects(harness.api.generatePipelineImages({ pipelineId: 'p1' }, context), { code: 'failed-precondition' });
  await assert.rejects(harness.api.resetPipelineStep({ pipelineId: 'p1', targetStep: 'draft', keepResults: false }, context), { code: 'failed-precondition' });
  assert.equal(harness.docs.get('users/u1').credits, 100);
  finish();
  await first;
  assert.equal(harness.docs.get('pipelines/p1').regenerationsUsed, 1);
});

test('failed correction can be retried within the four attempt limit', async () => {
  let attempts = 0;
  const harness = pipelineHarness(pipelineFixture({ regenerationsUsed: 2 }), async () => {
    if (++attempts === 1) throw new Error('Temporary provider failure');
    return { imageBase64: 'new', mimeType: 'image/png', colorPalette: palette };
  });
  const request = { pipelineId: 'p1', viewType: 'mesh', angle: 'left' };
  await assert.rejects(harness.api.regeneratePipelineImage(request, context));
  await harness.api.regeneratePipelineImage(request, context);
  assert.equal(harness.docs.get('pipelines/p1').regenerationsUsed, 4);
  await assert.rejects(harness.api.regeneratePipelineImage(request, context), { code: 'resource-exhausted' });
  assert.equal(harness.calls.length, 2);
});

test('expired correction lease is reclaimable with a new attempt', async () => {
  const harness = pipelineHarness(pipelineFixture({ regenerationClaim: { token: 'crashed-request', expiresAt: { toMillis: () => Date.now() - 1000 } } }));
  await harness.api.regeneratePipelineImage({ pipelineId: 'p1', viewType: 'mesh', angle: 'back' }, context);
  assert.equal(harness.docs.get('pipelines/p1').regenerationsUsed, 1);
  assert.equal(harness.docs.get('pipelines/p1').regenerationClaim, undefined);
});

test('a hint edits the accepted angle, while a fresh generation can use a different reference', async () => {
  const harness = pipelineHarness(pipelineFixture());
  const request = { pipelineId: 'p1', viewType: 'mesh', angle: 'right' };
  await harness.api.regeneratePipelineImage({ ...request, hint: '  Hide the tag ' }, context);
  assert.equal(harness.calls[0][0], 'old-right');
  assert.equal(harness.calls[0][5], 'Hide the tag');
  await harness.api.regeneratePipelineImage(request, context);
  assert.equal(harness.calls[1][0], 'old-front');
  assert.equal(harness.calls[1][3], 'right');
  assert.notEqual(harness.uploads[0], harness.uploads[1]);
});

test('an admin preview cannot overwrite a previously confirmed image until approved', async () => {
  const harness = pipelineHarness(pipelineFixture());
  const admin = harness.load('handlers/admin.ts');
  const request = { pipelineId: 'p1', viewType: 'mesh', angle: 'front' };
  await assert.rejects(admin.adminRegeneratePipelineImage(request, context), { code: 'permission-denied' });
  harness.docs.get('users/u1').role = 'admin';
  await admin.adminRegeneratePipelineImage(request, context);
  assert.equal(harness.docs.get('pipelines/p1').meshImages.front.url, 'old-front');
  await admin.adminConfirmPreview({ ...request, targetField: 'meshImages' }, context);
  await admin.adminRegeneratePipelineImage(request, context);
  const pipeline = harness.docs.get('pipelines/p1');
  assert.notEqual(harness.uploads[0], harness.uploads[1]);
  assert.equal(pipeline.meshImages.front.storagePath, harness.uploads[0]);
  assert.equal(pipeline.adminPreview.meshImages.front.storagePath, harness.uploads[1]);
  const stale = { ...request, targetField: 'meshImages', expectedStoragePath: harness.uploads[0] };
  await assert.rejects(admin.adminConfirmPreview(stale, context), { code: 'aborted' });
  await assert.rejects(admin.adminRejectPreview(stale, context), { code: 'aborted' });
  assert.equal(harness.docs.get('pipelines/p1').adminPreview.meshImages.front.storagePath, harness.uploads[1]);
  assert.equal(harness.docs.get('users/u1').credits, 100);
});

test('overlapping admin requests reserve only one provider call and release the claim on failure', async () => {
  let reject;
  const waiting = new Promise((_resolve, fail) => { reject = fail; });
  const harness = pipelineHarness(pipelineFixture(), async () => waiting);
  const api = harness.load('handlers/admin.ts');
  harness.docs.get('users/u1').role = 'admin';
  const request = { pipelineId: 'p1', viewType: 'mesh', angle: 'left' };
  const first = api.adminRegeneratePipelineImage(request, context);
  while (!harness.calls.length) await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(api.adminRegeneratePipelineImage(request, context), { code: 'failed-precondition' });
  await assert.rejects(api.adminStartPipelineMesh({ pipelineId: 'p1', provider: 'meshy' }, context), { code: 'failed-precondition' });
  await assert.rejects(harness.api.regeneratePipelineImage(request, context), { code: 'failed-precondition' });
  reject(new Error('Provider unavailable'));
  await assert.rejects(first, { code: 'internal' });
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.docs.get('pipelines/p1').adminPreviewClaim, undefined);
});

test('unchanged processing polls do not write and obsolete model uploads cannot replace a newer task', async () => {
  let status = 'processing';
  const removed = [];
  const provider = {
    checkStatus: async () => ({ status }),
    getDownloadUrls: async () => ({ files: [{ name: 'model.glb', url: 'mock' }] }),
    downloadModel: async () => Buffer.from('model'),
  };
  const original = pipelineFixture({ adminPreview: { taskId: 'old', provider: 'meshy', taskStatus: 'processing' } });
  const harness = pipelineHarness(original, undefined, {
    '../providers/factory': { ProviderFactory: { getProvider: () => provider } },
    '../storage': {
      uploadBuffer: async (_buf, path) => { original.adminPreview.taskId = 'new'; return path; },
      deleteFile: async (path) => removed.push(path),
    },
  });
  const api = harness.load('handlers/admin.ts');
  harness.docs.get('users/u1').role = 'admin';
  const check = () => api.adminCheckPreviewStatus({ pipelineId: 'p1' }, context);
  await check();
  assert.equal(harness.docs.get('pipelines/p1'), original);
  status = 'completed';
  await assert.rejects(check(), { code: 'aborted' });
  assert.equal(removed.length, 1);
  assert.equal(harness.docs.get('pipelines/p1').adminPreview.taskId, 'new');
  assert.equal(harness.docs.get('pipelines/p1').adminPreview.meshUrl, undefined);
});

test('review conflicts surface as callable aborted errors for both accept and discard', async () => {
  const harness = pipelineHarness(pipelineFixture({ adminPreview: { meshImages: { front: { storagePath: 'preview.png' } } } }));
  harness.docs.get('users/u1').role = 'admin';
  const collection = harness.db.collection;
  harness.db.collection = (name) => name !== 'pipelines' ? collection(name) : {
    doc: (id) => ({ ...collection(name).doc(id), update: async () => { throw { code: 9 }; } }),
  };
  const api = harness.load('handlers/admin.ts');
  const request = { pipelineId: 'p1', targetField: 'meshImages', angle: 'front', expectedStoragePath: 'preview.png' };
  for (const review of [api.adminConfirmPreview, api.adminRejectPreview]) {
    await assert.rejects(review(request, context), { code: 'aborted' });
  }
});

test('admin mesh previews use unique paths, require a GLB and poll only active tasks', async () => {
  let polls = 0;
  const provider = {
    checkStatus: async () => { polls++; return { status: 'completed' }; },
    getDownloadUrls: async () => ({ files: polls <= 2 ? [{ name: 'model.glb', url: 'test' }] : [] }),
    downloadModel: async () => Buffer.from('model'),
  };
  const harness = pipelineHarness(pipelineFixture(), undefined, {
    '../providers/factory': { ProviderFactory: { getProvider: () => provider } },
    '../storage': { uploadBuffer: async (_buf, path) => path, getSignedUrlForReference: async (path) => path },
  });
  const api = harness.load('handlers/admin.ts');
  harness.docs.get('users/u1').role = 'admin';
  const request = { pipelineId: 'p1', targetField: 'mesh' };
  for (const taskId of ['first', 'second', 'missing-glb']) {
    harness.docs.get('pipelines/p1').adminPreview = { taskId, provider: 'meshy', taskStatus: 'pending' };
    const result = await api.adminCheckPreviewStatus(request, context);
    assert.equal(result.status, taskId === 'missing-glb' ? 'failed' : 'completed');
    await api.adminCheckPreviewStatus(request, context);
    if (taskId === 'first') {
      await api.adminConfirmPreview(request, context);
      const saved = harness.docs.get('pipelines/p1');
      assert.equal(saved.status, 'mesh-ready');
      assert.equal(saved.meshyMeshTaskId, 'first');
      assert.equal(saved.providerTaskId, 'first');
      assert.equal(saved.meshFormat, 'glb');
    }
    if (taskId === 'second') assert.notEqual(harness.docs.get('pipelines/p1').meshUrl, result.meshUrl);
  }
  assert.equal(polls, 3);
});

test('admin mesh replacement clears old provider tasks and preserves a separate paid texture', async () => {
  const harness = pipelineHarness(pipelineFixture({
    status: 'completed', meshyMeshTaskId: 'old', meshyTextureTaskId: 'old-texture',
    texturedModelUrl: 'paid-texture', adminPreview: {
      taskId: 'new', provider: 'tripo', taskStatus: 'completed', meshUrl: 'new-mesh', meshStoragePath: 'new.glb',
    },
  }));
  const api = harness.load('handlers/admin.ts');
  harness.docs.get('users/u1').role = 'admin';
  const request = { pipelineId: 'p1', targetField: 'mesh', expectedStoragePath: 'new.glb' };
  await assert.rejects(api.adminConfirmPreview(request, context), { code: 'failed-precondition' });
  const original = harness.docs.get('pipelines/p1');
  assert.equal(original.texturedModelUrl, 'paid-texture');
  delete original.texturedModelUrl;
  await api.adminConfirmPreview(request, context);
  const saved = harness.docs.get('pipelines/p1');
  assert.equal(saved.settings.provider, 'tripo');
  assert.equal(saved.providerTaskId, 'new');
  assert.equal(saved.meshyMeshTaskId, undefined);
  assert.equal(saved.meshyTextureTaskId, undefined);
  saved.texturedModelUrl = 'paid-texture';
  await assert.rejects(api.adminStartPipelineMesh({ pipelineId: 'p1' }, context), { code: 'failed-precondition' });
});

for (const operation of ['addCredits', 'deductCredits']) {
  test(`${operation} rejects unsafe or nonpositive amounts and protects balances`, async () => {
    const harness = pipelineHarness(pipelineFixture());
    const api = harness.load('handlers/admin.ts');
    const adjust = (amount) => api[operation]({ targetUserId: 'u1', amount, reason: 'test' }, context);
    await assert.rejects(adjust(1), { code: 'permission-denied' });
    harness.docs.get('users/u1').role = 'admin';
    for (const amount of [undefined, null, 0, -1, 0.25, '10', Infinity, NaN, 2 ** 53]) {
      await assert.rejects(adjust(amount), { code: 'invalid-argument' });
    }
    await assert.rejects(adjust(Number.MAX_SAFE_INTEGER), { code: 'failed-precondition' });
    assert.equal(harness.docs.get('users/u1').credits, 100);
    assert.equal([...harness.docs.keys()].filter((key) => key.startsWith('transactions/')).length, 0);
  });
}

test('concurrent credit changes return committed balances and prevent overdrafts', async () => {
  const harness = pipelineHarness(pipelineFixture());
  const api = harness.load('handlers/admin.ts');
  harness.docs.get('users/u1').role = 'admin';
  const add = () => api.addCredits({ targetUserId: 'u1', amount: 5 }, context);
  const deduct = () => api.deductCredits({ targetUserId: 'u1', amount: 60, reason: ' fix ' }, context);
  const adds = await Promise.all([add(), add()]);
  assert.deepEqual(adds.map((result) => result.newBalance).sort(), [105, 110]);
  const outcomes = await Promise.allSettled([deduct(), deduct()]);
  const success = outcomes.filter((result) => result.status === 'fulfilled');
  assert.equal(success.length, 1);
  assert.equal(success[0].value.previousBalance, 110);
  assert.equal(success[0].value.newBalance, 50);
  assert.equal(harness.docs.get('users/u1').credits, 50);
  const receipts = [...harness.docs].filter(([id]) => id.startsWith('transactions/')).map(([, data]) => data);
  assert.deepEqual(receipts.map((row) => row.amount), [5, 5, -60]);
  assert.equal(receipts.at(-1).reason, 'fix');
});

test('HiTem3D and Tripo keep their own multiview input order and model settings', async () => {
  const requests = [];
  const load = sourceLoader({
    './auth': { HitemAuthManager: class { async getAccessToken() { return 'mock-token'; } } },
    axios: { post: async (url, body) => {
      requests.push(body);
      return { data: { code: url.endsWith('submit-task') ? 200 : 0, data: { task_id: 'mock' } } };
    } },
  });
  const { Hitem3DProvider } = load('providers/hitem3d/client.ts');
  const { TripoProvider } = load('providers/tripo/client.ts');
  const views = ['front_view', 'back_view', 'left_view', 'right_view'];
  const options = { format: 'glb', quality: 'standard', providerOptions: { hitem3d: { resolution: 512 } } };
  await new Hitem3DProvider('mock', 'mock').generateFromMultipleImages(views.map((v) => Buffer.from(v)), options);
  await new TripoProvider('mock').generateFromUrls(views, options);
  const multipart = requests[0].getBuffer().toString();
  assert.deepEqual(multipart.match(/\w+_view/g), views);
  assert.match(multipart, /hitem3dv1\.5/);
  assert.match(multipart, /name="multi_images_bit"\s+1111/);
  assert.match(multipart, /name="resolution"\s+512/);
  assert.equal(requests[1].model_version, 'v3.0-20250812');
  assert.deepEqual(Array.from(requests[1].files, ({ url }) => url), ['front_view', 'left_view', 'back_view', 'right_view']);
});

test('Meshy v1 multi-image requests use Meshy 6 Lite and preserve mesh-only and precision settings', async () => {
  const calls = [];
  const load = sourceLoader({ axios: { post: async (url, body) => {
    calls.push({ url, body });
    return { data: { result: 'test-task-id' } };
  } } });
  const { MeshyProvider } = load('providers/meshy/client.ts');
  const meshy = new MeshyProvider('test-key');
  const images = [Buffer.from('front'), Buffer.from('left')];
  const quality = { quality: 'standard', format: 'glb' };
  await meshy.generateMeshOnlyFromUrls(['front', 'back', 'left', 'right'], { ...quality, precision: 'high' });
  await meshy.generateMeshOnly(images, quality);
  await meshy.generateFromMultipleImages(images, quality);
  assert.equal(calls.length, 3);
  for (const { url, body } of calls) {
    assert.ok(url.endsWith('/openapi/v1/multi-image-to-3d'));
    assert.equal(body.ai_model, 'meshy-6-lite');
  }
  assert.deepEqual(calls.map(({ body }) => body.should_texture), [false, false, true]);
  assert.deepEqual(calls.map(({ body }) => body.should_remesh), [false, true, true]);
});

test('late correction cannot overwrite images after losing its reservation', async () => {
  let finish;
  const waiting = new Promise((resolve) => { finish = resolve; });
  const original = pipelineFixture();
  const harness = pipelineHarness(original, async () => { await waiting; return { imageBase64: 'new', mimeType: 'image/png' }; });
  const attempt = harness.api.regeneratePipelineImage({ pipelineId: 'p1', viewType: 'mesh', angle: 'front' }, context);
  while (!harness.calls.length) await new Promise((resolve) => setImmediate(resolve));
  const current = harness.docs.get('pipelines/p1');
  current.regenerationClaim = { token: 'new-request', expiresAt: { toMillis: () => Date.now() + 1000 } };
  finish();
  await assert.rejects(attempt, { code: 'aborted' });
  assert.equal(harness.docs.get('pipelines/p1').regenerationClaim.token, 'new-request');
  assert.deepEqual(harness.docs.get('pipelines/p1').meshImages, original.meshImages);
  assert.equal(harness.docs.get('pipelines/p1').regenerationsUsed, 1);
});

test('failed image generation refunds once and a successful retry charges only its completed attempt', async () => {
  let attempts = 0;
  const original = pipelineFixture({ status: 'draft', imageAnalysis: { colorPalette: palette }, creditsCharged: { mesh: 6, texture: 10 } });
  const harness = pipelineHarness(original, undefined, {
    '../gemini/composite-view-generator': {
      generateCompositeView: async () => {
        if (++attempts === 1) throw new Error('Provider unavailable');
        return Object.fromEntries(['front', 'back', 'left', 'right'].map((angle) => [angle, { imageBase64: angle, mimeType: 'image/png' }]));
      },
    },
  });
  await assert.rejects(harness.api.generatePipelineImages({ pipelineId: 'p1' }, context), { code: 'internal' });
  const failed = harness.docs.get('pipelines/p1');
  assert.equal(harness.docs.get('users/u1').credits, 100);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.errorStep, 'generating-images');
  assert.deepEqual(failed.creditsCharged, { views: 0, mesh: 6, texture: 10 });
  assert.deepEqual(failed.meshImages, original.meshImages);
  await harness.api.generatePipelineImages({ pipelineId: 'p1' }, context);
  const completed = harness.docs.get('pipelines/p1');
  assert.equal(harness.docs.get('users/u1').credits, 95);
  assert.equal(completed.status, 'images-ready');
  assert.equal(completed.error, undefined);
  assert.equal(completed.creditsCharged.views, 5);
  const receipts = [...harness.docs.entries()].filter(([key]) => key.startsWith('transactions/')).map(([, receipt]) => receipt);
  assert.deepEqual(receipts.map(({ type, amount }) => ({ type, amount })), [
    { type: 'consume', amount: -5 }, { type: 'bonus', amount: 5 }, { type: 'consume', amount: -5 },
  ]);
});

test('late image failure cannot refund or overwrite a step that already changed status', async () => {
  const harness = pipelineHarness(pipelineFixture({ status: 'draft', imageAnalysis: { colorPalette: palette }, creditsCharged: { mesh: 0, texture: 0 } }), undefined, {
    '../gemini/composite-view-generator': {
      generateCompositeView: async () => {
        harness.docs.get('pipelines/p1').status = 'images-ready';
        throw new Error('Late failure after another worker completed');
      },
    },
  });
  await assert.rejects(harness.api.generatePipelineImages({ pipelineId: 'p1' }, context), { code: 'internal' });
  const current = harness.docs.get('pipelines/p1');
  assert.equal(current.status, 'images-ready');
  assert.equal(current.creditsCharged.views, 5);
  assert.equal(harness.docs.get('users/u1').credits, 95);
  assert.equal([...harness.docs.values()].filter((doc) => doc.type === 'bonus').length, 0);
});

test('an unavailable refund transaction preserves the debit and charged state for reconciliation', async () => {
  const harness = pipelineHarness(pipelineFixture({ status: 'draft', imageAnalysis: { colorPalette: palette }, creditsCharged: { mesh: 0, texture: 0 } }));
  const runTransaction = harness.db.runTransaction.bind(harness.db);
  let transactions = 0;
  harness.db.runTransaction = (callback) => {
    if (++transactions === 2) return Promise.reject(new Error('Refund transaction unavailable'));
    return runTransaction(callback);
  };
  await assert.rejects(harness.api.generatePipelineImages({ pipelineId: 'p1' }, context), { code: 'internal' });
  const current = harness.docs.get('pipelines/p1');
  assert.equal(harness.docs.get('users/u1').credits, 95);
  assert.equal(current.creditsCharged.views, 5);
  assert.equal(current.status, 'generating-images');
  assert.equal([...harness.docs.values()].filter((doc) => doc.type === 'bonus').length, 0);
});

for (const [step, field, amount] of [['mesh', 'mesh', 6], ['texture', 'texture', 10]]) {
  test(`${step} failure refunds and clears only its own charged field`, async () => {
    const harness = pipelineHarness(pipelineFixture({
      status: step === 'mesh' ? 'images-ready' : 'mesh-ready',
      creditsCharged: { views: 5, mesh: 6, texture: 10 },
      meshyMeshTaskId: 'completed-mesh',
      imageAnalysis: undefined,
    }), undefined, {
      '../utils/storage-validation': { assertUserStorageReference: (url) => ({ storagePath: url }) },
      '../storage': { getSignedUrlForReference: async (storagePath) => storagePath },
      '../providers/factory': {
        isValidProvider: (provider) => provider === 'hitem3d',
        ProviderFactory: { getProvider: () => { throw new Error('Mesh provider unavailable'); } },
      },
      '../providers/meshy/retexture': {
        createMeshyRetextureClient: () => ({ createFromMeshTask: async () => { throw new Error('Texture provider unavailable'); } }),
      },
    });
    const request = () => step === 'mesh'
      ? harness.api.startPipelineMesh({ pipelineId: 'p1', provider: 'hitem3d' }, context)
      : harness.api.startPipelineTexture({ pipelineId: 'p1' }, context);
    await assert.rejects(request(), { code: 'internal' });
    const current = harness.docs.get('pipelines/p1');
    assert.equal(current.status, 'failed');
    assert.equal(current.errorStep, `generating-${step}`);
    assert.deepEqual(current.creditsCharged, { views: 5, mesh: 6, texture: 10, [field]: 0 });
    assert.equal(harness.docs.get('users/u1').credits, 100);
    const refunds = [...harness.docs.values()].filter((doc) => doc.type === 'bonus');
    assert.equal(refunds.length, 1);
    assert.equal(refunds[0].amount, amount);
  });
}
