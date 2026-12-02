import React, { useState, useRef, useEffect } from 'react';
import { 
  X, 
  Clock, 
  PlayCircle, 
  FolderOpen, 
  Volume2, 
  Save, 
  Laptop, 
  Globe, 
  ListFilter, 
  Cloud, 
  Smartphone, 
  CheckCircle2, 
  CloudUpload, 
  Loader2, 
  Check,
  FolderSync,
  Sun,
  Moon,
  Monitor,
  Palette
} from 'lucide-react';
import { AppSettings, PrayerData } from '../types/prayer';
import { applyTheme, ThemeMode } from '../services/theme';
import { 
  exportPrayerDataAsJson, 
  isTauriEnvironment, 
  savePrayerData, 
  loadPrayerData,
  getDetectedOneDrivePath,
  getDetectedICloudPath,
  setActiveWebFileHandle
} from '../services/storage';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (newSettings: AppSettings) => void;
  prayerData: PrayerData;
  onImportData: (data: PrayerData, newPath?: string) => void;
  currentFilePath: string;
  onSaveNow?: () => Promise<{ success: boolean; filePath: string; error?: string }>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  prayerData,
  onImportData,
  currentFilePath
}) => {
  const [duration, setDuration] = useState(settings.sessionDurationMinutes);
  const [autoStart, setAutoStart] = useState(settings.autoStartTimer);
  const [supplicationLimit, setSupplicationLimit] = useState(settings.supplicationTopicsLimit || 3);
  const [filePath, setFilePath] = useState(settings.filePath || currentFilePath);
  const [soundEnabled, setSoundEnabled] = useState(settings.soundEnabled);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme || 'dark');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [detectedOneDrive, setDetectedOneDrive] = useState<string | null>(null);
  const [detectedICloud, setDetectedICloud] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isTauri = isTauriEnvironment();

  useEffect(() => {
    if (isOpen) {
      setTheme(settings.theme || 'dark');
      setFilePath(settings.filePath || currentFilePath);
      getDetectedOneDrivePath().then(path => {
        if (path) setDetectedOneDrive(path);
      });
      getDetectedICloudPath().then(path => {
        if (path) setDetectedICloud(path);
      });
    }
  }, [isOpen, settings.filePath, settings.theme, currentFilePath]);

  const handleThemeChange = (newTheme: ThemeMode) => {
    setTheme(newTheme);
    applyTheme(newTheme);
  };

  const handleClose = () => {
    // Reset to saved theme if user cancelled without saving
    applyTheme(settings.theme || 'dark');
    onClose();
  };

  if (!isOpen) return null;

  const handleSave = async () => {
    setIsSaving(true);
    const updated: AppSettings = {
      ...settings,
      sessionDurationMinutes: Math.max(1, duration),
      autoStartTimer: autoStart,
      supplicationTopicsLimit: Math.max(1, supplicationLimit),
      filePath: filePath.trim(),
      soundEnabled,
      theme
    };
    applyTheme(theme);
    onSaveSettings(updated);
    if (filePath.trim()) {
      const result = await savePrayerData(prayerData, filePath.trim());
      if (!result.success) {
        alert(`Warning: Could not save to "${filePath}": ${result.error}`);
      }
    }
    setIsSaving(false);
    onClose();
  };

  const handleManualSaveNow = async () => {
    setIsSaving(true);
    try {
      const result = await savePrayerData(prayerData, filePath.trim());
      if (result.success) {
        setFilePath(result.filePath);
        setImportStatus(`Successfully saved ${prayerData.Metadata?.card_count || 0} prayers to: ${result.filePath}`);
        onSaveSettings({
          ...settings,
          filePath: result.filePath
        });
      } else {
        alert(`Save failed: ${result.error}`);
      }
    } catch (err: any) {
      alert(`Save error: ${err?.message || err}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLinkToOneDrive = async () => {
    if (!detectedOneDrive) return;
    const oneDriveFile = `${detectedOneDrive.replace(/\/$/, '')}/Backup_03-11-26_18-56.json`;
    setFilePath(oneDriveFile);
    setIsSaving(true);
    try {
      const result = await savePrayerData(prayerData, oneDriveFile);
      if (result.success) {
        setFilePath(result.filePath);
        onSaveSettings({
          ...settings,
          filePath: result.filePath
        });
        setImportStatus(`Successfully synced & linked to OneDrive: ${result.filePath}`);
      } else {
        alert(`Could not link to OneDrive: ${result.error}`);
      }
    } catch (err: any) {
      alert(`OneDrive sync error: ${err?.message || err}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLinkToICloud = async () => {
    if (!detectedICloud) return;
    const iCloudFile = `${detectedICloud.replace(/\/$/, '')}/Backup_03-11-26_18-56.json`;
    setFilePath(iCloudFile);
    setIsSaving(true);
    try {
      const result = await savePrayerData(prayerData, iCloudFile);
      if (result.success) {
        setFilePath(result.filePath);
        onSaveSettings({
          ...settings,
          filePath: result.filePath
        });
        setImportStatus(`Successfully synced & linked to iCloud Drive: ${result.filePath}`);
      } else {
        alert(`Could not link to iCloud Drive: ${result.error}`);
      }
    } catch (err: any) {
      alert(`iCloud sync error: ${err?.message || err}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAsClick = async () => {
    if (isTauri) {
      try {
        const { save } = await import('@tauri-apps/plugin-dialog');
        const selected = await save({
          defaultPath: filePath || 'Backup_03-11-26_18-56.json',
          filters: [{ name: 'JSON Backup', extensions: ['json'] }]
        });
        if (selected && typeof selected === 'string') {
          setFilePath(selected);
          setIsSaving(true);
          const result = await savePrayerData(prayerData, selected);
          setIsSaving(false);
          if (result.success) {
            setFilePath(result.filePath);
            onSaveSettings({
              ...settings,
              filePath: result.filePath
            });
            setImportStatus(`Created and set auto-save path: ${result.filePath}`);
          } else {
            alert(`Could not save file: ${result.error}`);
          }
        }
      } catch (err) {
        console.warn('Save dialog error:', err);
      }
    } else {
      handleWebSaveToFile();
    }
  };

  const handleBrowseClick = async () => {
    if (isTauri) {
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({
          multiple: false,
          filters: [{ name: 'JSON Backup', extensions: ['json'] }]
        });
        if (selected && typeof selected === 'string') {
          setFilePath(selected);
          try {
            const { data } = await loadPrayerData(selected);
            if (data.Categories) {
              onImportData(data, selected);
              onSaveSettings({
                ...settings,
                filePath: selected
              });
              setImportStatus(`Loaded ${selected} (${data.Metadata?.card_count || 0} cards) & linked to auto-save!`);
            } else {
              alert('The selected JSON file does not appear to be an ACTS Prayer file.');
            }
          } catch (e: any) {
            console.error('File read error:', e);
            alert(`Could not read file "${selected}": ${e?.message || e}`);
          }
        }
      } catch (err) {
        console.warn('File dialog error:', err);
      }
    } else {
      // In Web / PWA mode, open browser file picker
      fileInputRef.current?.click();
    }
  };

  const handleWebFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilePath(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.Categories) {
          onImportData(parsed, file.name);
          onSaveSettings({
            ...settings,
            filePath: file.name
          });
          setImportStatus(`Successfully loaded ${file.name} (${parsed.Metadata?.card_count || 0} cards)!`);
        } else {
          alert('Invalid prayer file format: missing Categories');
        }
      } catch (err) {
        alert('Failed to parse JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleWebSaveToFile = async () => {
    try {
      if ('showSaveFilePicker' in window) {
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: filePath?.split('/').pop() || 'Backup_03-11-26_18-56.json',
          types: [{
            description: 'JSON Backup',
            accept: { 'application/json': ['.json'] }
          }]
        });
        setActiveWebFileHandle(handle);
        const writable = await handle.createWritable();
        await writable.write(JSON.stringify(prayerData, null, 2));
        await writable.close();
        setFilePath(handle.name);
        onSaveSettings({
          ...settings,
          filePath: handle.name
        });
        setImportStatus(`Successfully saved to ${handle.name} & connected auto-save!`);
        return;
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return; // User cancelled
      console.warn('File picker error:', err);
    }

    // Fallback: standard browser download
    exportPrayerDataAsJson(prayerData, filePath || 'Backup_03-11-26_18-56.json');
    setImportStatus(`Downloaded ${filePath || 'Backup_03-11-26_18-56.json'} to Downloads`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center safe-modal-inset bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl p-5 sm:p-6 text-neutral-100 max-h-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-neutral-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight">Preferences & Storage</h2>
            <span className={`text-[10px] sm:text-xs px-2.5 py-0.5 rounded-full flex items-center gap-1 font-mono font-medium ${
              isTauri ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-sky-950 text-sky-400 border border-sky-800'
            }`}>
              {isTauri ? <Laptop className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
              {isTauri ? 'macOS Native App' : 'Web / PWA'}
            </span>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="py-4 space-y-5 overflow-y-auto flex-1 pr-1">
          {/* Appearance / Theme */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-800">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-neutral-800 rounded-lg text-neutral-300">
                <Palette className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <label className="text-sm font-medium text-neutral-200">Theme & Appearance</label>
                <p className="text-xs text-neutral-400">Choose light, dark, or follow system theme</p>
              </div>
            </div>

            <div className="inline-flex items-center p-1 bg-neutral-950/80 border border-neutral-800 rounded-xl gap-1 shrink-0 self-start sm:self-auto shadow-inner">
              <button
                type="button"
                onClick={() => handleThemeChange('light')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'bg-amber-500 text-neutral-950 font-semibold shadow-sm'
                    : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/60'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => handleThemeChange('dark')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-amber-500 text-neutral-950 font-semibold shadow-sm'
                    : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/60'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
              <button
                type="button"
                onClick={() => handleThemeChange('system')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'system'
                    ? 'bg-amber-500 text-neutral-950 font-semibold shadow-sm'
                    : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/60'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>System</span>
              </button>
            </div>
          </div>
          {/* Default duration */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-neutral-800 rounded-lg text-neutral-300">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <label className="text-sm font-medium text-neutral-200">Default Session Duration</label>
                <p className="text-xs text-neutral-400">Total duration for guided prayer timer</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="1"
                max="120"
                value={duration}
                onChange={e => setDuration(parseInt(e.target.value) || 1)}
                className="w-20 px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 text-center font-mono focus:outline-none focus:border-amber-500"
              />
              <span className="text-xs text-neutral-400">min</span>
            </div>
          </div>

          {/* Supplication Topics per Session */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-neutral-800 rounded-lg text-neutral-300">
                <ListFilter className="w-5 h-5" />
              </div>
              <div>
                <label className="text-sm font-medium text-neutral-200">Supplication Topics per Session</label>
                <p className="text-xs text-neutral-400">Number of topics prompted per session (rotates through remaining)</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="1"
                max="20"
                value={supplicationLimit}
                onChange={e => setSupplicationLimit(parseInt(e.target.value) || 1)}
                className="w-20 px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 text-center font-mono focus:outline-none focus:border-amber-500"
              />
              <span className="text-xs text-neutral-400">topics</span>
            </div>
          </div>

          {/* Auto-start timer toggle */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-neutral-800 rounded-lg text-neutral-300">
                <PlayCircle className="w-5 h-5" />
              </div>
              <div>
                <label className="text-sm font-medium text-neutral-200">Auto-start Timer</label>
                <p className="text-xs text-neutral-400">Automatically begin countdown when starting session</p>
              </div>
            </div>
            <button
              onClick={() => setAutoStart(!autoStart)}
              className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${
                autoStart ? 'bg-amber-500 justify-end' : 'bg-neutral-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 bg-white rounded-full shadow-md" />
            </button>
          </div>

          {/* Sound chime toggle */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-neutral-800 rounded-lg text-neutral-300">
                <Volume2 className="w-5 h-5" />
              </div>
              <div>
                <label className="text-sm font-medium text-neutral-200">Completion Chime</label>
                <p className="text-xs text-neutral-400">Play soft harmonic chime when session reaches 00:00</p>
              </div>
            </div>
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${
                soundEnabled ? 'bg-amber-500 justify-end' : 'bg-neutral-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 bg-white rounded-full shadow-md" />
            </button>
          </div>

          {/* Cloud & File Storage Sync */}
          <div className="space-y-3 pt-3 border-t border-neutral-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-sky-400" />
                <label className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                  Cloud & File Storage Sync
                </label>
              </div>
              <span className="text-[10px] text-neutral-400 font-mono flex items-center gap-1">
                <Smartphone className="w-3 h-3 text-amber-400" /> OneDrive, iCloud & Local
              </span>
            </div>

            <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3 text-xs text-neutral-300 space-y-2">
              <p className="leading-relaxed font-medium text-neutral-200">
                Automatic Auto-Save:
              </p>
              <ul className="list-disc list-inside space-y-1 text-neutral-400 text-[11px]">
                <li><strong className="text-neutral-200">Auto-save on every change:</strong> Every prayer you edit, add, archive, or pray instantly writes directly to your active file path.</li>
                <li><strong className="text-neutral-200">Cloud Folders:</strong> Store your JSON file in OneDrive, iCloud Drive, or Documents to seamlessly keep backups across all your devices.</li>
              </ul>
            </div>

            {/* Quick iCloud Link Banner (if detected) */}
            {detectedICloud && (
              <div className="p-3 bg-blue-950/50 border border-blue-500/40 rounded-xl space-y-2 animate-fadeIn">
                <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cloud className="w-4 h-4 text-blue-400 shrink-0" />
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-blue-300">iCloud Drive Folder Detected</h4>
                      <p className="text-[11px] text-neutral-400 font-mono truncate max-w-[260px] sm:max-w-xs">
                        {detectedICloud}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLinkToICloud}
                    disabled={isSaving}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold shadow-sm transition-all shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <FolderSync className="w-3.5 h-3.5" />
                    <span>Sync with iCloud</span>
                  </button>
                </div>
              </div>
            )}

            {/* Quick OneDrive Link Banner (if detected) */}
            {detectedOneDrive && (
              <div className="p-3 bg-sky-950/50 border border-sky-500/40 rounded-xl space-y-2 animate-fadeIn">
                <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cloud className="w-4 h-4 text-sky-400 shrink-0" />
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-sky-300">OneDrive Folder Detected</h4>
                      <p className="text-[11px] text-neutral-400 font-mono truncate max-w-[260px] sm:max-w-xs">
                        {detectedOneDrive}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLinkToOneDrive}
                    disabled={isSaving}
                    className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-sm transition-all shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <FolderSync className="w-3.5 h-3.5" />
                    <span>Sync with OneDrive</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleManualSaveNow}
                disabled={isSaving}
                className="px-3 py-2.5 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700/80 text-neutral-200 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5 text-sky-400" />}
                <span>{isSaving ? 'Saving to File...' : 'Save to File Now'}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAsClick}
                disabled={isSaving}
                className="px-3 py-2.5 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700/80 text-neutral-200 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-amber-400" />
                <span>Save As / Pick Folder...</span>
              </button>
            </div>

            {importStatus && (
              <div className="p-2.5 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-xs text-emerald-300 flex items-center gap-2 animate-fadeIn">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">{importStatus}</span>
              </div>
            )}
          </div>

          {/* File Storage Path */}
          <div className="space-y-2 pt-2 border-t border-neutral-800">
            <label className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Active Storage Path
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={filePath}
                onChange={e => setFilePath(e.target.value)}
                placeholder="e.g. /path/to/OneDrive/Backup.json"
                className="flex-1 px-3 py-2 text-xs font-mono bg-neutral-800/80 border border-neutral-700 rounded-lg text-neutral-200 focus:outline-none focus:border-amber-500"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleBrowseClick}
                  className="flex-1 sm:flex-none px-3 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700/80 text-neutral-200 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
                  title="Browse local, OneDrive, or iCloud Drive file"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                  <span>Browse</span>
                </button>

                {!isTauri && (
                  <button
                    type="button"
                    onClick={handleWebSaveToFile}
                    className="flex-1 sm:flex-none px-3 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700/80 text-neutral-200 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
                    title="Save JSON file to your device or iCloud Drive"
                  >
                    <Save className="w-3.5 h-3.5 text-sky-400" />
                    <span>Save As</span>
                  </button>
                )}
              </div>

              {/* Hidden file input for web file browsing */}
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json,text/plain,*"
                onChange={handleWebFileSelected}
                className="hidden"
              />
            </div>
            <p className="text-xs text-neutral-400">
              {isTauri 
                ? 'All updates, prayed status, and additions instantly overwrite this file directly (supports OneDrive, iCloud, Documents).'
                : 'In Web mode, use "Save As" to connect a file directly via your browser file picker.'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-800 shrink-0">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-neutral-950 font-medium text-sm rounded-xl flex items-center gap-2 transition-all shadow-lg active:scale-95 cursor-pointer"
          >
            <Save className="w-4 h-4" /> Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
};
