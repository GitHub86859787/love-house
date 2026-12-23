import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@/styles/tokens.css';
import '@/styles/base.css';
import { App } from '@/app/App';
import { keepStorage } from '@/db/persist';

registerSW({ immediate: true });
void keepStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
