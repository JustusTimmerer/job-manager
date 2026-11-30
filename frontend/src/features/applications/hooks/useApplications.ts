import { useQuery } from '@tanstack/react-query';

import { applicationsApi } from '../api';
import { applicationKeys } from './applicationKeys';

export function useApplications() {
  return useQuery({
    queryKey: applicationKeys.list(),
    queryFn: ({ signal }) => applicationsApi.list(signal),
  });
}

export function useApplicationDetails(id: number) {
  return useQuery({
    queryKey: applicationKeys.detail(id),
    queryFn: ({ signal }) => applicationsApi.get(id, signal),
  });
}
