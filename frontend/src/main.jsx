import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AuthProvider } from './hooks/AuthProvider.jsx'
import { BrowserRouter } from 'react-router-dom'
import { PwaUpdateToast } from './components/ui/PwaUpdateToast.jsx'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <PwaUpdateToast />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
