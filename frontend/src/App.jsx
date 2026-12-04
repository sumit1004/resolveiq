import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { ToastContainer } from './components/ToastContainer.jsx';
import { AppRoutes } from './routes/AppRoutes.jsx';

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppRoutes />
        <ToastContainer />
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
