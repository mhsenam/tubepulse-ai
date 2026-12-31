import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AiStreamEvent,
  CapturedScreenshotRecord,
  FontScale,
  PageRoute,
  ScanProgressEvent,
  ThemeMode,
} from '@shared/types';
import { api } from './lib/api';
import { AiJobsProvider, useAiJobs } from './context/AiJobsContext';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { CommandPalette } from './components/CommandPalette';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { CookieDrawer } from './components/CookieDrawer';
import { ScanProgressHud } from './components/ScanProgressHud';
import { LightboxModal } from './components/LightboxModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardPage } from './pages/DashboardPage';

const ChannelChatPage = lazy(() =>
  import('./pages/ChannelChatPage').then((m) => ({ default: m.ChannelChatPage }))
);
const StudioBrowserPage = lazy(() =>
  import('./pages/StudioBrowserPage').then((m) => ({ default: m.StudioBrowserPage }))
);
const CaptureVaultPage = lazy(() =>
  import('./pages/CaptureVaultPage').then((m) => ({ default: m.CaptureVaultPage }))
);
const ScheduleAuditorPage = lazy(() =>
  import('./pages/ScheduleAuditorPage').then((m) => ({ default: m.ScheduleAuditorPage }))
);
const DiagnosticPage = lazy(() =>
  import('./pages/DiagnosticPage').then((m) => ({ default: m.DiagnosticPage }))
);
const AlgorithmRadarPage = lazy(() =>
  import('./pages/AlgorithmRadarPage').then((m) => ({ default: m.AlgorithmRadarPage }))
);
const GrowthIdeasPage = lazy(() =>
  import('./pages/GrowthIdeasPage').then((m) => ({ default: m.GrowthIdeasPage }))
);

const THEME_ORDER: ThemeMode[] = ['dark', 'light', 'system'];
const FONT_ORDER: FontScale[] = ['sm', 'md', 'lg', 'xl'];

function AppShell() {
  const qc = useQueryClient();
  const { running: runningJobs } = useAiJobs();

  const [route, setRoute] = useState<PageRoute>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [diagOpen, setDiagOpen] = useState(false);
  const [cookieOpen, setCookieOpen] = useState(false);
  const [lightboxShot, setLightboxShot] = useState<CapturedScreenshotRecord | null>(null);

  const [themeMode, setThemeMode] = useState<ThemeMode>('dark');
  const [fontScale, setFontScale] = useState<FontScale>('md');

  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgressEvent | null>(null);
  const [scanThumbs, setScanThumbs] = useState<CapturedScreenshotRecord[]>([]);
  const [aiToast, setAiToast] = useState<AiStreamEvent | null>(null);

  // Load persisted appearance settings
  useEffect(() => {
    api.settings.get().then((s) => {
      if (s.themeMode) setThemeMode(s.themeMode);
      if (s.fontScale) setFontScale(s.fontScale);
    });
  }, []);

  // Apply Dark / Light / System theme on <html>
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = themeMode === 'system' ? (mq.matches ? 'dark' : 'light') : themeMode;
      document.documentElement.setAttribute('data-theme', resolved);
      document.documentElement.classList.toggle('dark', resolved === 'dark');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [themeMode]);

  // Apply font scale on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-font-scale', fontScale);
  }, [fontScale]);

  const handleCycleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next = THEME_ORDER[(THEME_ORDER.indexOf(prev) + 1) % THEME_ORDER.length];
      api.settings.update({ themeMode: next });
      return next;
    });
  }, []);

  const handleCycleFontScale = useCallback(() => {
    setFontScale((prev) => {
      const next = FONT_ORDER[(FONT_ORDER.indexOf(prev) + 1) % FONT_ORDER.length];
      api.settings.update({ fontScale: next });
      return next;
    });
  }, []);

  const { data: studioStatus, refetch: refetchStudio } = useQuery({
    queryKey: ['studio-status'],
    queryFn: () => api.studio.getStatus(),
    refetchInterval: 15000,
  });

  const { data: aiStatus, refetch: refetchAi } = useQuery({
    queryKey: ['ai-status'],
    queryFn: () => api.ai.getStatus(),
    refetchInterval: 60000,
  });

  const { data: runs = [] } = useQuery({
    queryKey: ['capture-runs'],
    queryFn: () => api.db.getCaptureRuns(),
  });

  // Global Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Subscribe to Capture Engine progress
  useEffect(() => {
    const unsub = api.capture.onProgress((ev) => {
      setScanProgress(ev);
      if (ev.latestScreenshot) {
        setScanThumbs((prev) => [...prev, ev.latestScreenshot!]);
      }
      if (ev.stage === 'completed' || ev.stage === 'cancelled' || ev.stage === 'error') {
        setIsScanning(false);
        qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
        qc.invalidateQueries({ queryKey: ['capture-runs'] });
        qc.invalidateQueries({ queryKey: ['videos'] });
        refetchStudio();
      }
    });
    return unsub;
  }, [qc, refetchStudio]);

  // Subscribe to AI stream status (suppress noisy toast for interactive chat — chat has its own thinking animation)
  useEffect(() => {
    const unsub = api.ai.onStream((ev) => {
      if (ev.taskType === 'chat') return;
      setAiToast(ev);
      if (ev.status === 'completed' || ev.status === 'error') {
        setTimeout(() => setAiToast(null), 4000);
      }
    });
    return unsub;
  }, []);

  const handleAutoScan = useCallback(async () => {
    if (isScanning) return;
    setRoute('studio');
    setIsScanning(true);
    setScanThumbs([]);
    setScanProgress({
      runId: 0,
      stage: 'navigating',
      stepIndex: 0,
      totalSteps: 6,
      label: 'Starting Full Channel Auto-Scan...',
    });
    try {
      await api.capture.startAutoScan();
    } catch {
      setIsScanning(false);
    }
  }, [isScanning]);

  const handleManualSnap = useCallback(async () => {
    if (isScanning) return;
    setRoute('studio');
    try {
      const res = await api.capture.manualSnap();
      await qc.invalidateQueries({ queryKey: ['capture-runs'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      setLightboxShot(res.screenshot);
    } catch (err) {
      console.error(err);
    }
  }, [isScanning, qc]);

  const overlayActive = cmdOpen || diagOpen || cookieOpen || Boolean(lightboxShot);
  const recentShots = runs[0]?.screenshots || scanThumbs;

  return (
    <div className="app-shell h-screen w-screen flex flex-col overflow-hidden bg-[#07070A] text-zinc-100">
      <TitleBar
        studioStatus={studioStatus}
        aiStatus={aiStatus}
        isScanning={isScanning}
        themeMode={themeMode}
        fontScale={fontScale}
        onCycleTheme={handleCycleTheme}
        onCycleFontScale={handleCycleFontScale}
        onQuickAutoScan={handleAutoScan}
        onOpenDiagnostics={() => setDiagOpen(true)}
        onOpenCommandPalette={() => setCmdOpen(true)}
      />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          activeRoute={route}
          collapsed={sidebarCollapsed}
          runningJobs={runningJobs}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          onNavigate={setRoute}
          onOpenDiagnostics={() => setDiagOpen(true)}
        />

        <main className="flex-1 h-full overflow-hidden relative">
          <Suspense
            fallback={
              <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="h-40 glass-card rounded-2xl animate-pulse" />
                <div className="h-40 glass-card rounded-2xl animate-pulse" />
                <div className="h-40 glass-card rounded-2xl animate-pulse" />
              </div>
            }
          >
            {route === 'dashboard' && (
              <DashboardPage
                onNavigate={setRoute}
                onAutoScan={handleAutoScan}
                onInspectScreenshot={setLightboxShot}
              />
            )}
            {route === 'chat' && <ChannelChatPage />}
            {route === 'studio' && (
              <StudioBrowserPage
                suspended={overlayActive}
                isScanning={isScanning}
                scanProgress={scanProgress}
                recentShots={recentShots}
                onOpenCookies={() => setCookieOpen(true)}
                onManualSnap={handleManualSnap}
                onAutoScan={handleAutoScan}
                onCancelScan={() => api.capture.cancelScan()}
                onDismissScan={() => setScanProgress(null)}
                onOpenDashboard={() => setRoute('dashboard')}
                onInspectScreenshot={setLightboxShot}
              />
            )}
            {route === 'vault' && <CaptureVaultPage onInspectScreenshot={setLightboxShot} />}
            {route === 'schedule' && <ScheduleAuditorPage />}
            {route === 'diagnostic' && <DiagnosticPage />}
            {route === 'algorithm' && <AlgorithmRadarPage />}
            {route === 'ideas' && <GrowthIdeasPage />}
          </Suspense>
        </main>
      </div>

      {/* Live AI Stream Toast */}
      {aiToast && (
        <div className="fixed bottom-4 left-4 z-40 glass-panel px-4 py-2.5 rounded-xl border border-[#6366F1]/40 text-xs text-zinc-200 flex items-center gap-2 shadow-xl">
          <span
            className={`w-2 h-2 rounded-full ${
              aiToast.status === 'error'
                ? 'bg-[#FF2E54]'
                : aiToast.status === 'completed'
                ? 'bg-[#10B981]'
                : 'bg-[#6366F1] animate-pulse'
            }`}
          />
          <span>{aiToast.message}</span>
        </div>
      )}

      {route !== 'studio' && (
        <ScanProgressHud
          progress={scanProgress}
          thumbnails={scanThumbs}
          onCancel={() => api.capture.cancelScan()}
          onDismiss={() => setScanProgress(null)}
        />
      )}

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onNavigate={setRoute}
        onAutoScan={handleAutoScan}
        onManualSnap={handleManualSnap}
        onOpenCookies={() => setCookieOpen(true)}
        onOpenDiagnostics={() => setDiagOpen(true)}
      />

      <DiagnosticsModal
        open={diagOpen}
        onClose={() => setDiagOpen(false)}
        studioStatus={studioStatus}
        aiStatus={aiStatus}
        onRefreshStatus={() => {
          refetchStudio();
          refetchAi();
        }}
        onAppearanceChanged={(nextTheme, nextFont) => {
          setThemeMode(nextTheme);
          setFontScale(nextFont);
        }}
      />

      <CookieDrawer
        open={cookieOpen}
        onClose={() => setCookieOpen(false)}
        studioStatus={studioStatus}
        onStatusUpdated={() => refetchStudio()}
      />

      <LightboxModal screenshot={lightboxShot} onClose={() => setLightboxShot(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AiJobsProvider>
        <AppShell />
      </AiJobsProvider>
    </ErrorBoundary>
  );
}
