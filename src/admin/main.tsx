import { createRoot } from 'react-dom/client';
import '../index.css';
import AdminApp from './AdminApp';
import ErrorBoundary from './ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AdminApp />
  </ErrorBoundary>
);
