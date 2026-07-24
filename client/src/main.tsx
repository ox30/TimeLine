import * as React from 'react';
import * as ReactDOM from 'react-dom/client';
import App from './App';
import { initSession } from './lib/session';

import './index.css';

// La purge doit se terminer AVANT le premier rendu, sinon les hooks Dexie
// afficheraient brievement les donnees de la session precedente.
initSession().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
