import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

try {
  const rootElement = document.getElementById('root');
  if (rootElement) {
    ReactDOM.createRoot(rootElement).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  }
} catch (err) {
  console.error("Mount error:", err);
  const rootElement = document.getElementById('root');
  if (rootElement) {
    rootElement.innerHTML = `
      <div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #FFF9F0; font-family: sans-serif; padding: 20px;">
        <div style="background: white; border: 1px solid #E8D6BD; border-radius: 20px; padding: 32px; max-width: 440px; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.06);">
          <h2 style="color: #18181B; margin: 0 0 12px 0;">GOOD PLATE CO.</h2>
          <p style="color: #71717A; font-size: 14px; margin: 0 0 20px 0;">We encountered a momentary display issue. Please refresh to continue.</p>
          <button onclick="window.location.reload()" style="background: #D90416; color: white; border: none; padding: 12px 24px; border-radius: 12px; font-weight: bold; cursor: pointer;">
            Reload Page
          </button>
        </div>
      </div>
    `;
  }
}

