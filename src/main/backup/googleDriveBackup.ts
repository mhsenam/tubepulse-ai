import { BrowserWindow, dialog, shell } from 'electron';
import { desc } from 'drizzle-orm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getDb } from '../db/index';
import { cloudBackups } from '../db/schema';
import { dbRepo } from '../db/repository';
import { secureStore } from '../security/secureStore';
import { neuralMemory } from '../memory/neuralMemory';
import type { CloudBackupRecord, GoogleDriveStatus } from '@shared/types';

function detectGoogleDriveDesktopFolder(): string | null {
  const custom = dbRepo.getSetting('gdriveCustomFolder', '').trim();
  if (custom && fs.existsSync(custom)) return custom;

  const candidates: string[] = [];
  if (process.platform === 'win32') {
    for (const letter of ['G', 'H', 'I', 'D', 'E', 'F']) {
      candidates.push(`${letter}:\\My Drive`);
      candidates.push(`${letter}:\\Google Drive`);
    }
    candidates.push(path.join(os.homedir(), 'Google Drive'));
    candidates.push(path.join(os.homedir(), 'My Drive'));
  } else if (process.platform === 'darwin') {
    const cloudRoot = path.join(os.homedir(), 'Library', 'CloudStorage');
    if (fs.existsSync(cloudRoot)) {
      for (const entry of fs.readdirSync(cloudRoot)) {
        if (entry.startsWith('GoogleDrive-')) {
          candidates.push(path.join(cloudRoot, entry, 'My Drive'));
        }
      }
    }
    candidates.push(path.join(os.homedir(), 'Google Drive'));
  } else {
    candidates.push(path.join(os.homedir(), 'GoogleDrive'));
    candidates.push(path.join(os.homedir(), 'Google Drive'));
  }

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function getDriveApiToken(): string | null {
  const stored = secureStore.getSecret('gdrive_oauth_token');
  if (stored && stored.trim()) return stored.trim();
  return null;
}

function buildBackupPayloadJson(): string {
  const channel = dbRepo.getPrimaryChannel();
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'TubePulse AI',
      channel,
      captureRuns: dbRepo.getCaptureRuns(20),
      videos: dbRepo.getVideos(channel?.id),
      aiReports: dbRepo.getAiReports(),
      scheduleAudits: dbRepo.getScheduleAudits(),
      algorithmBriefings: dbRepo.getAlgorithmBriefings(),
      growthIdeas: dbRepo.getGrowthIdeas(),
      neuralMemory: neuralMemory.getStats(),
      chatHistory: neuralMemory.getChatMessages(100),
    },
    null,
    2
  );
}

async function ensureDriveFolder(token: string, folderName: string): Promise<string> {
  const q = encodeURIComponent(
    `name='${folderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchResp = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!searchResp.ok) {
    const errText = await searchResp.text();
    throw new Error(`Google Drive API auth/search failed (${searchResp.status}): ${errText.slice(0, 220)}`);
  }
  const searchJson = (await searchResp.json()) as { files?: Array<{ id: string }> };
  if (searchJson.files?.[0]?.id) return searchJson.files[0].id;

  const createResp = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createResp.ok) {
    throw new Error(`Failed to create Google Drive folder (${createResp.status})`);
  }
  const created = (await createResp.json()) as { id: string };
  return created.id;
}

async function uploadMultipartToDrive(
  token: string,
  folderId: string,
  fileName: string,
  mimeType: string,
  content: string
): Promise<{ id: string; webViewLink?: string }> {
  const boundary = `tubepulse_boundary_${Date.now()}`;
  const metadata = JSON.stringify({
    name: fileName,
    parents: [folderId],
    mimeType,
  });

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const resp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google Drive upload failed (${resp.status}): ${errText.slice(0, 220)}`);
  }
  return (await resp.json()) as { id: string; webViewLink?: string };
}

export const googleDriveBackup = {
  getStatus(): GoogleDriveStatus {
    const db = getDb();
    const rows = db.select().from(cloudBackups).orderBy(desc(cloudBackups.id)).limit(15).all();
    const backups: CloudBackupRecord[] = rows.map((r) => ({
      id: r.id,
      provider: r.provider as CloudBackupRecord['provider'],
      destination: r.destination,
      fileName: r.fileName,
      remoteUrl: r.remoteUrl,
      status: r.status as 'completed' | 'failed',
      createdAt: r.createdAt,
    }));

    return {
      desktopDrivePath: detectGoogleDriveDesktopFolder(),
      hasApiToken: Boolean(getDriveApiToken()),
      autoBackupEnabled: dbRepo.getSetting('gdriveAutoBackup', 'false') === 'true',
      lastBackupAt: backups[0]?.createdAt ?? null,
      backups,
    };
  },

  setApiToken(token: string): boolean {
    secureStore.setSecret('gdrive_oauth_token', token.trim());
    return Boolean(getDriveApiToken());
  },

  async pickSyncFolder(mainWindow: BrowserWindow): Promise<string | null> {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Google Drive Sync Folder (e.g. G:\\My Drive)',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    dbRepo.setSetting('gdriveCustomFolder', res.filePaths[0]);
    return res.filePaths[0];
  },

  openOAuthHelper(): void {
    shell.openExternal(
      'https://developers.google.com/oauthplayground/#step1&scopes=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file'
    );
  },

  async backupNow(mode: 'auto' | 'api' | 'desktop' = 'auto'): Promise<CloudBackupRecord> {
    const db = getDb();
    const channel = dbRepo.getPrimaryChannel();
    const slug = (channel?.title || 'tubepulse')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const jsonFileName = `${slug}-backup-${stamp}.json`;
    const payloadJson = buildBackupPayloadJson();

    const token = getDriveApiToken();
    const desktopDir = detectGoogleDriveDesktopFolder();

    // Option 1: Direct Google Drive Cloud REST API v3
    if ((mode === 'api' || (mode === 'auto' && token)) && token) {
      const folderId = await ensureDriveFolder(token, 'TubePulse AI Backups');
      const uploaded = await uploadMultipartToDrive(
        token,
        folderId,
        jsonFileName,
        'application/json',
        payloadJson
      );
      const row = db
        .insert(cloudBackups)
        .values({
          provider: 'google_drive_api',
          destination: 'Google Drive / TubePulse AI Backups',
          fileName: jsonFileName,
          remoteUrl: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
          status: 'completed',
          createdAt: new Date().toISOString(),
        })
        .returning()
        .get();

      return {
        ...row,
        provider: 'google_drive_api',
        status: 'completed',
      };
    }

    // Option 2: Google Drive for Desktop synced folder
    if ((mode === 'desktop' || mode === 'auto') && desktopDir) {
      const targetFolder = path.join(desktopDir, 'TubePulse AI Backups');
      fs.mkdirSync(targetFolder, { recursive: true });
      const fullPath = path.join(targetFolder, jsonFileName);
      fs.writeFileSync(fullPath, payloadJson, 'utf-8');

      const row = db
        .insert(cloudBackups)
        .values({
          provider: 'google_drive_desktop',
          destination: targetFolder,
          fileName: jsonFileName,
          remoteUrl: null,
          status: 'completed',
          createdAt: new Date().toISOString(),
        })
        .returning()
        .get();

      return {
        ...row,
        provider: 'google_drive_desktop',
        status: 'completed',
      };
    }

    throw new Error(
      'Google Drive is not connected yet. Either install/select your Google Drive Desktop folder (e.g. G:\\My Drive) or paste a Google Drive OAuth Access Token in Diagnostics → Google Drive Cloud Backup.'
    );
  },
};
