import { useState } from 'react';
import { Activity, Building2, LayoutDashboard, Settings as SettingsIcon, Shield } from 'lucide-react';
import { Dashboard } from './pages/Dashboard';
import { CompanyExplorer } from './pages/CompanyExplorer';
import { CompanyDetail } from './pages/CompanyDetail';
import { AutomationCentre } from './pages/AutomationCentre';
import { Settings } from './pages/Settings';

type Page = 'dashboard' | 'companies' | 'company_detail' | 'automation' | 'settings';

export function App() {
  const [page, setPage] = useState<Page>('dashboard');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);

  const openCompany = (id: string) => {
    setSelectedCompanyId(id);
    setPage('company_detail');
  };

  const navItems: Array<{ id: Page; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'companies', label: 'Company Explorer', icon: Building2 },
    { id: 'automation', label: 'Automation Centre', icon: Activity },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">GTM Intelligence</div>
            <div className="text-[11px] text-slate-500">Compliance Account Engine</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = page === id || (page === 'company_detail' && id === 'companies');
            return (
              <button
                key={id}
                onClick={() => setPage(id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 px-5 py-4 text-[11px] text-slate-400">
          MVP v1.0 · ISO 27001 / SOC 2 / GDPR
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          {navItems.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setPage(id)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
                page === id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'
              }`}
            >
              {label.split(' ')[0]}
            </button>
          ))}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-6 lg:p-8">
          {page === 'dashboard' && (
            <Dashboard
              onOpenCompanies={() => setPage('companies')}
              onSelectCompany={openCompany}
            />
          )}
          {page === 'companies' && <CompanyExplorer onSelectCompany={openCompany} />}
          {page === 'company_detail' && selectedCompanyId && (
            <CompanyDetail
              companyId={selectedCompanyId}
              onBack={() => setPage('companies')}
            />
          )}
          {page === 'automation' && <AutomationCentre onSelectCompany={openCompany} />}
          {page === 'settings' && <Settings />}
        </main>
      </div>
    </div>
  );
}

export default App;
