import './utils/apiInterceptor.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import MerchantPortal from './components/MerchantPortal';
import './index.css';

function MerchantApp() {
  const navigate = (page: string) => {
    if (page === 'home') {
      window.location.href = '/';
    } else if (page === 'customer') {
      window.location.href = '/customer.html';
    }
  };

  return (
    <div className="bg-slate-950 min-h-screen text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200 relative overflow-x-hidden">
      {/* Background Mesh Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] bg-indigo-600/15 blur-[120px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vw] bg-purple-600/15 blur-[120px] rounded-full pointer-events-none"></div>

      <div className="relative z-10">
        <MerchantPortal onNavigate={navigate} />
      </div>
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <MerchantApp />
    </StrictMode>
  );
}
