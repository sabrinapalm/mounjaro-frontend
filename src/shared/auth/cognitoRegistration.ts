import { CognitoUser, CognitoUserAttribute, CognitoUserPool } from 'amazon-cognito-identity-js';

const userPool = new CognitoUserPool({
  UserPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID,
  ClientId: import.meta.env.VITE_COGNITO_CLIENT_ID,
});

const getCognitoUser = (email: string) => new CognitoUser({ Username: email, Pool: userPool });

export const cognitoRegistration = {
  signUp: (email: string, password: string): Promise<void> =>
    new Promise((resolve, reject) => {
      const attributeList = [new CognitoUserAttribute({ Name: 'email', Value: email })];

      userPool.signUp(email, password, attributeList, [], (err) => {
        if (err) {
          reject(err);
          return;
        }

        resolve();
      });
    }),

  confirmSignUp: (email: string, code: string): Promise<void> =>
    new Promise((resolve, reject) => {
      const user = getCognitoUser(email);
      user.confirmRegistration(code, true, (err) => {
        if (err) {
          reject(err);
          return;
        }

        resolve();
      });
    }),
};
