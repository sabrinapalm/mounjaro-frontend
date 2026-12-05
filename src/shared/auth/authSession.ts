const authSessionStorageKey = 'TRACKSY_AUTH_SESSION';

let authSessionGeneration = 0;
const invalidationListeners = new Set<() => void>();

const createAuthSessionId = () => crypto.randomUUID();

export const getAuthSessionId = () => {
  return sessionStorage.getItem(authSessionStorageKey);
};

export const getAuthSessionGeneration = () => {
  return authSessionGeneration;
};

export const isCurrentAuthSession = (generation: number) => {
  return generation === authSessionGeneration && getAuthSessionId() !== null;
};

export const startAuthSession = () => {
  authSessionGeneration += 1;
  sessionStorage.setItem(authSessionStorageKey, createAuthSessionId());

  return authSessionGeneration;
};

export const resumeAuthSession = () => {
  authSessionGeneration += 1;

  if (!getAuthSessionId()) {
    sessionStorage.setItem(authSessionStorageKey, createAuthSessionId());
  }

  return authSessionGeneration;
};

export const endAuthSession = () => {
  authSessionGeneration += 1;
  sessionStorage.removeItem(authSessionStorageKey);
};

export const subscribeToAuthSessionInvalidation = (listener: () => void) => {
  invalidationListeners.add(listener);

  return () => {
    invalidationListeners.delete(listener);
  };
};

export const invalidateAuthSession = (expectedGeneration: number) => {
  if (expectedGeneration !== authSessionGeneration) {
    return false;
  }

  endAuthSession();

  for (const listener of invalidationListeners) {
    listener();
  }

  return true;
};
