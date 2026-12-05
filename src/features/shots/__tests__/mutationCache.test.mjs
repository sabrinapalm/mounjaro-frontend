import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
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
    clear: () => storage.clear(),
  },
});

const moduleCache = new Map();
const loadTypeScriptModule = (url, mocks = {}) => {
  if (moduleCache.has(url.href)) {
    return moduleCache.get(url.href);
  }

  const compiled = ts.transpileModule(readFileSync(url, 'utf8'), {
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
        for (const extension of ['.ts', '.tsx']) {
          const resolvedUrl = new URL(`${specifier}${extension}`, url);
          if (existsSync(resolvedUrl)) {
            return loadTypeScriptModule(resolvedUrl);
          }
        }
      }

      return require(specifier);
    },
    loadedModule,
    loadedModule.exports
  );

  moduleCache.set(url.href, loadedModule.exports);
  return loadedModule.exports;
};

const { QueryClient, QueryObserver } = createRequire(import.meta.url)('@tanstack/react-query');
const authSession = loadTypeScriptModule(
  new URL('../../../shared/auth/authSession.ts', import.meta.url)
);

let activeQueryClient;
const shotsApi = {
  getShots: async () => [],
  createShot: async () => {
    throw new Error('Test must provide a createShot implementation.');
  },
  deleteShot: async () => {},
};
const weightsApi = {
  getWeights: async () => [],
  createWeight: async () => {
    throw new Error('Test must provide a createWeight implementation.');
  },
  deleteWeight: async () => {},
};

const queryHookMocks = {
  '@tanstack/react-query': {
    useQueryClient: () => activeQueryClient,
    useMutation: (options) => options,
    useQuery: (options) => options,
  },
};

const { useCreateShot, useDeleteShot } = loadTypeScriptModule(
  new URL('../hooks/useShotsQuery.ts', import.meta.url),
  { ...queryHookMocks, '../api/shotsApi': { shotsApi } }
);
const { useCreateWeight, useDeleteWeight } = loadTypeScriptModule(
  new URL('../../weight/hooks/useWeightsQuery.ts', import.meta.url),
  { ...queryHookMocks, '../api/weightsApi': { weightsApi } }
);

const shot = (id, dateTime) => ({
  id,
  dateTime,
  dosage: 2.5,
  injectionSite: 'abdomen_left',
  sideEffects: [],
  notes: '',
});
const weight = (id, dateTime, value) => ({ id, dateTime, weight: value });

const reset = () => {
  storage.clear();
  authSession.endAuthSession();
  authSession.startAuthSession();
  activeQueryClient = new QueryClient();
};

const executeMutation = (options, variables) => {
  const mutation = activeQueryClient.getMutationCache().build(activeQueryClient, options);
  return mutation.execute(variables);
};

const observeCachedCollection = (queryKey, data) => {
  let fetchCount = 0;
  activeQueryClient.setQueryData(queryKey, data);
  const observer = new QueryObserver(activeQueryClient, {
    queryKey,
    queryFn: async () => {
      fetchCount += 1;
      return data;
    },
    staleTime: Number.POSITIVE_INFINITY,
  });
  const unsubscribe = observer.subscribe(() => {});

  return {
    get data() {
      return observer.getCurrentResult().data;
    },
    get fetchCount() {
      return fetchCount;
    },
    unsubscribe,
  };
};

test('create mutations update cached collections from server responses without a follow-up GET', async () => {
  await reset();
  const existingShot = shot('shot-old', '2026-01-01T10:00:00.000Z');
  const createdShot = shot('shot-new', '2026-02-01T10:00:00.000Z');
  const shots = observeCachedCollection(['shots'], [existingShot]);
  shotsApi.createShot = async () => createdShot;

  await executeMutation(useCreateShot(), {
    dateTime: createdShot.dateTime,
    dosage: createdShot.dosage,
  });

  assert.deepEqual(
    shots.data.map(({ id }) => id),
    ['shot-new', 'shot-old']
  );
  assert.equal(shots.fetchCount, 0);
  shots.unsubscribe();

  const existingWeight = weight('weight-old', '2026-01-01T10:00:00.000Z', 90);
  const createdWeight = weight('weight-new', '2026-02-01T10:00:00.000Z', 89);
  const weights = observeCachedCollection(['weights'], [existingWeight]);
  weightsApi.createWeight = async () => createdWeight;

  await executeMutation(useCreateWeight(), {
    dateTime: createdWeight.dateTime,
    weight: createdWeight.weight,
  });

  assert.deepEqual(
    weights.data.map(({ id }) => id),
    ['weight-new', 'weight-old']
  );
  assert.equal(weights.fetchCount, 0);
  weights.unsubscribe();
});

test('delete mutations remove confirmed records from cached collections without a follow-up GET', async () => {
  await reset();
  const firstShot = shot('shot-delete', '2026-01-01T10:00:00.000Z');
  const remainingShot = shot('shot-keep', '2026-02-01T10:00:00.000Z');
  const shots = observeCachedCollection(['shots'], [firstShot, remainingShot]);

  await executeMutation(useDeleteShot(), {
    id: firstShot.id,
    dateTime: firstShot.dateTime,
  });

  assert.deepEqual(
    shots.data.map(({ id }) => id),
    ['shot-keep']
  );
  assert.equal(shots.fetchCount, 0);
  shots.unsubscribe();

  const firstWeight = weight('weight-delete', '2026-01-01T10:00:00.000Z', 90);
  const remainingWeight = weight('weight-keep', '2026-02-01T10:00:00.000Z', 89);
  const weights = observeCachedCollection(['weights'], [firstWeight, remainingWeight]);

  await executeMutation(useDeleteWeight(), {
    id: firstWeight.id,
    dateTime: firstWeight.dateTime,
  });

  assert.deepEqual(
    weights.data.map(({ id }) => id),
    ['weight-keep']
  );
  assert.equal(weights.fetchCount, 0);
  weights.unsubscribe();
});

test('mutations invalidate once when no cached collection is available for reconciliation', async () => {
  await reset();
  let invalidationCount = 0;
  const invalidateQueries = activeQueryClient.invalidateQueries.bind(activeQueryClient);
  activeQueryClient.invalidateQueries = (...args) => {
    invalidationCount += 1;
    return invalidateQueries(...args);
  };
  shotsApi.createShot = async () => shot('created', '2026-03-01T10:00:00.000Z');
  weightsApi.createWeight = async () => weight('created', '2026-03-01T10:00:00.000Z', 88);
  shotsApi.deleteShot = async () => {};
  weightsApi.deleteWeight = async () => {};

  await executeMutation(useCreateShot(), {
    dateTime: '2026-03-01T10:00:00.000Z',
    dosage: 2.5,
  });
  assert.equal(invalidationCount, 1);

  await executeMutation(useCreateWeight(), {
    dateTime: '2026-03-01T10:00:00.000Z',
    weight: 88,
  });
  assert.equal(invalidationCount, 2);

  await executeMutation(useDeleteShot(), {
    id: 'deleted-shot',
    dateTime: '2026-02-01T10:00:00.000Z',
  });
  assert.equal(invalidationCount, 3);

  await executeMutation(useDeleteWeight(), {
    id: 'deleted-weight',
    dateTime: '2026-02-01T10:00:00.000Z',
  });
  assert.equal(invalidationCount, 4);
});

test('failed mutations leave cached shot and weight collections unchanged', async () => {
  await reset();
  const cachedShots = [shot('shot-existing', '2026-01-01T10:00:00.000Z')];
  const cachedWeights = [weight('weight-existing', '2026-01-01T10:00:00.000Z', 90)];
  activeQueryClient.setQueryData(['shots'], cachedShots);
  activeQueryClient.setQueryData(['weights'], cachedWeights);
  shotsApi.createShot = async () => {
    throw new Error('Shot creation failed.');
  };
  weightsApi.createWeight = async () => {
    throw new Error('Weight creation failed.');
  };
  shotsApi.deleteShot = async () => {
    throw new Error('Shot deletion failed.');
  };
  weightsApi.deleteWeight = async () => {
    throw new Error('Weight deletion failed.');
  };

  await assert.rejects(executeMutation(useCreateShot(), { dateTime: '2026-02-01T10:00:00.000Z' }));
  await assert.rejects(
    executeMutation(useCreateWeight(), { dateTime: '2026-02-01T10:00:00.000Z', weight: 89 })
  );
  await assert.rejects(
    executeMutation(useDeleteShot(), { id: 'shot-existing', dateTime: '2026-01-01T10:00:00.000Z' })
  );
  await assert.rejects(
    executeMutation(useDeleteWeight(), {
      id: 'weight-existing',
      dateTime: '2026-01-01T10:00:00.000Z',
    })
  );

  assert.deepEqual(activeQueryClient.getQueryData(['shots']), cachedShots);
  assert.deepEqual(activeQueryClient.getQueryData(['weights']), cachedWeights);
});
