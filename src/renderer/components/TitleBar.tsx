import React from 'react';
import {
  Activity,
  Cpu,
  Globe,
  Minus,
  Monitor,
  Moon,
  Radio,
  Search,
  Square,
  Sun,
  Type,
  X,
  Zap,
} from 'lucide-react';
import type { AiEngineStatus, FontScale, StudioSessionStatus, ThemeMode } from '@shared/types';
import { api } from '../lib/api';
import appIcon from '../assets/icon.png';

interface TitleBarProps {
  studioStatus?: StudioSessionStatus;
  aiStatus?: AiEngineStatus;
  isScanning: boolean;
  themeMode: ThemeMode;
  fontScale: FontScale;
  onCycleTheme: () => void;
  onCycleFontScale: () => void;
  onQuickAutoScan: () => void;
  onOpenDiagnostics: () => void;
  onOpenCommandPalette: () => void;
}

const FONT_LABELS: Record<FontScale, string> = {
  sm: 'S',
  md: 'M',
  lg: 'L',
  xl: 'XL',
};

export const TitleBar: React.FC<TitleBarProps> = ({
  studioStatus,
  aiStatus,
  isScanning,
  themeMode,
  fontScale,
  onCycleTheme,
  onCycleFontScale,
  onQuickAutoScan,
  onOpenDiagnostics,
  onOpenCommandPalette,
}) => {
  const ThemeIcon = themeMode === 'light' ? Sun : themeMode === 'system' ? Monitor : Moon;
  const themeLabel =
    themeMode === 'light' ? 'Light' : themeMode === 'system' ? 'System' : 'Dark';
  return (
    <header className="h-11 shrink-0 flex items-center justify-between px-3 border-b border-white/[0.08] bg-[#09090E]/90 backdrop-blur-xl app-drag select-none z-40">
      {/* Left Brand */}
      <div className="flex items-center gap-2.5 app-no-drag">
        <img
          src={appIcon}
          alt="TubePulse AI"
          className="w-6 h-6 rounded-md shadow-lg shadow-[#FF2E54]/20"
        />
        <span className="text-xs font-bold tracking-wide text-zinc-100">
          TubePulse <span className="text-[#FF2E54]">AI</span>
        </span>
        <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono-num rounded bg-white/[0.05] text-zinc-400 border border-white/[0.06]">
          2027
        </span>
      </div>

      {/* Center Command Search & Status Pills */}
      <div className="flex items-center gap-2 app-no-drag">
        <button
          onClick={onOpenCommandPalette}
          className="hidden md:flex items-center gap-2 px-3 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-xs text-zinc-400 transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-zinc-500" />
          <span>Command Palette...</span>
          <kbd className="ml-2 px-1.5 py-0.5 text-[10px] font-mono-num rounded bg-black/50 text-zinc-400 border border-white/10">
            Ctrl K
          </kbd>
        </button>

        {/* Studio Session Pill */}
        <button
          onClick={onOpenDiagnostics}
          title="YouTube Studio Session Status"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] transition-colors cursor-pointer"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              studioStatus?.loggedIn
                ? 'bg-[#10B981] shadow-[0_0_8px_#10B981]'
                : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
            }`}
          />
          <Globe className="w-3 h-3 text-zinc-400" />
          <span className="text-zinc-300 font-medium">
            {studioStatus?.loggedIn ? 'Studio Active' : 'Studio Sign-In'}
          </span>
        </button>

        {/* Antigravity AI Engine Pill */}
        <button
          onClick={onOpenDiagnostics}
          title="Antigravity AI Engine Diagnostics"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] transition-colors cursor-pointer"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              aiStatus?.ready
                ? 'bg-[#6366F1] shadow-[0_0_8px_#6366F1]'
                : 'bg-[#FF2E54] shadow-[0_0_8px_#FF2E54]'
            }`}
          />
          <Cpu className="w-3 h-3 text-zinc-400" />
          <span className="text-zinc-300 font-medium">
            {aiStatus?.provider === 'antigravity_cli'
              ? 'Antigravity CLI'
              : aiStatus?.provider === 'claude_cli'
              ? 'Claude Code'
              : aiStatus?.provider === 'codex_cli'
              ? 'Codex CLI'
              : aiStatus?.ready
              ? 'Gemini Fallback'
              : 'AI Offline'}
          </span>
        </button>

        {/* Quick Auto-Scan Trigger */}
        <button
          onClick={onQuickAutoScan}
          disabled={isScanning}
          className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gradient-to-r from-[#FF2E54] to-[#E11D48] hover:brightness-110 disabled:opacity-50 text-white text-[11px] font-semibold shadow-md shadow-[#FF2E54]/25 transition-all cursor-pointer"
        >
          {isScanning ? (
            <>
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Scanning...</span>
            </>
          ) : (
            <>
              <Zap className="w-3.5 h-3.5" />
              <span>Auto-Scan</span>
            </>
          )}
        </button>
      </div>

      {/* Right Appearance & Native Window Controls */}
      <div className="flex items-center gap-1 app-no-drag">
        <button
          onClick={onCycleFontScale}
          title={`Font Size: ${FONT_LABELS[fontScale]} (click to change)`}
          className="h-7 px-2 rounded-md flex items-center gap-1 text-[11px] font-mono-num text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <Type className="w-3.5 h-3.5" />
          <span>{FONT_LABELS[fontScale]}</span>
        </button>

        <button
          onClick={onCycleTheme}
          title={`Theme: ${themeLabel} (click to switch Dark / Light / System)`}
          className="h-7 px-2 rounded-md flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer mr-1"
        >
          <ThemeIcon className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">{themeLabel}</span>
        </button>

        <button
          onClick={() => api.window.minimize()}
          className="w-8 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          aria-label="Minimize"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => api.window.maximize()}
          className="w-8 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          aria-label="Maximize"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={() => api.window.close()}
          className="w-8 h-7 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#FF2E54] transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
