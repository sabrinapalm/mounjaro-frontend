import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAuthSessionGeneration, isCurrentAuthSession } from '../../../shared/auth/authSession';
import type { CreateWeightInput, WeightEntry } from '../../../shared/types';
import { getTimestamp } from '../../../shared/utils/dateHelpers';
import { weightsApi } from '../api/weightsApi';
import { weightQueryKeys } from '../queryKeys';

type DeleteWeightInput = {
  id: string;
  dateTime: string;
};

const sortWeightsNewestFirst = (weights: WeightEntry[]) => {
  return [...weights].sort((firstWeight, secondWeight) => {
    return getTimestamp(secondWeight.dateTime) - getTimestamp(firstWeight.dateTime);
  });
};

export const useWeights = (enabled: boolean) => {
  return useQuery({
    queryKey: weightQueryKeys.weights,
    queryFn: weightsApi.getWeights,
    enabled,
    select: sortWeightsNewestFirst,
  });
};

export const useCreateWeight = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (weight: CreateWeightInput) => weightsApi.createWeight(weight),

    onMutate: () => ({ sessionGeneration: getAuthSessionGeneration() }),

    onSuccess: async (createdWeight, _variables, context) => {
      if (!context || !isCurrentAuthSession(context.sessionGeneration)) {
        return;
      }

      await queryClient.cancelQueries({
        queryKey: weightQueryKeys.weights,
        exact: true,
      });

      if (!isCurrentAuthSession(context.sessionGeneration)) {
        return;
      }

      const currentWeights = queryClient.getQueryData<WeightEntry[]>(weightQueryKeys.weights);
      if (currentWeights === undefined) {
        await queryClient.invalidateQueries({
          queryKey: weightQueryKeys.weights,
          exact: true,
        });
        return;
      }

      queryClient.setQueryData<WeightEntry[]>(
        weightQueryKeys.weights,
        sortWeightsNewestFirst([createdWeight, ...currentWeights])
      );
    },
  });
};

export const useDeleteWeight = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, dateTime }: DeleteWeightInput) => weightsApi.deleteWeight(id, dateTime),

    onMutate: () => ({ sessionGeneration: getAuthSessionGeneration() }),

    onSuccess: async (_response, deletedWeight, context) => {
      if (!context || !isCurrentAuthSession(context.sessionGeneration)) {
        return;
      }

      await queryClient.cancelQueries({
        queryKey: weightQueryKeys.weights,
        exact: true,
      });

      if (!isCurrentAuthSession(context.sessionGeneration)) {
        return;
      }

      const currentWeights = queryClient.getQueryData<WeightEntry[]>(weightQueryKeys.weights);
      if (currentWeights === undefined) {
        await queryClient.invalidateQueries({
          queryKey: weightQueryKeys.weights,
          exact: true,
        });
        return;
      }

      queryClient.setQueryData<WeightEntry[]>(
        weightQueryKeys.weights,
        currentWeights.filter((weight) => weight.id !== deletedWeight.id)
      );
    },
  });
};
