/**
 * Point d'entrée — monte l'application et ses styles globaux.
 * Inter est auto-hébergée : aucune requête réseau à l'exécution.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const racine = document.getElementById('root');
if (racine === null) {
  throw new Error('Élément racine « #root » introuvable dans index.html.');
}

createRoot(racine).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// PWA : service worker enregistré en production uniquement (pas en dev, où le
// cache perturberait le rechargement à chaud). Chemin relatif : compatible
// avec la base `./` et une publication en sous-dossier (GitHub Pages).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch((erreur) => {
      console.warn('Service worker non enregistré :', erreur);
    });
  });
}
