import type { QueryClient } from '@tanstack/react-query';
import { queryPersister } from './queryPersister';

export const clearQueryCache = async (queryClient: QueryClient) => {
  const pendingQueryCancellation = queryClient.cancelQueries();
  queryClient.clear();

  await queryPersister.removeClient();
  await pendingQueryCancellation;
};
