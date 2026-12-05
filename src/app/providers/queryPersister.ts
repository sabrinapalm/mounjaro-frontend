import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { getAuthSessionId } from '../../shared/auth/authSession';

const queryCacheStorageKey = 'TRACKSY_QUERY_CACHE';

type PersistedEnvelope = {
  sessionId: string;
  client: PersistedClient;
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null;
};

const isPersistedClient = (value: unknown): value is PersistedClient => {
  if (!isRecord(value) || !isRecord(value.clientState)) {
    return false;
  }

  return (
    typeof value.timestamp === 'number' &&
    typeof value.buster === 'string' &&
    Array.isArray(value.clientState.mutations) &&
    Array.isArray(value.clientState.queries)
  );
};

export const queryPersister: Persister = {
  persistClient: (client) => {
    const sessionId = getAuthSessionId();

    if (!sessionId) {
      return;
    }

    const envelope: PersistedEnvelope = { sessionId, client };
    sessionStorage.setItem(queryCacheStorageKey, JSON.stringify(envelope));
  },

  restoreClient: () => {
    const sessionId = getAuthSessionId();
    const cachedValue = sessionStorage.getItem(queryCacheStorageKey);

    if (!sessionId || !cachedValue) {
      if (cachedValue) {
        sessionStorage.removeItem(queryCacheStorageKey);
      }

      return undefined;
    }

    let parsedValue: unknown;

    try {
      parsedValue = JSON.parse(cachedValue);
    } catch {
      sessionStorage.removeItem(queryCacheStorageKey);
      return undefined;
    }

    if (
      !isRecord(parsedValue) ||
      parsedValue.sessionId !== sessionId ||
      !isPersistedClient(parsedValue.client)
    ) {
      sessionStorage.removeItem(queryCacheStorageKey);
      return undefined;
    }

    return parsedValue.client;
  },

  removeClient: () => {
    sessionStorage.removeItem(queryCacheStorageKey);
  },
};
