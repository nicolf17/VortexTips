import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerWorker } from './utils/push';

createRoot(document.getElementById('root')!).render(<App />);
registerWorker();
