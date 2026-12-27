import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './i18n';
import App from './App';
import { TranslationBoundary } from './components/TranslationBoundary';
import './styles.css';
import './theme.css';
import './workspace.css';
import './members.css';
import './support.css';

const queryClient=new QueryClient({defaultOptions:{queries:{staleTime:30_000,retry:1}}});
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><QueryClientProvider client={queryClient}><BrowserRouter><TranslationBoundary><App/></TranslationBoundary></BrowserRouter></QueryClientProvider></React.StrictMode>);
