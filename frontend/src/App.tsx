import { useState } from 'react';
import Dashboard from './components/Dashboard';
import DataHistory from './components/DataHistory';
import { useSocket } from './hooks/useSocket';

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'history'>('dashboard');
  const { socket, mqttStatus, isSocketConnected } = useSocket();

  return (
    <div className="flex flex-col h-dvh bg-surface overflow-hidden font-sans text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:px-3 focus:py-2 focus:bg-ink focus:text-white focus:rounded focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <header className="bg-surface border-b border-hairline shrink-0 z-20">
        <div className="flex items-center justify-between gap-3 px-3 md:px-5 h-12 md:h-13">
          <div className="flex items-center gap-3 md:gap-5 min-w-0 h-full">
            <div className="flex items-center gap-2.5 shrink-0">
              <img
                src="/assets/logo.png"
                alt="University of Muhammadiyah Jakarta logo"
                width={28}
                height={28}
                className="w-7 h-7 object-contain shrink-0"
              />
              <h1 className="text-sm font-bold text-ink tracking-tight whitespace-nowrap">
                Ergonomic Vest
              </h1>
            </div>

            <div className="hidden sm:block h-4 w-px bg-hairline shrink-0" aria-hidden="true" />

            <nav className="hidden sm:flex items-center h-full gap-1" aria-label="Primary views">
              <button
                type="button"
                aria-current={activeTab === 'dashboard' ? 'page' : undefined}
                onClick={() => setActiveTab('dashboard')}
                className={`h-full px-3 inline-flex items-center text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === 'dashboard'
                    ? 'border-ink text-ink'
                    : 'border-transparent text-inkMuted hover:text-ink'
                }`}
              >
                Live Monitor
              </button>
              <button
                type="button"
                aria-current={activeTab === 'history' ? 'page' : undefined}
                onClick={() => setActiveTab('history')}
                className={`h-full px-3 inline-flex items-center text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'border-ink text-ink'
                    : 'border-transparent text-inkMuted hover:text-ink'
                }`}
              >
                Session History
              </button>
            </nav>
          </div>
        </div>

        <nav
          className="sm:hidden grid grid-cols-2 border-t border-hairline bg-canvas"
          aria-label="Mobile views"
        >
          <button
            type="button"
            aria-current={activeTab === 'dashboard' ? 'page' : undefined}
            onClick={() => setActiveTab('dashboard')}
            className={`min-h-[44px] text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'dashboard'
                ? 'border-ink text-ink bg-surface'
                : 'border-transparent text-inkMuted'
            }`}
          >
            Live Monitor
          </button>
          <button
            type="button"
            aria-current={activeTab === 'history' ? 'page' : undefined}
            onClick={() => setActiveTab('history')}
            className={`min-h-[44px] text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'history'
                ? 'border-ink text-ink bg-surface'
                : 'border-transparent text-inkMuted'
            }`}
          >
            Session History
          </button>
        </nav>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden focus:outline-none"
      >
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

      <footer className="h-8 bg-canvas border-t border-hairline flex items-center justify-center px-3 md:px-5 text-[11px] text-inkMuted shrink-0">
        <span className="truncate text-center">
          University of Muhammadiyah Jakarta · 2026
        </span>
      </footer>
    </div>
  );
}
