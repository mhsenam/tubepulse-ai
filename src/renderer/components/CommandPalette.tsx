import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  CalendarClock,
  Camera,
  Compass,
  Cookie,
  LayoutDashboard,
  Lightbulb,
  MonitorPlay,
  Search,
  Settings2,
  Zap,
} from 'lucide-react';
import type { PageRoute } from '@shared/types';

interface CommandItem {
  id: string;
  label: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: PageRoute) => void;
  onAutoScan: () => void;
  onManualSnap: () => void;
  onOpenCookies: () => void;
  onOpenDiagnostics: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onAutoScan,
  onManualSnap,
  onOpenCookies,
  onOpenDiagnostics,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const commands: CommandItem[] = useMemo(
    () => [
      {
        id: 'scan',
        label: 'Start Full Channel Auto-Scan (6 Studio Screens)',
        category: 'Capture',
        icon: Zap,
        action: () => {
          onClose();
          onAutoScan();
        },
      },
      {
        id: 'snap',
        label: 'Snap Current Studio Screen',
        category: 'Capture',
        icon: Camera,
        action: () => {
          onClose();
          onManualSnap();
        },
      },
      {
        id: 'cookies',
        label: 'Open Session & Cookie Manager',
        category: 'Studio',
        icon: Cookie,
        action: () => {
          onClose();
          onOpenCookies();
        },
      },
      {
        id: 'diag',
        label: 'Open Antigravity & Studio Diagnostics',
        category: 'System',
        icon: Settings2,
        action: () => {
          onClose();
          onOpenDiagnostics();
        },
      },
      {
        id: 'nav-dashboard',
        label: 'Go to Command Center Dashboard',
        category: 'Navigation',
        icon: LayoutDashboard,
        action: () => {
          onNavigate('dashboard');
          onClose();
        },
      },
      {
        id: 'nav-studio',
        label: 'Go to Embedded YouTube Studio Browser',
        category: 'Navigation',
        icon: MonitorPlay,
        action: () => {
          onNavigate('studio');
          onClose();
        },
      },
      {
        id: 'nav-vault',
        label: 'Go to Capture Vault & History',
        category: 'Navigation',
        icon: Archive,
        action: () => {
          onNavigate('vault');
          onClose();
        },
      },
      {
        id: 'nav-schedule',
        label: 'Go to Schedule & Release Timing Auditor',
        category: 'Navigation',
        icon: CalendarClock,
        action: () => {
          onNavigate('schedule');
          onClose();
        },
      },
      {
        id: 'nav-diagnostic',
        label: 'Go to Deep Channel Diagnostic (Persian RTL)',
        category: 'Navigation',
        icon: Activity,
        action: () => {
          onNavigate('diagnostic');
          onClose();
        },
      },
      {
        id: 'nav-algorithm',
        label: 'Go to 2026/2027 Algorithm Radar',
        category: 'Navigation',
        icon: Compass,
        action: () => {
          onNavigate('algorithm');
          onClose();
        },
      },
      {
        id: 'nav-ideas',
        label: 'Go to High-Growth Video Blueprints',
        category: 'Navigation',
        icon: Lightbulb,
        action: () => {
          onNavigate('ideas');
          onClose();
        },
      },
    ],
    [onAutoScan, onClose, onManualSnap, onNavigate, onOpenCookies, onOpenDiagnostics]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
    );
  }, [commands, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-24 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl glass-panel rounded-2xl overflow-hidden shadow-2xl border border-white/[0.12]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-[#6366F1]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filtered[0]) filtered[0].action();
            }}
            placeholder="Type a command or jump to module..."
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none"
          />
          <kbd className="text-[10px] font-mono-num text-zinc-500 px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/10">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.map((cmd) => {
            const Icon = cmd.icon;
            return (
              <button
                key={cmd.id}
                onClick={cmd.action}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/[0.07] text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 text-zinc-400 group-hover:text-[#FF2E54] transition-colors" />
                  <span className="text-xs font-medium text-zinc-200">{cmd.label}</span>
                </div>
                <span className="text-[10px] text-zinc-500 px-2 py-0.5 rounded-full bg-white/[0.04]">
                  {cmd.category}
                </span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-xs text-zinc-500">No matching commands</div>
          )}
        </div>
      </div>
    </div>
  );
};
