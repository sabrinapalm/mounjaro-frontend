import { ApiError, AuthSessionError, isUnrecoverableAuthError } from '../auth/authErrors';
import {
  getAuthSessionGeneration,
  invalidateAuthSession,
  isCurrentAuthSession,
} from '../auth/authSession';
import { cognitoAuth } from '../auth/cognitoAuth';

const baseUrl = import.meta.env.VITE_API_URL;

const getHeaders = async (initHeaders: HeadersInit = {}, sessionGeneration: number) => {
  let token: string;

  try {
    token = await cognitoAuth.getAuthToken(sessionGeneration);
  } catch (error) {
    if (isUnrecoverableAuthError(error)) {
      invalidateAuthSession(sessionGeneration);
    }

    throw error;
  }

  if (!isCurrentAuthSession(sessionGeneration)) {
    throw new AuthSessionError('Authentication session changed during the request.');
  }

  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...(initHeaders as Record<string, string>),
  };
};

const handleResponse = async (response: Response, sessionGeneration: number) => {
  if (!response.ok) {
    if (response.status === 401) {
      invalidateAuthSession(sessionGeneration);
    }

    const body = await response.text();
    throw new ApiError(response.status, body || response.statusText || 'API request failed');
  }

  return response.json();
};

export const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  if (!baseUrl) {
    throw new Error('Missing VITE_API_URL environment variable.');
  }

  const sessionGeneration = getAuthSessionGeneration();
  const headers = await getHeaders(init.headers ?? {}, sessionGeneration);
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
  });

  return (await handleResponse(response, sessionGeneration)) as T;
};
