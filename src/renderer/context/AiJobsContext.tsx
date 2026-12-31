import React, { createContext, useCallback, useContext, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

export type AiJobKey = 'diagnostic' | 'schedule' | 'algorithm' | 'ideas';

interface AiJobsContextValue {
  running: Record<AiJobKey, boolean>;
  errors: Record<AiJobKey, string>;
  chatSending: boolean;
  chatError: string;
  runJob: (key: AiJobKey) => Promise<void>;
  sendChatMessage: (text: string) => Promise<void>;
  clearError: (key: AiJobKey) => void;
}

const AiJobsContext = createContext<AiJobsContextValue | null>(null);

export const AiJobsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const qc = useQueryClient();
  const [running, setRunning] = useState<Record<AiJobKey, boolean>>({
    diagnostic: false,
    schedule: false,
    algorithm: false,
    ideas: false,
  });
  const [errors, setErrors] = useState<Record<AiJobKey, string>>({
    diagnostic: '',
    schedule: '',
    algorithm: '',
    ideas: '',
  });
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const clearError = useCallback((key: AiJobKey) => {
    setErrors((prev) => ({ ...prev, [key]: '' }));
  }, []);

  const sendChatMessage = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      let busy = false;
      setChatSending((prev) => {
        if (prev) {
          busy = true;
          return prev;
        }
        return true;
      });
      if (busy) return;

      setChatError('');
      try {
        await api.chat.sendMessage(clean);
        await qc.invalidateQueries({ queryKey: ['chat-messages'] });
        await qc.invalidateQueries({ queryKey: ['neural-memory'] });
      } catch (err) {
        setChatError(err instanceof Error ? err.message : String(err));
      } finally {
        setChatSending(false);
      }
    },
    [qc]
  );

  const runJob = useCallback(
    async (key: AiJobKey) => {
      // Prevent duplicate triggers if already running
      let alreadyRunning = false;
      setRunning((prev) => {
        if (prev[key]) {
          alreadyRunning = true;
          return prev;
        }
        return { ...prev, [key]: true };
      });
      if (alreadyRunning) return;

      setErrors((prev) => ({ ...prev, [key]: '' }));

      try {
        if (key === 'diagnostic') {
          await api.ai.runDiagnostic();
          await qc.invalidateQueries({ queryKey: ['ai-reports'] });
          await qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
        } else if (key === 'schedule') {
          await api.ai.runScheduleAudit();
          await qc.invalidateQueries({ queryKey: ['schedule-audits'] });
          await qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
        } else if (key === 'algorithm') {
          await api.ai.runAlgorithmBriefing();
          await qc.invalidateQueries({ queryKey: ['algorithm-briefings'] });
        } else if (key === 'ideas') {
          await api.ai.generateIdeas();
          await qc.invalidateQueries({ queryKey: ['growth-ideas'] });
          await qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrors((prev) => ({ ...prev, [key]: msg }));
      } finally {
        setRunning((prev) => ({ ...prev, [key]: false }));
      }
    },
    [qc]
  );

  return (
    <AiJobsContext.Provider
      value={{ running, errors, chatSending, chatError, runJob, sendChatMessage, clearError }}
    >
      {children}
    </AiJobsContext.Provider>
  );
};

export function useAiJobs(): AiJobsContextValue {
  const ctx = useContext(AiJobsContext);
  if (!ctx) throw new Error('useAiJobs must be used inside AiJobsProvider');
  return ctx;
}
