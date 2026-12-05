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

const loadTypeScriptModule = (url, mocks = {}, transformSource = (source) => source) => {
  if (moduleCache.has(url.href)) {
    return moduleCache.get(url.href);
  }

  const source = transformSource(readFileSync(url, 'utf8'));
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

const authSessionUrl = new URL('../authSession.ts', import.meta.url);
const authErrorsUrl = new URL('../authErrors.ts', import.meta.url);
const requestUrl = new URL('../../api/request.ts', import.meta.url);
const cognitoAuthUrl = new URL('../cognitoAuth.ts', import.meta.url);
const queryPersisterUrl = new URL('../../../app/providers/queryPersister.ts', import.meta.url);
const queryCacheLifecycleUrl = new URL(
  '../../../app/providers/queryCacheLifecycle.ts',
  import.meta.url
);
globalThis.__TRACKSY_TEST_API_URL__ = 'https://api.example.test';
const authSession = loadTypeScriptModule(authSessionUrl);
const authErrors = loadTypeScriptModule(authErrorsUrl);
const { queryPersister } = loadTypeScriptModule(queryPersisterUrl);
const { clearQueryCache } = loadTypeScriptModule(queryCacheLifecycleUrl);
const { QueryClient } = createRequire(import.meta.url)('@tanstack/react-query');

let tokenProvider = async () => 'test-token';
const { request } = loadTypeScriptModule(
  requestUrl,
  {
    '../auth/cognitoAuth': {
      cognitoAuth: {
        getAuthToken: (...args) => tokenProvider(...args),
      },
    },
  },
  (source) => source.replace('import.meta.env.VITE_API_URL', 'globalThis.__TRACKSY_TEST_API_URL__')
);

const response = (status) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: `HTTP ${status}`,
  text: async () => `HTTP ${status}`,
  json: async () => ({ ok: true }),
});

const reset = () => {
  storage.clear();
  authSession.endAuthSession();
  tokenProvider = async () => 'test-token';
};

test('classifies invalid refresh credentials but not temporary network or authorization errors', () => {
  assert.equal(
    authErrors.isUnrecoverableAuthError(new authErrors.AuthSessionError('expired')),
    true
  );
  assert.equal(
    authErrors.isUnrecoverableAuthError(
      Object.assign(new Error('expired'), { code: 'NotAuthorizedException' })
    ),
    true
  );
  assert.equal(
    authErrors.isUnrecoverableAuthError(
      Object.assign(new Error('network unavailable'), { code: 'NetworkError' })
    ),
    false
  );
  assert.equal(authErrors.isConfirmedAuthFailure(new authErrors.ApiError(403, 'Forbidden')), false);
  assert.equal(authErrors.shouldRetryQuery(0, new authErrors.ApiError(401, 'Unauthorized')), false);
  assert.equal(authErrors.shouldRetryQuery(0, new authErrors.ApiError(403, 'Forbidden')), false);
  assert.equal(
    authErrors.shouldRetryQuery(
      0,
      Object.assign(new Error('Refresh denied'), { code: 'NotAuthorizedException' })
    ),
    false
  );
  assert.equal(authErrors.shouldRetryQuery(1, new Error('Temporary failure')), false);
});

test('a confirmed 401 invalidates the current session exactly once', async (t) => {
  await reset();
  const sessionGeneration = authSession.startAuthSession();
  let invalidationCount = 0;
  const unsubscribe = authSession.subscribeToAuthSessionInvalidation(() => {
    invalidationCount += 1;
  });
  t.after(unsubscribe);
  globalThis.fetch = async () => response(401);

  await assert.rejects(request('/profile'), (error) => error.status === 401);

  assert.equal(invalidationCount, 1);
  assert.equal(authSession.isCurrentAuthSession(sessionGeneration), false);
});

test('confirmed auth failure clears in-memory and persisted query data', async (t) => {
  await reset();
  authSession.startAuthSession();
  const queryClient = new QueryClient();
  queryClient.setQueryData(['profile'], { email: 'user@example.test' });
  sessionStorage.setItem('TRACKSY_QUERY_CACHE', 'persisted-health-data');
  const unsubscribe = authSession.subscribeToAuthSessionInvalidation(() => {
    void clearQueryCache(queryClient);
  });
  t.after(unsubscribe);
  globalThis.fetch = async () => response(401);

  await assert.rejects(request('/profile'));

  assert.equal(queryClient.getQueryData(['profile']), undefined);
  assert.equal(await queryPersister.restoreClient(), undefined);
});

test('403, rate-limit, server, and network failures do not invalidate the session', async () => {
  await reset();
  const sessionGeneration = authSession.startAuthSession();
  let invalidationCount = 0;
  const unsubscribe = authSession.subscribeToAuthSessionInvalidation(() => {
    invalidationCount += 1;
  });

  for (const status of [403, 429, 500]) {
    globalThis.fetch = async () => response(status);
    await assert.rejects(request('/profile'), (error) => error.status === status);
  }

  globalThis.fetch = async () => {
    throw new TypeError('Network unavailable');
  };
  await assert.rejects(request('/profile'), /Network unavailable/);

  unsubscribe();
  assert.equal(invalidationCount, 0);
  assert.equal(authSession.isCurrentAuthSession(sessionGeneration), true);
});

test('unrecoverable refresh errors invalidate the session, while network errors do not', async (t) => {
  await reset();
  let invalidationCount = 0;
  const unsubscribe = authSession.subscribeToAuthSessionInvalidation(() => {
    invalidationCount += 1;
  });
  t.after(unsubscribe);

  let sessionGeneration = authSession.startAuthSession();
  tokenProvider = async () => {
    throw Object.assign(new Error('Refresh token expired'), {
      code: 'NotAuthorizedException',
    });
  };
  await assert.rejects(request('/profile'), /Refresh token expired/);
  assert.equal(authSession.isCurrentAuthSession(sessionGeneration), false);

  sessionGeneration = authSession.startAuthSession();
  tokenProvider = async () => {
    throw Object.assign(new Error('Network unavailable'), { code: 'NetworkError' });
  };
  await assert.rejects(request('/profile'), /Network unavailable/);
  assert.equal(authSession.isCurrentAuthSession(sessionGeneration), true);
  assert.equal(invalidationCount, 1);
});

test('a late 401 response from a previous session cannot invalidate a new session', async () => {
  await reset();
  const oldGeneration = authSession.startAuthSession();
  let resolveResponse;
  globalThis.fetch = () =>
    new Promise((resolve) => {
      resolveResponse = resolve;
    });
  let invalidationCount = 0;
  const unsubscribe = authSession.subscribeToAuthSessionInvalidation(() => {
    invalidationCount += 1;
  });

  const pendingRequest = request('/profile');
  await new Promise((resolve) => setImmediate(resolve));
  authSession.endAuthSession();
  const newGeneration = authSession.startAuthSession();
  resolveResponse(response(401));

  await assert.rejects(pendingRequest, (error) => error.status === 401);
  unsubscribe();

  assert.notEqual(newGeneration, oldGeneration);
  assert.equal(invalidationCount, 0);
  assert.equal(authSession.isCurrentAuthSession(newGeneration), true);
});

test('concurrent token requests share one Cognito session refresh', async () => {
  await reset();
  const sessionCallbacks = [];
  let sessionRequestCount = 0;
  const currentUser = {
    getUsername: () => 'user@example.test',
    getSession: (callback) => {
      sessionRequestCount += 1;
      sessionCallbacks.push(callback);
    },
    signOut: () => {},
  };

  class MockCognitoUserPool {
    getCurrentUser() {
      return currentUser;
    }
  }

  class MockCognitoUser {}
  class MockAuthenticationDetails {}

  const { cognitoAuth } = loadTypeScriptModule(
    cognitoAuthUrl,
    {
      'amazon-cognito-identity-js': {
        AuthenticationDetails: MockAuthenticationDetails,
        CognitoUser: MockCognitoUser,
        CognitoUserPool: MockCognitoUserPool,
      },
    },
    (source) =>
      source
        .replace('import.meta.env.VITE_COGNITO_USER_POOL_ID', '"pool-id"')
        .replace('import.meta.env.VITE_COGNITO_CLIENT_ID', '"client-id"')
  );

  const firstRequest = cognitoAuth.getAuthToken(100);
  const secondRequest = cognitoAuth.getAuthToken(100);

  assert.equal(firstRequest, secondRequest);
  assert.equal(sessionRequestCount, 1);

  sessionCallbacks[0](null, {
    isValid: () => true,
    getIdToken: () => ({ getJwtToken: () => 'refreshed-token' }),
  });

  assert.equal(await firstRequest, 'refreshed-token');

  const previousSessionRequest = cognitoAuth.getAuthToken(101);
  const nextSessionRequest = cognitoAuth.getAuthToken(102);
  assert.equal(sessionRequestCount, 2);

  sessionCallbacks[1](null, {
    isValid: () => true,
    getIdToken: () => ({ getJwtToken: () => 'previous-session-token' }),
  });
  assert.equal(await previousSessionRequest, 'previous-session-token');
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(sessionRequestCount, 3);
  sessionCallbacks[2](null, {
    isValid: () => true,
    getIdToken: () => ({ getJwtToken: () => 'new-session-token' }),
  });
  assert.equal(await nextSessionRequest, 'new-session-token');
});
