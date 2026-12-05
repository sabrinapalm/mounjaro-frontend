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
import {
  endAuthSession,
  getAuthSessionGeneration,
  isCurrentAuthSession,
  resumeAuthSession,
  startAuthSession,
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
  const authSessionGeneration = getAuthSessionGeneration();

  const { theme, toggleTheme } = useTheme();

  const profileQuery = useProfile(authenticated);
  const updateProfileMutation = useUpdateProfile();

  useEffect(() => {
    let isMounted = true;

    const initializeAuth = async () => {
      try {
        await cognitoAuth.getAuthToken();

        if (!isMounted) {
          return;
        }

        resumeAuthSession();
        setAuthenticated(true);
      } catch {
        if (!isMounted) {
          return;
        }

        endAuthSession();
        setAuthenticated(false);
        await clearQueryCache(queryClient);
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
    startAuthSession();
    await clearQueryCache(queryClient);
    setAuthenticated(true);

    await queryClient.invalidateQueries({
      queryKey: profileQueryKeys.profile,
    });
  };

  const handleSignOut = () => {
    endAuthSession();
    cognitoAuth.signOut();
    setAuthenticated(false);
    void clearQueryCache(queryClient);
  };

  const handleSaveProfile = async (values: ProfileFormValues) => {
    await updateProfileMutation.mutateAsync(values);
  };

  const handleProfileUpdated = (updatedProfile: UserProfile) => {
    if (!isCurrentAuthSession(authSessionGeneration)) {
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
      {authenticated ? (
        renderAuthenticatedContent()
      ) : (
        <>
          <Header theme={theme} onToggleTheme={toggleTheme} />
          {renderUnauthenticatedContent()}
        </>
      )}
    </div>
  );
};
