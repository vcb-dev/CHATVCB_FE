import { queryClient } from '@/lib/queryClient';
import '@/styles/ui.css';
import '@/styles/admin.css';
import '@/styles/departments.css';
import '@/styles/gallery.css';
import '@/styles/hr.css';
import '@/styles/index.css';
import '@/styles/news.css';
import '@/styles/report.css';
import '@/styles/spaces.css';
import '@/styles/avatar-crop.css';
import '@/styles/image-editor.css';
import '@/styles/profile.css';
import '@/styles/dark.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startPwa } from '@/lib/pwa';
import App from './App';

startPwa();

const root = createRoot(document.getElementById('root')!);
const app = (
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
);

root.render(import.meta.env.DEV ? <StrictMode>{app}</StrictMode> : app);
