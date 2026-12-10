import './styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { migrateFromLocalStorage } from './services/storage';
import { initSmoothScroll } from './smoothScroll';

migrateFromLocalStorage();
initSmoothScroll();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element in index.html');

createRoot(root).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
