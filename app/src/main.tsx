import { createRoot } from 'react-dom/client';
import App from './App';
import './lib/install';

import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import '@ionic/react/css/display.css';
import '@ionic/react/css/palettes/dark.class.css';
import './theme.css';
import './liquid.css';

createRoot(document.getElementById('root')!).render(<App />);

// some com a tela de abertura do index.html depois do 1º desenho do app (a tela "Carregando" usa a mesma logo)
requestAnimationFrame(() => requestAnimationFrame(() => {
  const s = document.getElementById('splash'); if (!s) return;
  s.classList.add('hide'); setTimeout(() => s.remove(), 400);
}));
