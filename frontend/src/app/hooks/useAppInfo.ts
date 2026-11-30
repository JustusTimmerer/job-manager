import { useQuery } from '@tanstack/react-query';

import { appApi } from '../api';
import { appKeys } from './appKeys';

export function useAppInfo() {
  return useQuery({
    queryKey: appKeys.info,
    queryFn: ({ signal }) => appApi.info(signal),
  });
}
