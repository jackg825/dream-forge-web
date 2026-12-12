import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/hooks/useAuth.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

// Run the real callbacks with independent state and effects for each consumer.
function setup(claim = async () => {}) {
  const auth = { currentUser: null };
  const listeners = [];
  const profiles = [];
  const retries = [];
  const exports = {};
  let state;
  let index;
  const modules = {
    react: {
      useCallback: fn => fn,
      useState(initial) {
        const slots = state;
        const i = index++;
        if (!(i in slots)) slots[i] = initial;
        return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
      },
      useEffect(fn, deps) {
        const i = index++;
        if (state[i] && state[i].dep === deps[0]) return;
        state[i]?.cleanup?.();
        state[i] = { dep: deps[0], cleanup: fn() };
      },
    },
    '@/lib/firebase': { auth, db: {}, functions: {}, isFirebaseReady: () => true },
    'firebase/auth': { onAuthStateChanged: (_, fn) => { listeners.push(fn); return () => {}; } },
    'firebase/functions': { httpsCallable: () => claim },
    'firebase/firestore': {
      doc: (_db, _collection, uid) => uid,
      onSnapshot(uid, next, error) { profiles.push({ uid, next, error }); return () => {}; },
    },
  };
  vm.runInNewContext(compiled, {
    exports, require: id => modules[id], setTimeout: fn => retries.push(fn),
  });
  function mount() {
    const slots = [];
    const render = () => { index = 0; state = slots; return exports.useAuth(); };
    render();
    return render;
  }
  function change(account) {
    auth.currentUser = account;
    listeners.forEach(fn => fn(account));
  }
  return { mount, change, profiles, retries };
}

const account = { uid: 'a', emailVerified: true };
const snapshot = { exists: () => true, data: () => ({ welcomeCreditsGranted: false }) };

test('transient unverified sessions do not subscribe or expose a profile', () => {
  const { mount, change, profiles } = setup();
  const render = mount();
  change({ uid: 'a', emailVerified: false });
  assert.equal(render().firebaseUser, null);
  assert.equal(profiles.length, 0);
  change(null);
  assert.equal(render().error, null);
});

test('observers reject stale data and errors even before effect cleanup', () => {
  const { mount, change, profiles } = setup();
  const render = mount();
  change(account);
  render();
  profiles[0].next(snapshot);
  assert.equal(render().user.uid, 'a');
  change({ uid: 'b', emailVerified: true });
  profiles[0].next(snapshot);
  profiles[0].error(new Error('permission-denied'));
  assert.equal(render().user, null);
  assert.equal(render().error, null);
  assert.equal(render().loading, true);
  profiles[1].next(snapshot);
  profiles[1].error(new Error('permission-denied'));
  assert.equal(render().user, null);
  assert.equal(render().error, 'profile');
  change(null);
  profiles[1].error(new Error('permission-denied'));
  assert.equal(render().error, null);
});

test('concurrent consumers share a single welcome grant and stop retries on sign-out', async () => {
  let calls = 0;
  const { mount, change, profiles, retries } = setup(async () => {
    calls++;
    throw new Error('offline');
  });
  const consumers = [mount(), mount()];
  change(account);
  consumers.forEach(render => render());
  profiles.forEach(profile => profile.next(snapshot));
  await new Promise(setImmediate);
  assert.equal(calls, 1);
  assert.equal(retries.length, 1);
  change(null);
  retries[0]();
  await new Promise(setImmediate);
  assert.equal(calls, 1);
});
