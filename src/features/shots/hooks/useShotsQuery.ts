import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAuthSessionGeneration, isCurrentAuthSession } from '../../../shared/auth/authSession';
import type { CreateShotInput, ShotEntry } from '../../../shared/types';
import { getTimestamp } from '../../../shared/utils/dateHelpers';
import { shotsApi } from '../api/shotsApi';
import { shotQueryKeys } from '../queryKeys';

type DeleteShotInput = {
  id: string;
  dateTime: string;
};

const sortShotsNewestFirst = (shots: ShotEntry[]) => {
  return [...shots].sort((firstShot, secondShot) => {
    const dateDifference = getTimestamp(secondShot.dateTime) - getTimestamp(firstShot.dateTime);

    if (dateDifference !== 0) {
      return dateDifference;
    }

    return secondShot.id.localeCompare(firstShot.id);
  });
};

export const useShots = (enabled: boolean) => {
  return useQuery({
    queryKey: shotQueryKeys.shots,
    queryFn: shotsApi.getShots,
    enabled,
    select: sortShotsNewestFirst,
  });
};

export const useCreateShot = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (shot: CreateShotInput) => shotsApi.createShot(shot),

    onMutate: () => ({ sessionGeneration: getAuthSessionGeneration() }),

    onSuccess: async (createdShot, _variables, context) => {
      if (!context || !isCurrentAuthSession(context.sessionGeneration)) {
        return;
      }

      await queryClient.cancelQueries({
        queryKey: shotQueryKeys.shots,
        exact: true,
      });

      if (!isCurrentAuthSession(context.sessionGeneration)) {
        return;
      }

      const currentShots = queryClient.getQueryData<ShotEntry[]>(shotQueryKeys.shots);
      if (currentShots === undefined) {
        await queryClient.invalidateQueries({
          queryKey: shotQueryKeys.shots,
          exact: true,
        });
        return;
      }

      queryClient.setQueryData<ShotEntry[]>(
        shotQueryKeys.shots,
        sortShotsNewestFirst([createdShot, ...currentShots])
      );
    },
  });
};

export const useDeleteShot = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, dateTime }: DeleteShotInput) => shotsApi.deleteShot(id, dateTime),

    onMutate: () => ({ sessionGeneration: getAuthSessionGeneration() }),

    onSuccess: async (_response, deletedShot, context) => {
      if (!context || !isCurrentAuthSession(context.sessionGeneration)) {
        return;
      }

      await queryClient.cancelQueries({
        queryKey: shotQueryKeys.shots,
        exact: true,
      });

      if (!isCurrentAuthSession(context.sessionGeneration)) {
        return;
      }

      const currentShots = queryClient.getQueryData<ShotEntry[]>(shotQueryKeys.shots);
      if (currentShots === undefined) {
        await queryClient.invalidateQueries({
          queryKey: shotQueryKeys.shots,
          exact: true,
        });
        return;
      }

      queryClient.setQueryData<ShotEntry[]>(
        shotQueryKeys.shots,
        currentShots.filter((shot) => shot.id !== deletedShot.id)
      );
    },
  });
};
