import { useState } from 'react';

import type {
  ColumnFilter,
  ColumnKey,
  Filters,
} from '../../features/applications/logic/columns';

export function useListState() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  return {
    search,
    setSearch,
    filters,
    setFilter: (key: ColumnKey, filter: ColumnFilter | undefined) =>
      setFilters((current) => {
        const { [key]: _removed, ...others } = current;
        return filter ? { ...others, [key]: filter } : others;
      }),
    clearAll: () => {
      setFilters({});
      setSearch('');
    },
  };
}
