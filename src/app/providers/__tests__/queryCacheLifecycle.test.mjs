import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import ts from 'typescript';

const storage = new Map();
Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  },
});

const moduleCache = new Map();

const loadTypeScriptModule = async (url, mocks = {}) => {
  if (moduleCache.has(url.href)) {
    return moduleCache.get(url.href);
  }

  const source = await readFile(url, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loadedModule = { exports: {} };
  moduleCache.set(url.href, loadedModule.exports);
  const require = createRequire(url);

  new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
      if (Object.hasOwn(mocks, specifier)) {
        return mocks[specifier];
      }

      if (specifier.startsWith('.')) {
        const resolvedUrl = new URL(`${specifier}.ts`, url);
        return loadTypeScriptModuleSync(resolvedUrl, mocks);
      }

      return require(specifier);
    },
    loadedModule,
    loadedModule.exports
  );

  moduleCache.set(url.href, loadedModule.exports);
  return loadedModule.exports;
};

const loadTypeScriptModuleSync = (url, mocks) => {
  const cachedModule = moduleCache.get(url.href);
  if (cachedModule) return cachedModule;

  const require = createRequire(url);
  const source = require('node:fs').readFileSync(url, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loadedModule = { exports: {} };
  moduleCache.set(url.href, loadedModule.exports);

  new Function('require', 'module', 'exports', compiled)(
    (specifier) => {
      if (Object.hasOwn(mocks, specifier)) {
        return mocks[specifier];
      }

      if (specifier.startsWith('.')) {
        return loadTypeScriptModuleSync(new URL(`${specifier}.ts`, url), mocks);
      }

      return require(specifier);
    },
    loadedModule,
    loadedModule.exports
  );

  moduleCache.set(url.href, loadedModule.exports);
  return loadedModule.exports;
};

const authSessionUrl = new URL('../../../shared/auth/authSession.ts', import.meta.url);
const queryPersisterUrl = new URL('../queryPersister.ts', import.meta.url);
const queryCacheLifecycleUrl = new URL('../queryCacheLifecycle.ts', import.meta.url);
const { QueryClient } = createRequire(import.meta.url)('@tanstack/react-query');
const authSession = await loadTypeScriptModule(authSessionUrl);
const { queryPersister } = await loadTypeScriptModule(queryPersisterUrl);
const { clearQueryCache } = await loadTypeScriptModule(queryCacheLifecycleUrl);

let activeQueryClient;
const shotsApi = {
  getShots: async () => [],
  createShot: async () => {
    throw new Error('Test must provide a createShot implementation.');
  },
  deleteShot: async () => {},
};
const shotsHookUrl = new URL('../../../features/shots/hooks/useShotsQuery.ts', import.meta.url);
const { useCreateShot } = await loadTypeScriptModule(shotsHookUrl, {
  '@tanstack/react-query': {
    useQueryClient: () => activeQueryClient,
    useMutation: (options) => options,
    useQuery: (options) => options,
  },
  '../api/shotsApi': { shotsApi },
});

const createMutation = (options) =>
  activeQueryClient.getMutationCache().build(activeQueryClient, options);

const createShot = (id, dateTime) => ({
  id,
  dateTime,
  dosage: 2.5,
  injectionSite: 'abdomen_left',
  sideEffects: [],
  notes: '',
});

const createPersistedClient = () => ({
  timestamp: Date.now(),
  buster: '',
  clientState: {
    mutations: [],
    queries: [{ queryHash: 'weights', queryKey: ['weights'], state: { data: 'health data' } }],
  },
});

const reset = async () => {
  storage.clear();
  authSession.endAuthSession();
  activeQueryClient = new QueryClient();
};

test('logout cancels active queries and a late mutation cannot restore health data after re-login', async () => {
  await reset();
  authSession.startAuthSession();

  const previousShot = createShot('previous', '2026-01-01T10:00:00.000Z');
  activeQueryClient.setQueryData(['shots'], [previousShot]);

  let queryWasCancelled = false;
  const queryPromise = activeQueryClient.fetchQuery({
    queryKey: ['pending'],
    queryFn: ({ signal }) =>
      new Promise((resolve) => {
        signal.addEventListener(
          'abort',
          () => {
            queryWasCancelled = true;
            resolve([]);
          },
          { once: true }
        );
      }),
  });
  void queryPromise.catch(() => {});

  let resolveMutation;
  shotsApi.createShot = () =>
    new Promise((resolve) => {
      resolveMutation = resolve;
    });

  const mutation = createMutation(useCreateShot());
  const mutationPromise = mutation.execute(createShot('late', '2026-02-01T10:00:00.000Z'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(mutation.state.status, 'pending');

  authSession.endAuthSession();
  await clearQueryCache(activeQueryClient);

  assert.equal(queryWasCancelled, true);
  assert.equal(activeQueryClient.getQueryData(['shots']), undefined);
  assert.equal(sessionStorage.getItem('TRACKSY_QUERY_CACHE'), null);

  authSession.startAuthSession();
  resolveMutation(createShot('late', '2026-02-01T10:00:00.000Z'));
  await mutationPromise;

  assert.equal(activeQueryClient.getQueryData(['shots']), undefined);
});

test('clears persisted health data and a subsequent login cannot restore the prior session', async () => {
  await reset();
  const previousSession = authSession.startAuthSession();
  await queryPersister.persistClient(createPersistedClient());

  const stalePersistedValue = sessionStorage.getItem('TRACKSY_QUERY_CACHE');
  assert.ok(stalePersistedValue);

  authSession.endAuthSession();
  activeQueryClient.setQueryData(['weights'], [{ id: 'sensitive' }]);
  await clearQueryCache(activeQueryClient);

  assert.equal(sessionStorage.getItem('TRACKSY_QUERY_CACHE'), null);
  assert.equal(activeQueryClient.getQueryData(['weights']), undefined);

  const nextSession = authSession.startAuthSession();
  assert.notEqual(nextSession, previousSession);
  sessionStorage.setItem('TRACKSY_QUERY_CACHE', stalePersistedValue);

  assert.equal(await queryPersister.restoreClient(), undefined);
  assert.equal(sessionStorage.getItem('TRACKSY_QUERY_CACHE'), null);
});

test('an authenticated mutation updates the cache normally', async () => {
  await reset();
  authSession.startAuthSession();

  const existingShot = createShot('existing', '2026-01-01T10:00:00.000Z');
  const createdShot = createShot('created', '2026-02-01T10:00:00.000Z');
  activeQueryClient.setQueryData(['shots'], [existingShot]);
  shotsApi.createShot = async () => createdShot;

  const mutation = createMutation(useCreateShot());
  await mutation.execute({
    dosage: 2.5,
    dateTime: createdShot.dateTime,
    injectionSite: 'abdomen_left',
    sideEffects: [],
    notes: '',
  });

  assert.deepEqual(
    activeQueryClient.getQueryData(['shots']).map(({ id }) => id),
    ['created', 'existing']
  );
});
