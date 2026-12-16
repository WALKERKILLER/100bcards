import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/01-fonts-and-base.css';
import './styles/02-cards-and-ceremonies.css';
import './styles/03-market-and-trophies.css';
import './styles/04-multi-draw.css';
import './styles/05-group-and-search.css';
import './styles/06-cloud.css';
import './styles/07-hok-pack.css';
import './styles/08-christmas-theme.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
