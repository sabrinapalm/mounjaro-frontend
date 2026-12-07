import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import './App.css';
import { useIntl } from 'react-intl';
import { AuthLayout, LoginForm } from '../features/auth';
import {
  ProfileForm,
  ProfileProvider,
  profileQueryKeys,
  useProfile,
  useUpdateProfile,
} from '../features/profile';
import { isUnrecoverableAuthError } from '../shared/auth/authErrors';
import {
  endAuthSession,
  getAuthSessionGeneration,
  invalidateAuthSession,
  isCurrentAuthSession,
  resumeAuthSession,
  startAuthSession,
  subscribeToAuthSessionInvalidation,
} from '../shared/auth/authSession';
import { cognitoAuth } from '../shared/auth/cognitoAuth';
import { DashboardErrorNotice } from '../shared/components/DashboardErrorNotice';
import { Header } from '../shared/components/Header';
import { LinearLoader } from '../shared/components/LinearLoader';
import { useTheme } from '../shared/hooks/useTheme';
import { messages } from '../shared/i18n/messages';
import type { ProfileFormValues, UserProfile } from '../shared/types';
import { getQueryErrorMessage } from '../shared/utils/queryErrorMessage';
import { Dashboard } from './DashboardShell';
import { clearQueryCache } from './providers/queryCacheLifecycle';

export const App = () => {
  const queryClient = useQueryClient();
  const { formatMessage } = useIntl();

  const [initialized, setInitialized] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [activeAuthSessionGeneration, setActiveAuthSessionGeneration] = useState<number | null>(
    null
  );

  const { theme, colorTheme, toggleTheme } = useTheme();

  const profileQuery = useProfile(authenticated);
  const updateProfileMutation = useUpdateProfile();

  useEffect(() => {
    return subscribeToAuthSessionInvalidation(() => {
      cognitoAuth.signOut();
      setAuthenticated(false);
      setActiveAuthSessionGeneration(null);
      void clearQueryCache(queryClient);
    });
  }, [queryClient]);

  useEffect(() => {
    let isMounted = true;

    const initializeAuth = async () => {
      try {
        await cognitoAuth.getAuthToken();

        if (!isMounted) {
          return;
        }

        const sessionGeneration = resumeAuthSession();
        setActiveAuthSessionGeneration(sessionGeneration);
        setAuthenticated(true);
      } catch (error) {
        if (!isMounted) {
          return;
        }

        setAuthenticated(false);

        if (isUnrecoverableAuthError(error)) {
          if (!invalidateAuthSession(getAuthSessionGeneration())) {
            endAuthSession();
          }

          await clearQueryCache(queryClient);
        }
      } finally {
        if (isMounted) {
          setInitialized(true);
        }
      }
    };

    void initializeAuth();

    return () => {
      isMounted = false;
    };
  }, [queryClient]);

  const handleLoginSuccess = async () => {
    const sessionGeneration = startAuthSession();
    await clearQueryCache(queryClient);
    setActiveAuthSessionGeneration(sessionGeneration);
    setAuthenticated(true);

    await queryClient.invalidateQueries({
      queryKey: profileQueryKeys.profile,
    });
  };

  const handleSignOut = () => {
    endAuthSession();
    cognitoAuth.signOut();
    setAuthenticated(false);
    setActiveAuthSessionGeneration(null);
    void clearQueryCache(queryClient);
  };

  const handleSaveProfile = async (values: ProfileFormValues) => {
    await updateProfileMutation.mutateAsync(values);
  };

  const handleProfileUpdated = (updatedProfile: UserProfile) => {
    if (
      activeAuthSessionGeneration === null ||
      !isCurrentAuthSession(activeAuthSessionGeneration)
    ) {
      return;
    }

    queryClient.setQueryData(profileQueryKeys.profile, updatedProfile);
  };

  const renderAuthenticatedContent = () => {
    if (profileQuery.isLoading) {
      return <LinearLoader />;
    }

    if (profileQuery.isError) {
      return (
        <main className='app-content app-content--centered'>
          <DashboardErrorNotice
            title={formatMessage(messages.errorProfileTitle)}
            message={getQueryErrorMessage(
              profileQuery.error,
              formatMessage(messages.errorProfileMessage)
            )}
            onRetry={() => {
              void profileQuery.refetch();
            }}
          />
        </main>
      );
    }

    if (!profileQuery.data) {
      return (
        <ProfileForm
          initialProfile={null}
          onSubmit={handleSaveProfile}
          isSubmitting={updateProfileMutation.isPending}
          submitError={
            updateProfileMutation.isError
              ? getQueryErrorMessage(
                  updateProfileMutation.error,
                  formatMessage(messages.saveProfileError)
                )
              : undefined
          }
        />
      );
    }

    return (
      <ProfileProvider initialProfile={profileQuery.data}>
        <Dashboard
          profile={profileQuery.data}
          onProfileUpdated={handleProfileUpdated}
          onSignOut={handleSignOut}
          theme={theme}
          colorTheme={colorTheme}
          onToggleTheme={toggleTheme}
        />
      </ProfileProvider>
    );
  };

  const renderUnauthenticatedContent = () => {
    return (
      <AuthLayout>
        <LoginForm onLogin={handleLoginSuccess} />
      </AuthLayout>
    );
  };

  if (!initialized) {
    return <LinearLoader />;
  }

  return (
    <div className='app'>
      {authenticated &&
      activeAuthSessionGeneration !== null &&
      isCurrentAuthSession(activeAuthSessionGeneration) ? (
        renderAuthenticatedContent()
      ) : (
        <>
          <Header theme={theme} colorTheme={colorTheme} onToggleTheme={toggleTheme} />
          {renderUnauthenticatedContent()}
        </>
      )}
    </div>
  );
};
