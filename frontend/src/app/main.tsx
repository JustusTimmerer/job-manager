import './global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { createQueryClient } from '../shared/api/queryClient';
import { AnnouncerProvider } from '../shared/components/AnnouncerProvider';
import { App } from './components/App';
import { ErrorBoundary } from './components/ErrorBoundary';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no element with the id root.');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <AnnouncerProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </AnnouncerProvider>
    </QueryClientProvider>
  </StrictMode>,
);
