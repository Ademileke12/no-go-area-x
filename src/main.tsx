import { createRoot } from 'react-dom/client';
import '@fontsource/archivo-black/latin-400.css';
import '@fontsource/public-sans/latin-400.css';
import '@fontsource/public-sans/latin-400-italic.css';
import '@fontsource/public-sans/latin-700.css';
import '@fontsource/public-sans/latin-700-italic.css';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
