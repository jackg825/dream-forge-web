import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { angles, designPrompt, sampleViews, sheetSize } from '../src/lib/studio.ts';

test('only even square sheets are sliced without rescaling', () => {
  for (const side of [1024, 1254, 2048, 4096]) assert.equal(sheetSize(side, side), side / 2);
  for (const pair of [[1024, 1025], [1255, 1255], [4098, 4098], [512, 512]]) {
    assert.equal(sheetSize(...pair), null);
  }
});

test('the prompt and the sample agree on direction, order, and user details', () => {
  const prompt = designPrompt(' red backpack  ');
  assert.match(prompt, /front.*back.*left.*right/);
  assert.match(prompt, /red backpack\n/);
  assert.doesNotMatch(designPrompt(' '), /Specific features/);
  assert.deepEqual(angles, ['front', 'back', 'left', 'right']);
  for (const angle of angles) assert.ok(fs.existsSync(new URL('../public' + sampleViews[angle], import.meta.url)));
});

test('public agent links and digests match the deployed guides', () => {
  const base = new URL('../public/.well-known/agent-skills/', import.meta.url);
  const { skills } = JSON.parse(fs.readFileSync(new URL('index.json', base)));
  for (const skill of skills) {
    const url = new URL(skill.url);
    assert.equal(url.hostname, 'dreamforge-66998.web.app');
    const body = fs.readFileSync(new URL(url.pathname.split('/').pop(), base));
    assert.equal(skill.digest, 'sha256:' + createHash('sha256').update(body).digest('hex'));
  }
});
