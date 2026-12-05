const unrecoverableAuthErrorCodes = new Set([
  'InvalidRefreshTokenException',
  'NotAuthorizedException',
  'PasswordResetRequiredException',
  'RefreshTokenExpiredException',
  'UserNotFoundException',
]);

export class AuthSessionError extends Error {
  readonly code = 'AUTH_SESSION_INVALID';

  constructor(message: string) {
    super(message);
    this.name = 'AuthSessionError';
  }
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const getErrorCode = (error: unknown) => {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }

  return typeof error.code === 'string' ? error.code : null;
};

export const isUnrecoverableAuthError = (error: unknown) => {
  return (
    error instanceof AuthSessionError || unrecoverableAuthErrorCodes.has(getErrorCode(error) ?? '')
  );
};

export const isConfirmedAuthFailure = (error: unknown) => {
  return isUnrecoverableAuthError(error) || (error instanceof ApiError && error.status === 401);
};

export const shouldRetryQuery = (failureCount: number, error: unknown) => {
  if (isConfirmedAuthFailure(error) || (error instanceof ApiError && error.status === 403)) {
    return false;
  }

  return !isUnrecoverableAuthError(error) && failureCount < 1;
};
