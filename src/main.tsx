import './styles/index.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { migrateFromLocalStorage } from './services/storage';
import { initSmoothScroll } from './smoothScroll';

migrateFromLocalStorage();
initSmoothScroll();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Couldn't find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
