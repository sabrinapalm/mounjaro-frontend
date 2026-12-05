import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserPool,
  type CognitoUserSession,
} from 'amazon-cognito-identity-js';
import { AuthSessionError } from './authErrors';
import { getAuthSessionGeneration } from './authSession';

const userPool = new CognitoUserPool({
  UserPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID,
  ClientId: import.meta.env.VITE_COGNITO_CLIENT_ID,
});

const getCognitoUser = (email: string) => new CognitoUser({ Username: email, Pool: userPool });

let authTokenRequest: { key: string; promise: Promise<string> } | undefined;

export const cognitoAuth = {
  signIn: (email: string, password: string): Promise<void> =>
    new Promise((resolve, reject) => {
      const authDetails = new AuthenticationDetails({
        Username: email,
        Password: password,
      });
      const user = getCognitoUser(email);

      user.authenticateUser(authDetails, {
        onSuccess: () => {
          resolve();
        },
        onFailure: (err) => {
          reject(err);
        },
        newPasswordRequired: () => {
          reject(new Error('New password is required for this account.'));
        },
      });
    }),

  signOut: (): void => {
    const user = userPool.getCurrentUser();
    if (user) {
      user.signOut();
    }
  },

  getCurrentUserEmail: () =>
    new Promise<string | null>((resolve, reject) => {
      const currentUser = userPool.getCurrentUser();

      if (!currentUser) {
        resolve(null);
        return;
      }

      currentUser.getSession((sessionError: Error | null) => {
        if (sessionError) {
          reject(sessionError);
          return;
        }

        currentUser.getUserAttributes((attributesError, attributes) => {
          if (attributesError) {
            reject(attributesError);
            return;
          }

          const emailAttribute = attributes?.find((attribute) => attribute.getName() === 'email');

          resolve(emailAttribute?.getValue() ?? null);
        });
      });
    }),

  getCurrentUser: () => userPool.getCurrentUser(),

  getAuthToken: (sessionGeneration = getAuthSessionGeneration()): Promise<string> => {
    const user = userPool.getCurrentUser();
    if (!user) {
      return Promise.reject(new AuthSessionError('No authenticated user'));
    }

    const key = `${sessionGeneration}:${user.getUsername()}`;
    if (authTokenRequest?.key === key) {
      return authTokenRequest.promise;
    }

    if (authTokenRequest) {
      return authTokenRequest.promise.then(
        () => cognitoAuth.getAuthToken(sessionGeneration),
        () => cognitoAuth.getAuthToken(sessionGeneration)
      );
    }

    const promise = new Promise<string>((resolve, reject) => {
      user.getSession((err: Error | null, session: CognitoUserSession | null) => {
        if (err) {
          reject(err);
          return;
        }

        if (!session?.isValid()) {
          reject(new AuthSessionError('Session is invalid'));
          return;
        }

        const token = session.getIdToken().getJwtToken();
        if (!token) {
          reject(new AuthSessionError('Missing auth token'));
          return;
        }

        resolve(token);
      });
    });

    authTokenRequest = { key, promise };

    const clearRequest = () => {
      if (authTokenRequest?.promise === promise) {
        authTokenRequest = undefined;
      }
    };
    void promise.then(clearRequest, clearRequest);

    return promise;
  },
};
