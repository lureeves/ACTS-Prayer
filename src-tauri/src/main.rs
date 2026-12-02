// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::path::{PathBuf};

fn get_home_dir() -> Option<PathBuf> {
  #[cfg(target_os = "windows")]
  {
    std::env::var_os("USERPROFILE").map(PathBuf::from)
  }
  #[cfg(not(target_os = "windows"))]
  {
    std::env::var_os("HOME").map(PathBuf::from)
  }
}

/// Expands leading `~` or `~/` to user's home directory.
fn expand_tilde(raw_path: &str) -> PathBuf {
  if let Some(home) = get_home_dir() {
    if raw_path == "~" {
      return home;
    }
    if let Some(stripped) = raw_path.strip_prefix("~/") {
      return home.join(stripped);
    }
    if let Some(stripped) = raw_path.strip_prefix("~\\") {
      return home.join(stripped);
    }
  }
  PathBuf::from(raw_path)
}

/// Discovers OneDrive directory on the system if it exists.
fn find_onedrive_dir() -> Option<PathBuf> {
  if let Some(home) = get_home_dir() {
    // 1. Direct ~/OneDrive
    let direct = home.join("OneDrive");
    if direct.exists() && direct.is_dir() {
      return Some(direct);
    }

    // 2. macOS CloudStorage (~/Library/CloudStorage/OneDrive*)
    #[cfg(target_os = "macos")]
    {
      let cloud_storage = home.join("Library").join("CloudStorage");
      if cloud_storage.exists() {
        if let Ok(entries) = fs::read_dir(&cloud_storage) {
          for entry in entries.flatten() {
            let file_name = entry.file_name().to_string_lossy().to_string();
            if file_name.starts_with("OneDrive") && entry.path().is_dir() {
              return Some(entry.path());
            }
          }
        }
      }
    }

    // 3. Windows environment variable
    #[cfg(target_os = "windows")]
    {
      if let Ok(val) = std::env::var("OneDrive") {
        let p = PathBuf::from(val);
        if p.exists() {
          return Some(p);
        }
      }
      if let Ok(val) = std::env::var("OneDriveCommercial") {
        let p = PathBuf::from(val);
        if p.exists() {
          return Some(p);
        }
      }
      if let Ok(val) = std::env::var("OneDriveConsumer") {
        let p = PathBuf::from(val);
        if p.exists() {
          return Some(p);
        }
      }
    }
  }
  None
}

/// Discovers iCloud Drive on macOS (`~/Library/Mobile Documents/com~apple~CloudDocs`)
fn find_icloud_dir() -> Option<PathBuf> {
  if let Some(home) = get_home_dir() {
    #[cfg(target_os = "macos")]
    {
      let icloud = home.join("Library").join("Mobile Documents").join("com~apple~CloudDocs");
      if icloud.exists() {
        return Some(icloud);
      }
    }
    #[cfg(target_os = "windows")]
    {
      if let Ok(val) = std::env::var("USERPROFILE") {
        let p = PathBuf::from(val).join("iCloudDrive");
        if p.exists() {
          return Some(p);
        }
      }
    }
  }
  None
}

/// Resolves a file path: handles `~`, relative paths, and searches iCloud / OneDrive / Documents.
fn resolve_path(raw_path: &str) -> PathBuf {
  let expanded = expand_tilde(raw_path);
  if expanded.is_absolute() {
    return expanded;
  }

  // If path is relative (e.g. "Backup_03-11-26_18-56.json" or "OneDrive/Backup.json")
  if let Some(home) = get_home_dir() {
    let raw_str = raw_path.replace('\\', "/");

    // Check if user specified "iCloud/..." relative path
    if raw_str.to_lowercase().starts_with("icloud/") {
      let sub = &raw_str[7..];
      if let Some(icloud) = find_icloud_dir() {
        return icloud.join(sub);
      }
    }

    // Check if user specified "OneDrive/..." relative path
    if raw_str.to_lowercase().starts_with("onedrive/") {
      let sub = &raw_str[9..];
      if let Some(onedrive) = find_onedrive_dir() {
        return onedrive.join(sub);
      }
    }

    // Check if file exists in iCloud already
    if let Some(icloud) = find_icloud_dir() {
      let candidate = icloud.join(raw_path);
      if candidate.exists() {
        return candidate;
      }
    }

    // Check if file exists in OneDrive already
    if let Some(onedrive) = find_onedrive_dir() {
      let candidate = onedrive.join(raw_path);
      if candidate.exists() {
        return candidate;
      }
    }

    // Check if file exists in Documents/Prayer App
    let docs = home.join("Documents");
    let candidate_app = docs.join("Prayer App").join(raw_path);
    if candidate_app.exists() {
      return candidate_app;
    }

    // Check Documents root
    let candidate_docs = docs.join(raw_path);
    if candidate_docs.exists() {
      return candidate_docs;
    }

    // Default to Documents/Prayer App/<raw_path>
    return candidate_app;
  }

  expanded
}

#[tauri::command]
fn save_prayer_file(path: String, content: String) -> Result<String, String> {
  let resolved = resolve_path(&path);

  if let Some(parent) = resolved.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent).map_err(|e| format!("Failed to create directory {}: {}", parent.display(), e))?;
    }
  }

  fs::write(&resolved, content.as_bytes())
    .map_err(|e| format!("Failed to write to {}: {}", resolved.display(), e))?;

  Ok(resolved.to_string_lossy().to_string())
}

#[tauri::command]
fn read_prayer_file(path: String) -> Result<String, String> {
  let resolved = resolve_path(&path);
  if !resolved.exists() {
    return Err(format!("File does not exist: {}", resolved.display()));
  }

  fs::read_to_string(&resolved)
    .map_err(|e| format!("Failed to read {}: {}", resolved.display(), e))
}

#[tauri::command]
fn get_detected_onedrive_path() -> Option<String> {
  find_onedrive_dir().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn get_detected_icloud_path() -> Option<String> {
  find_icloud_dir().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn resolve_prayer_file_path(path: Option<String>) -> String {
  let target = path.unwrap_or_else(|| "Backup_03-11-26_18-56.json".to_string());
  resolve_path(&target).to_string_lossy().to_string()
}

fn main() {
  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_global_shortcut::Builder::new().build())
    .invoke_handler(tauri::generate_handler![
      save_prayer_file,
      read_prayer_file,
      get_detected_onedrive_path,
      get_detected_icloud_path,
      resolve_prayer_file_path
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
