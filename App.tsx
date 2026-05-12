
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  LayoutDashboard, 
  Settings, 
  Activity, 
  Users, 
  Radio, 
  Cpu, 
  ChevronLeft, 
  ChevronRight,
  Bell,
  Calendar,
  Waves,
  Wifi,
  WifiOff,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { Station, Telemetry, Contact, FloodZone } from './types';
import { INITIAL_STATIONS } from './constants';
import Dashboard from './components/Dashboard';
import StationManager from './components/StationManager';
import ContactManager from './components/ContactManager';
import Simulator from './components/Simulator';
import IntegrationDocs from './components/IntegrationDocs';
import FloodSimulator from './components/FloodSimulator';
import { fetchDeviceRealtime, fetchSensorDataHourly, buildTelemetryFromDeviceData, transformHourlyDataToTelemetry, isDataFresh, refreshTokenIfNeeded } from './services/plugfieldService';

// ── Helpers seguros para localStorage ──────────────────────────────────────
function safeLoadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch (e) {
    console.warn(`[S.I.A.lertas] Dados corrompidos em "${key}", resetando para valores padrão.`);
    localStorage.removeItem(key);
    return fallback;
  }
}

function safeSaveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`[S.I.A.lertas] Falha ao salvar "${key}" — possível storage cheio.`, e);
  }
}

// ── Tabs disponíveis ───────────────────────────────────────────────────────
type TabId = 'dashboard' | 'stations' | 'contacts' | 'simulator' | 'api' | 'flood-model';

const VALID_TABS: TabId[] = ['dashboard', 'stations', 'contacts', 'simulator', 'api', 'flood-model'];

// ── Status do polling ──────────────────────────────────────────────────────
type PollingStatus = 'idle' | 'polling' | 'success' | 'error' | 'no-credentials';

const App: React.FC = () => {
  // ── Estado com persistência e tolerância a falhas ────────────────────────
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    const saved = safeLoadJSON<string>('sialertas_activeTab', 'dashboard');
    return VALID_TABS.includes(saved as TabId) ? (saved as TabId) : 'dashboard';
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() =>
    safeLoadJSON<boolean>('sialertas_sidebar', false)
  );
  
  const [stations, setStations] = useState<Station[]>(() =>
    safeLoadJSON<Station[]>('sialertas_stations_v5', INITIAL_STATIONS)
  );
  const [telemetries, setTelemetries] = useState<Telemetry[]>(() =>
    safeLoadJSON<Telemetry[]>('sialertas_telemetry', [])
  );
  const [contacts, setContacts] = useState<Contact[]>(() =>
    safeLoadJSON<Contact[]>('sialertas_contacts', [])
  );
  const [floodZones, setFloodZones] = useState<FloodZone[]>(() =>
    safeLoadJSON<FloodZone[]>('sialertas_floodZones', [])
  );

  // ── Status visual do polling ─────────────────────────────────────────────
  const [pollingStatus, setPollingStatus] = useState<PollingStatus>('idle');
  const [lastPollingTime, setLastPollingTime] = useState<string | null>(null);
  const [pollingError, setPollingError] = useState<string | null>(null);

  // ── Persistência reativa ─────────────────────────────────────────────────
  useEffect(() => { safeSaveJSON('sialertas_stations_v5', stations); }, [stations]);
  useEffect(() => {
    // Limitar o que vamos salvar para evitar quota exceeded no localStorage (~5MB)
    const limited = telemetries.slice(0, 200);
    safeSaveJSON('sialertas_telemetry', limited);
  }, [telemetries]);
  useEffect(() => { safeSaveJSON('sialertas_contacts', contacts); }, [contacts]);
  useEffect(() => { safeSaveJSON('sialertas_floodZones', floodZones); }, [floodZones]);
  useEffect(() => { safeSaveJSON('sialertas_activeTab', activeTab); }, [activeTab]);
  useEffect(() => { safeSaveJSON('sialertas_sidebar', isSidebarCollapsed); }, [isSidebarCollapsed]);

  // ── Handler estável (sem stale closure) ──────────────────────────────────
  const handleAddTelemetry = useCallback((telemetry: Telemetry) => {
    setTelemetries(prev => [telemetry, ...prev].slice(0, 1000));
    setStations(prev => prev.map(s => {
      if (s.id === telemetry.stationId) {
        const newHistory = telemetry.data.rainHistory24h 
          ? telemetry.data.rainHistory24h 
          : [telemetry.data.rain, ...s.rainHistory].slice(0, 24);
        
        return {
          ...s,
          current: { ...telemetry.data, lastUpdate: telemetry.timestamp },
          rainHistory: newHistory
        };
      }
      return s;
    }));
  }, []);

  // ── Ref para manter a referência mais recente das stations no polling ────
  const stationsRef = useRef(stations);
  useEffect(() => { stationsRef.current = stations; }, [stations]);

  // ── AUTOMATIZAÇÃO DA PLUGFIELD - WORKER EM TEMPO REAL ────────────────────
  useEffect(() => {
    const pollPlugfieldTelemetry = async () => {
       console.log('[S.I.A.lertas] Iniciando ciclo de polling em tempo real...');
       setPollingStatus('polling');
       setPollingError(null);
       
       const authRaw = localStorage.getItem('sialertas_plugfield_auth');
       if (!authRaw) {
         console.log('[S.I.A.lertas] Polling abortado: sem credenciais.');
         setPollingStatus('no-credentials');
         return;
       }
       
       let auth;
       try {
         auth = JSON.parse(authRaw);
       } catch (e) {
         console.warn('[S.I.A.lertas] Auth corrompido no localStorage, ignorando ciclo de polling.');
         setPollingStatus('error');
         setPollingError('Credenciais corrompidas no armazenamento local.');
         return;
       }
       if (!auth.apiKey) {
         setPollingStatus('no-credentials');
         return;
       }

       // Se não tem token mas tem credenciais, tentar renovar automaticamente
       if (!auth.accessToken && auth.username && auth.password) {
         try {
           console.log('[S.I.A.lertas] Sem token, tentando autenticação automática...');
           auth = await refreshTokenIfNeeded(auth);
         } catch (refreshErr) {
           console.error('[S.I.A.lertas] Falha na autenticação automática:', refreshErr);
           setPollingStatus('error');
           setPollingError('Falha na autenticação automática. Verifique suas credenciais.');
           return;
         }
       }

       if (!auth.accessToken) {
         setPollingStatus('no-credentials');
         return;
       }

       const currentStations = stationsRef.current;
       const stationsWithPlugfield = currentStations.filter(s => s.plugfieldDeviceId);
       console.log(`[S.I.A.lertas] Encontradas ${stationsWithPlugfield.length} estações para polling.`);
       if (stationsWithPlugfield.length === 0) {
         setPollingStatus('success');
         setLastPollingTime(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
         return;
       }

       let successCount = 0;
       let errorCount = 0;
       let skippedCount = 0;

       for (const station of stationsWithPlugfield) {
         try {
           // Estratégia dual: tempo real (device) + histórico (hourly)
           let telemetryObj: import('./types').Telemetry | null = null;

           try {
             // 1. Buscar dados em TEMPO REAL via GET /device/{id}
             console.log(`[S.I.A.lertas] Buscando /device/${station.plugfieldDeviceId} para ${station.name}`);
             const deviceData = await fetchDeviceRealtime(auth, station.plugfieldDeviceId!);

             // 2. Buscar dados horários para acumulados (pode falhar separadamente)
             let hourlyData: any[] | null = null;
             try {
               hourlyData = await fetchSensorDataHourly(auth, station.plugfieldDeviceId!);
             } catch (hourlyErr) {
               console.warn(`[S.I.A.lertas] Dados horários indisponíveis para ${station.name}, usando apenas tempo real.`);
             }

             // 3. Combinar ambos para telemetria completa
             telemetryObj = buildTelemetryFromDeviceData(station, deviceData, hourlyData);
           } catch (realtimeErr: any) {
             // Se o erro for de autenticação, tentar renovar o token uma vez
             if (realtimeErr?.message?.includes('401') || realtimeErr?.message?.includes('403')) {
               try {
                 auth = await refreshTokenIfNeeded(auth);
                 // Retry com novo token
                 const deviceData = await fetchDeviceRealtime(auth, station.plugfieldDeviceId!);
                 telemetryObj = buildTelemetryFromDeviceData(station, deviceData, null);
               } catch (retryErr) {
                 console.error(`[S.I.A.lertas] Re-tentativa falhou para ${station.name}`, retryErr);
               }
             }
             
             if (!telemetryObj) {
               // Fallback: se o endpoint /device/{id} falhar, usar apenas hourly
               console.warn(`[S.I.A.lertas] Endpoint real-time falhou para ${station.name}, usando dados horários como fallback.`);
               try {
                 const rawData = await fetchSensorDataHourly(auth, station.plugfieldDeviceId!);
                 telemetryObj = transformHourlyDataToTelemetry(station, rawData);
               } catch (fallbackErr) {
                 console.error(`[S.I.A.lertas] Fallback horário também falhou para ${station.name}`, fallbackErr);
               }
             }
           }

           if (telemetryObj) {
              // Verificar se os dados são realmente novos (evitar duplicatas)
              if (isDataFresh(station, telemetryObj.data)) {
                console.log(`[S.I.A.lertas] ✓ Telemetria atualizada para ${station.name}`);
                handleAddTelemetry(telemetryObj);
                successCount++;
              } else {
                console.log(`[S.I.A.lertas] ⊘ Dados idênticos (sem mudança) para ${station.name}, pulando.`);
                skippedCount++;
              }
           } else {
             errorCount++;
           }
         } catch (error) {
           console.error("Erro na Ingestão do Plugfield para a estação", station.id, error);
           errorCount++;
         }
       }

       // Atualizar status visual
       if (errorCount > 0 && successCount === 0 && skippedCount === 0) {
         setPollingStatus('error');
         setPollingError(`Falha em ${errorCount} estação(ões).`);
       } else {
         setPollingStatus('success');
       }
       setLastPollingTime(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
       console.log(`[S.I.A.lertas] Ciclo concluído: ${successCount} atualizadas, ${skippedCount} inalteradas, ${errorCount} erros.`);
    };

    // Execução imediata ao carregar
    pollPlugfieldTelemetry();
    
    // Configurado para o melhor desempenho em consumo de API pluviométrica (de 5 em 5 minutos é o ideal).
    const timer = setInterval(pollPlugfieldTelemetry, 300000); 

    return () => clearInterval(timer);
  }, [handleAddTelemetry]);

  const menuItems = [
    { id: 'dashboard', label: 'Monitoramento', icon: LayoutDashboard },
    { id: 'stations', label: 'Estações IoT', icon: Activity },
    { id: 'contacts', label: 'Contatos', icon: Users },
    { id: 'simulator', label: 'Simulador IoT', icon: Cpu },
    { id: 'flood-model', label: 'Modelo de Inundação', icon: Waves },
    { id: 'api', label: 'Integração', icon: Settings },
  ];

  // ── Componente de status do polling ──────────────────────────────────────
  const PollingIndicator = () => {
    const statusConfig = {
      'idle': { icon: <Wifi size={14} className="text-slate-500" />, text: 'Aguardando', color: 'text-slate-500' },
      'polling': { icon: <RefreshCw size={14} className="text-blue-400 animate-spin" />, text: 'Sincronizando...', color: 'text-blue-400' },
      'success': { icon: <Wifi size={14} className="text-emerald-400" />, text: lastPollingTime ? `Atualizado ${lastPollingTime}` : 'Conectado', color: 'text-emerald-400' },
      'error': { icon: <AlertCircle size={14} className="text-red-400" />, text: pollingError || 'Erro', color: 'text-red-400' },
      'no-credentials': { icon: <WifiOff size={14} className="text-amber-400" />, text: 'Sem credenciais', color: 'text-amber-400' },
    };
    
    const cfg = statusConfig[pollingStatus];
    
    return (
      <div className={`flex items-center gap-1.5 text-xs font-medium ${cfg.color}`} title={pollingError || undefined}>
        {cfg.icon}
        <span className="hidden sm:inline">{cfg.text}</span>
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-inter">
      {/* Sidebar */}
      <aside 
        className={`relative flex flex-col bg-slate-900/50 backdrop-blur-xl border-r border-slate-800 transition-all duration-300 ease-in-out z-50 ${isSidebarCollapsed ? 'w-20' : 'w-64'}`}
      >
        {/* Logo Section */}
        <div className="p-6 flex items-center gap-3">
          <div className="bg-gradient-to-br from-blue-600 to-cyan-500 p-2 rounded-xl shadow-lg shadow-blue-500/20 shrink-0">
            <Radio className="text-white" size={24} />
          </div>
          {!isSidebarCollapsed && (
            <h1 className="text-xl font-bold tracking-tight text-white animate-in fade-in duration-500">
              S.I.A.<span className="text-blue-400">lertas</span>
            </h1>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 space-y-2 mt-4">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as TabId)}
                className={`w-full flex items-center gap-4 px-3 py-3 rounded-xl transition-all group relative ${
                  isActive 
                  ? 'bg-blue-600/10 text-blue-400 border border-blue-500/20' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <Icon size={22} className={isActive ? 'text-blue-400' : 'group-hover:scale-110 transition-transform'} />
                {!isSidebarCollapsed && (
                  <span className="font-medium text-sm whitespace-nowrap">{item.label}</span>
                )}
                {isActive && (
                  <div className="absolute left-0 w-1 h-6 bg-blue-500 rounded-r-full shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* User / Footer Section */}
        <div className="p-4 border-t border-slate-800">
           {!isSidebarCollapsed && (
             <div className="bg-slate-800/40 p-3 rounded-xl mb-4">
               <p className="text-[10px] font-bold text-slate-500 uppercase">Defesa Civil</p>
               <p className="text-xs font-semibold text-slate-300">Operador Fortaleza</p>
             </div>
           )}
           <button 
             onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
             className="w-full flex items-center justify-center p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
           >
             {isSidebarCollapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
           </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Top Content Bar */}
        <header className="h-16 flex items-center justify-between px-8 bg-slate-950/50 backdrop-blur-md border-b border-slate-800 shrink-0 sticky top-0 z-40">
           <div className="flex items-center gap-2 text-slate-400 text-sm font-medium">
              <Calendar size={16} />
              <span>{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
           </div>
           
           <div className="flex items-center gap-4">
              {/* Status do Polling em tempo real */}
              <PollingIndicator />
              
              <div className="h-5 w-px bg-slate-800" />
              
              <button className="p-2 text-slate-400 hover:text-white relative">
                 <Bell size={20} />
                 <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border-2 border-slate-950" />
              </button>
              <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-xs text-white border border-white/10">
                 DC
              </div>
           </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 lg:p-10 custom-scrollbar">
          <div className="max-w-7xl mx-auto">
            {activeTab === 'dashboard' && <Dashboard stations={stations} telemetries={telemetries} floodZones={floodZones} onUpdateFloodZones={setFloodZones} />}
            {activeTab === 'stations' && <StationManager stations={stations} setStations={setStations} />}
            {activeTab === 'contacts' && <ContactManager contacts={contacts} setContacts={setContacts} />}
            {activeTab === 'simulator' && <Simulator stations={stations} onAddTelemetry={handleAddTelemetry} />}
            {activeTab === 'flood-model' && <FloodSimulator stations={stations} onSimulationComplete={setFloodZones} />}
            {activeTab === 'api' && <IntegrationDocs stations={stations} />}
          </div>
        </main>
      </div>
    </div>
  );
};

export default App;
