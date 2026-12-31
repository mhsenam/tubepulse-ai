import React from 'react';
import {
  Activity,
  Archive,
  Brain,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Compass,
  LayoutDashboard,
  Lightbulb,
  Loader2,
  MonitorPlay,
  Settings2,
} from 'lucide-react';
import type { PageRoute } from '@shared/types';
import type { AiJobKey } from '../context/AiJobsContext';

interface SidebarProps {
  activeRoute: PageRoute;
  collapsed: boolean;
  runningJobs: Record<AiJobKey, boolean>;
  onToggleCollapse: () => void;
  onNavigate: (route: PageRoute) => void;
  onOpenDiagnostics: () => void;
}

const ROUTE_TO_JOB: Partial<Record<PageRoute, AiJobKey>> = {
  schedule: 'schedule',
  diagnostic: 'diagnostic',
  algorithm: 'algorithm',
  ideas: 'ideas',
};

const NAV_ITEMS: Array<{
  id: PageRoute;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: string;
}> = [
  { id: 'dashboard', label: 'Command Center', sub: 'Bento Overview', icon: LayoutDashboard },
  {
    id: 'chat',
    label: 'AI Channel Chat',
    sub: 'Neural Memory Brain',
    icon: Brain,
    accent: 'text-[#10B981]',
  },
  {
    id: 'studio',
    label: 'Studio Browser',
    sub: 'Live Chromium',
    icon: MonitorPlay,
    accent: 'text-[#FF2E54]',
  },
  { id: 'vault', label: 'Capture Vault', sub: 'SQLite History', icon: Archive },
  { id: 'schedule', label: 'Schedule Auditor', sub: 'Timing & Heatmap', icon: CalendarClock },
  { id: 'diagnostic', label: 'Deep Diagnostic', sub: 'Health & 30d Plan', icon: Activity },
  { id: 'algorithm', label: 'Algorithm Radar', sub: '2026/2027 Signals', icon: Compass },
  { id: 'ideas', label: 'Growth Blueprints', sub: 'Kanban & Scripts', icon: Lightbulb },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  collapsed,
  runningJobs,
  onToggleCollapse,
  onNavigate,
  onOpenDiagnostics,
}) => {
  return (
    <aside
      className={`shrink-0 h-full p-2.5 flex flex-col justify-between transition-all duration-200 ${
        collapsed ? 'w-[72px]' : 'w-[232px]'
      }`}
    >
      <div className="glass-card rounded-2xl p-2 flex flex-col h-full justify-between">
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2 py-1.5 mb-1">
            {!collapsed && (
              <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                Workspaces
              </span>
            )}
            <button
              onClick={onToggleCollapse}
              className="p-1 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-100 transition-colors ml-auto cursor-pointer"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            const jobKey = ROUTE_TO_JOB[item.id];
            const isJobRunning = Boolean(jobKey && runningJobs[jobKey]);
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl transition-all cursor-pointer group relative ${
                  isActive
                    ? 'bg-white/[0.09] text-white border border-white/[0.1] shadow-inner'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-[#FF2E54] shadow-[0_0_10px_#FF2E54]" />
                )}
                {isJobRunning ? (
                  <Loader2 className="w-4 h-4 shrink-0 text-[#6366F1] animate-spin" />
                ) : (
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? item.accent || 'text-[#6366F1]'
                        : 'text-zinc-400 group-hover:text-zinc-200'
                    }`}
                  />
                )}
                {!collapsed && (
                  <div className="text-left overflow-hidden flex-1">
                    <div className="text-xs font-semibold truncate">{item.label}</div>
                    <div className="text-[10px] text-zinc-500 truncate">
                      {isJobRunning ? 'Generating...' : item.sub}
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-white/[0.07]">
          <button
            onClick={onOpenDiagnostics}
            title="Engine Diagnostics & Settings"
            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
          >
            <Settings2 className="w-4 h-4 shrink-0" />
            {!collapsed && (
              <div className="text-left">
                <div className="text-xs font-medium">Diagnostics & Keys</div>
                <div className="text-[10px] text-zinc-500">Antigravity • DPAPI</div>
              </div>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
};
