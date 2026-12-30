import { useEffect } from 'react';
import { Activity, History, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  isMobileOpen: boolean;
  toggleSidebar: () => void;
  closeMobileMenu: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export default function Sidebar({
  isOpen,
  isMobileOpen,
  toggleSidebar,
  closeMobileMenu,
  activeTab,
  setActiveTab
}: SidebarProps) {
  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMobileMenu();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, closeMobileMenu]);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: Activity },
    { id: 'history', label: 'Data History', icon: History },
  ];

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    if (isMobileOpen) {
      closeMobileMenu();
    }
  };

  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-ink/40 z-40 md:hidden"
          onClick={closeMobileMenu}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Primary navigation"
        className={`fixed top-0 left-0 h-full bg-surface border-r border-borderline z-50 flex flex-col transition-all duration-150 ${
          isOpen ? 'w-60' : 'w-[72px]'
        } ${isMobileOpen ? 'translate-x-0 w-64' : '-translate-x-full md:translate-x-0'}`}
      >
        <div className="flex items-center justify-between h-14 md:h-16 border-b border-borderline px-3 shrink-0">
          {isOpen || isMobileOpen ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-md bg-brand text-white font-mono font-bold text-xs flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                EV
              </span>
              <div className="min-w-0">
                <span className="font-bold text-ink text-sm block truncate leading-tight">
                  Ergonomic Vest
                </span>
                <span className="text-[11px] font-mono text-inkMuted block truncate leading-tight">
                  UMJ Lab System
                </span>
              </div>
            </div>
          ) : (
            <span
              className="w-9 h-9 mx-auto rounded-md bg-brand text-white font-mono font-bold text-xs flex items-center justify-center"
              aria-label="Ergonomic Vest"
            >
              EV
            </span>
          )}

          {isMobileOpen && (
            <button
              type="button"
              onClick={closeMobileMenu}
              aria-label="Close navigation menu"
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-inkMuted hover:text-ink hover:bg-canvas transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav className="flex-1 py-4 px-2.5 flex flex-col gap-1" aria-label="Main views">
          <span
            className={`px-2.5 pb-1.5 text-[11px] font-semibold text-inkMuted tracking-wide ${
              isOpen || isMobileOpen ? 'block' : 'sr-only'
            }`}
          >
            Monitoring
          </span>

          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showLabel = isOpen || isMobileOpen;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={!showLabel ? item.label : undefined}
                title={!showLabel ? item.label : undefined}
                className={`relative w-full min-h-[44px] flex items-center rounded-lg transition-colors text-sm ${
                  showLabel ? 'justify-start px-3 gap-3' : 'justify-center px-0'
                } ${
                  isActive
                    ? 'bg-brandSoft text-brand font-semibold'
                    : 'text-inkMuted hover:text-ink hover:bg-canvas font-medium'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {showLabel && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-borderline p-2 hidden md:flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-expanded={isOpen}
            aria-label={isOpen ? 'Collapse navigation sidebar' : 'Expand navigation sidebar'}
            className={`w-full min-h-[44px] inline-flex items-center rounded-lg text-inkMuted hover:text-ink hover:bg-canvas transition-colors text-xs font-medium ${
              isOpen ? 'justify-between px-3' : 'justify-center px-0'
            }`}
          >
            {isOpen && <span>Collapse</span>}
            {isOpen ? (
              <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
