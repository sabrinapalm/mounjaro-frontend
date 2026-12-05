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

    onMutate: () => getAuthSessionGeneration(),

    onSuccess: async (createdWeight, _variables, sessionGeneration) => {
      if (!isCurrentAuthSession(sessionGeneration)) {
        return;
      }

      queryClient.setQueryData<WeightEntry[]>(weightQueryKeys.weights, (currentWeights = []) => {
        return sortWeightsNewestFirst([createdWeight, ...currentWeights]);
      });

      await queryClient.invalidateQueries({
        queryKey: weightQueryKeys.weights,
      });
    },
  });
};

export const useDeleteWeight = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, dateTime }: DeleteWeightInput) => weightsApi.deleteWeight(id, dateTime),

    onMutate: () => getAuthSessionGeneration(),

    onSuccess: async (_response, deletedWeight, sessionGeneration) => {
      if (!isCurrentAuthSession(sessionGeneration)) {
        return;
      }

      queryClient.setQueryData<WeightEntry[]>(weightQueryKeys.weights, (currentWeights = []) => {
        return currentWeights.filter((weight) => weight.id !== deletedWeight.id);
      });

      await queryClient.invalidateQueries({
        queryKey: weightQueryKeys.weights,
      });
    },
  });
};
