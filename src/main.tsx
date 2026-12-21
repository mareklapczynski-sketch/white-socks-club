import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AccountGate } from './components/AccountGate.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {/* Klucz = miejsce zapisu: logowanie i wylogowanie uruchamiają aplikację od nowa z właściwymi danymi. */}
    <AccountGate>{(mode) => <App key={mode} />}</AccountGate>
  </ErrorBoundary>
);
