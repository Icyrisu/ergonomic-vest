import { useState, useRef } from 'react';
import { Menu } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import DataHistory from './components/DataHistory';
import { useSocket } from './hooks/useSocket';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1120 : true
  );
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const { socket, mqttStatus, isSocketConnected } = useSocket();

  const handleCloseMobileMenu = () => {
    setIsMobileMenuOpen(false);
    mobileMenuTriggerRef.current?.focus();
  };

  return (
    <div className="flex h-dvh bg-canvas overflow-hidden font-sans text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:px-4 focus:py-2 focus:bg-brand focus:text-white focus:rounded-md focus:font-semibold"
      >
        Skip to main content
      </a>

      <Sidebar
        isOpen={isSidebarOpen}
        isMobileOpen={isMobileMenuOpen}
        toggleSidebar={() => setIsSidebarOpen(prev => !prev)}
        closeMobileMenu={handleCloseMobileMenu}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />

      <div
        className={`flex-1 flex flex-col min-w-0 transition-[margin] duration-150 ${
          isSidebarOpen ? 'md:ml-60' : 'md:ml-[72px]'
        }`}
      >
        <header className="h-14 md:h-16 bg-surface border-b border-borderline flex items-center justify-between px-3 md:px-5 z-10 shrink-0">
          <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls="app-sidebar"
              className="md:hidden min-h-[44px] min-w-[44px] px-2.5 inline-flex items-center justify-center gap-1.5 text-ink bg-canvas hover:bg-brandSoft border border-borderline rounded-lg text-sm font-medium transition-colors shrink-0"
              onClick={() => setIsMobileMenuOpen(true)}
            >
              <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Menu</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-base md:text-lg font-bold text-ink tracking-tight truncate leading-tight">
                {activeTab === 'dashboard' ? 'Monitoring Dashboard' : 'Data History'}
              </h1>
              <p className="hidden sm:block text-xs text-inkMuted truncate leading-tight mt-0.5">
                UMJ Industrial Ergonomics Telemetry Workbench
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/logo.png"
              alt="University of Muhammadiyah Jakarta logo"
              width={38}
              height={38}
              className="h-9 w-9 object-contain shrink-0"
            />
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 min-h-0 overflow-y-auto p-3 md:p-4 focus:outline-none">
          {activeTab === 'dashboard' ? (
            <Dashboard
              socket={socket}
              mqttStatus={mqttStatus}
              isSocketConnected={isSocketConnected}
            />
          ) : (
            <DataHistory onNavigateDashboard={() => setActiveTab('dashboard')} />
          )}
        </main>

        <footer className="min-h-[40px] bg-surface border-t border-borderline flex items-center justify-between gap-2 shrink-0 px-3 md:px-5 py-2 z-10">
          <p className="text-xs text-inkMuted font-medium truncate">
            University of Muhammadiyah Jakarta · Ergonomic Vest Dashboard
          </p>
          <span className="text-xs text-inkMuted font-mono tabular-nums shrink-0">
            &copy; 2026
          </span>
        </footer>
      </div>
    </div>
  );
}
