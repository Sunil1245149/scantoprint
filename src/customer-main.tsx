import './utils/apiInterceptor.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import CustomerPortal from './components/CustomerPortal';
import './index.css';

function CustomerApp() {
  const navigate = (page: string) => {
    if (page === 'home') {
      window.location.href = '/';
    } else if (page === 'merchant') {
      window.location.href = '/merchant.html';
    }
  };

  return (
    <div className="bg-slate-950 min-h-screen text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200 relative overflow-x-hidden">
      {/* Background Mesh Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] bg-indigo-600/15 blur-[120px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vw] bg-purple-600/15 blur-[120px] rounded-full pointer-events-none"></div>

      <div className="relative z-10">
        <CustomerPortal onNavigate={navigate} />
      </div>
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <CustomerApp />
    </StrictMode>
  );
}
