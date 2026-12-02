import { PrayerData, AppSettings } from '../types/prayer';
import { DEFAULT_PRAYER_DATA } from '../data/defaultData';

const SETTINGS_STORAGE_KEY = 'acts_prayer_settings_v1';
const WEB_DATA_STORAGE_KEY = 'acts_prayer_data_v1';
export const DEFAULT_FILE_NAME = 'Backup_03-11-26_18-56.json';

export const DEFAULT_SETTINGS: AppSettings = {
  sessionDurationMinutes: 15,
  autoStartTimer: true,
  filePath: DEFAULT_FILE_NAME,
  soundEnabled: true,
  supplicationTopicsLimit: 3,
  theme: 'dark'
};

// Global cache for web File System Access API handle
let activeWebFileHandle: any = null;

export function setActiveWebFileHandle(handle: any) {
  activeWebFileHandle = handle;
}

export function getActiveWebFileHandle() {
  return activeWebFileHandle;
}

export const isTauriEnvironment = (): boolean => {
  return typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);
};

export const loadSettings = (): AppSettings => {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn('Failed to load settings from localStorage:', err);
  }
  return DEFAULT_SETTINGS;
};

export const saveSettings = (settings: AppSettings): void => {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
};

/**
 * Returns detected OneDrive folder on macOS / Windows if available.
 */
export async function getDetectedOneDrivePath(): Promise<string | null> {
  if (isTauriEnvironment()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const detected = await invoke<string | null>('get_detected_onedrive_path');
      return detected || null;
    } catch (e) {
      console.warn('Could not detect OneDrive path via Rust:', e);
    }
  }
  return null;
}

/**
 * Returns detected iCloud Drive folder on macOS / Windows if available.
 */
export async function getDetectedICloudPath(): Promise<string | null> {
  if (isTauriEnvironment()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const detected = await invoke<string | null>('get_detected_icloud_path');
      return detected || null;
    } catch (e) {
      console.warn('Could not detect iCloud path via Rust:', e);
    }
  }
  return null;
}

/**
 * Resolves a storage path. If relative, resolves to user's iCloud, OneDrive, Documents or workspace folder.
 */
export async function resolveStoragePath(filePath?: string): Promise<string> {
  const currentSettings = loadSettings();
  const target = filePath || currentSettings.filePath || DEFAULT_FILE_NAME;

  if (isTauriEnvironment()) {
    // 1. Try native Rust path resolution (handles tilde ~, iCloud, OneDrive detection, and Documents)
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const resolved = await invoke<string>('resolve_prayer_file_path', { path: target });
      if (resolved) {
        return resolved;
      }
    } catch {
      // Continue to fallback
    }

    // 2. Fallback client-side path resolution
    if (target.startsWith('/') || target.includes(':\\')) {
      return target;
    }

    try {
      const { homeDir, documentDir } = await import('@tauri-apps/api/path');
      const home = (await homeDir()).replace(/\/$/, '');

      if (target === '~' || target.startsWith('~/') || target.startsWith('~\\')) {
        return `${home}/${target.replace(/^~[/\\]?/, '')}`;
      }

      const docDir = (await documentDir()).replace(/\/$/, '');
      const { exists } = await import('@tauri-apps/plugin-fs');

      // Check iCloud Drive subfolder if exists
      const candidateICloud = `${home}/Library/Mobile Documents/com~apple~CloudDocs/${target}`;
      if (await exists(candidateICloud).catch(() => false)) {
        return candidateICloud;
      }

      // Check OneDrive subfolder if exists
      const candidateOneDrive = `${home}/OneDrive/${target}`;
      if (await exists(candidateOneDrive).catch(() => false)) {
        return candidateOneDrive;
      }

      const candidateWorkspace = `${docDir}/Prayer App/${target}`;
      const candidateDirect = `${docDir}/${target}`;

      if (await exists(candidateWorkspace).catch(() => false)) {
        return candidateWorkspace;
      }
      if (await exists(candidateDirect).catch(() => false)) {
        return candidateDirect;
      }
      return candidateWorkspace;
    } catch (e) {
      console.warn('Could not resolve documentDir:', e);
    }
  }

  return target;
}

/**
 * Loads prayer data from native Rust / Tauri local filesystem, or falls back to localStorage/bundled JSON in web mode.
 */
export async function loadPrayerData(filePathOverride?: string): Promise<{ data: PrayerData; filePath: string; isTauri: boolean }> {
  const targetPath = await resolveStoragePath(filePathOverride);

  if (isTauriEnvironment()) {
    // 1. Primary: Native Rust direct reader (unrestricted access to OneDrive, iCloud, Documents)
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const fileContent = await invoke<string>('read_prayer_file', { path: targetPath });
      const parsed = JSON.parse(fileContent) as PrayerData;
      if (parsed.Categories) {
        console.log(`[Storage] Loaded ${parsed.Metadata?.card_count || 0} cards natively from "${targetPath}"`);
        return { data: parsed, filePath: targetPath, isTauri: true };
      }
    } catch (err) {
      console.warn(`[Storage] Native read failed for "${targetPath}", trying plugin-fs fallback:`, err);
    }

    // 2. Secondary: Plugin-FS reader
    try {
      const { readTextFile, exists } = await import('@tauri-apps/plugin-fs');
      const pathExists = await exists(targetPath).catch(() => false);
      if (pathExists) {
        const fileContent = await readTextFile(targetPath);
        const parsed = JSON.parse(fileContent) as PrayerData;
        if (parsed.Categories) {
          console.log(`[Storage] Loaded ${parsed.Metadata?.card_count || 0} cards via plugin-fs from "${targetPath}"`);
          return { data: parsed, filePath: targetPath, isTauri: true };
        }
      }
    } catch (err) {
      console.warn(`[Storage] Tauri FS read failed for "${targetPath}", trying fallback:`, err);
    }
  }

  // Web / Fallback mode
  try {
    const webSaved = localStorage.getItem(WEB_DATA_STORAGE_KEY);
    if (webSaved) {
      const parsed = JSON.parse(webSaved) as PrayerData;
      if (parsed.Categories) {
        return { data: parsed, filePath: targetPath, isTauri: isTauriEnvironment() };
      }
    }
  } catch (err) {
    console.warn('Could not read from localStorage:', err);
  }

  // Fallback to bundled dataset
  return { data: DEFAULT_PRAYER_DATA, filePath: targetPath, isTauri: isTauriEnvironment() };
}

export interface SaveResult {
  success: boolean;
  filePath: string;
  error?: string;
}

/**
 * Saves prayer data directly to local JSON file (OneDrive, Documents, etc.) via Native Rust or Tauri FS.
 */
export async function savePrayerData(data: PrayerData, filePathOverride?: string): Promise<SaveResult> {
  const currentSettings = loadSettings();
  const targetPath = await resolveStoragePath(filePathOverride || currentSettings.filePath);

  // Always update card counts and metadata
  let cardCount = 0;
  let subjectCount = 0;
  data.Categories.forEach(cat => {
    cat.subjects.forEach(sub => {
      subjectCount++;
      cardCount += sub.cards.length;
    });
  });

  data.Metadata = {
    ...data.Metadata,
    card_count: cardCount,
    subject_count: subjectCount,
    list_count: data.Categories.length,
    settings: {
      ...currentSettings,
      filePath: targetPath
    },
  };

  const jsonString = JSON.stringify(data, null, 2);

  // Always mirror to localStorage as cache / fallback
  try {
    localStorage.setItem(WEB_DATA_STORAGE_KEY, jsonString);
  } catch (err) {
    console.warn('Failed to mirror to localStorage:', err);
  }

  // 1. Native Tauri environment
  if (isTauriEnvironment()) {
    // Primary: Native Rust command (full unrestricted permissions for OneDrive, iCloud, external drives)
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const writtenPath = await invoke<string>('save_prayer_file', { path: targetPath, content: jsonString });
      console.log(`[Storage] Saved ${cardCount} cards natively to "${writtenPath}"`);
      return { success: true, filePath: writtenPath };
    } catch (err: any) {
      console.warn(`[Storage] Native save_prayer_file failed for "${targetPath}", trying plugin-fs fallback:`, err);
    }

    // Secondary: Plugin-FS fallback
    try {
      const { writeTextFile, mkdir, exists } = await import('@tauri-apps/plugin-fs');

      const lastSlash = targetPath.lastIndexOf('/');
      if (lastSlash > 0) {
        const parentDir = targetPath.substring(0, lastSlash);
        const dirExists = await exists(parentDir).catch(() => false);
        if (!dirExists) {
          await mkdir(parentDir, { recursive: true }).catch(() => {});
        }
      }

      await writeTextFile(targetPath, jsonString);
      console.log(`[Storage] Saved ${cardCount} cards via plugin-fs to "${targetPath}"`);
      return { success: true, filePath: targetPath };
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      console.error(`[Storage] Failed to write file to "${targetPath}":`, err);
      return { success: false, filePath: targetPath, error: errMsg };
    }
  }

  // 2. Web mode with File System Access API
  if (activeWebFileHandle) {
    try {
      const writable = await activeWebFileHandle.createWritable();
      await writable.write(jsonString);
      await writable.close();
      console.log(`[Storage] Auto-saved to active web file handle "${activeWebFileHandle.name}"`);
      return { success: true, filePath: activeWebFileHandle.name };
    } catch (err: any) {
      console.warn('[Storage] Failed to write to activeWebFileHandle:', err);
      return { success: false, filePath: targetPath, error: err?.message || 'Web file handle write failed' };
    }
  }

  return { success: true, filePath: targetPath };
}

/**
 * Trigger download of JSON file in browser / static web mode
 */
export function exportPrayerDataAsJson(data: PrayerData, fileName = 'prayer_backup.json'): void {
  const jsonString = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
