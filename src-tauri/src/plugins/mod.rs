pub mod ai;
pub mod insights;

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::{AppError, AppResult};
use crate::storage;

const MAX_MANIFEST_BYTES: u64 = 256 * 1024;
const MAX_PLUGIN_FILES: usize = 64;
const MAX_HOOK_BYTES: usize = 256 * 1024;

pub const ALLOWED_GIT_HOOKS: &[&str] = &[
    "pre-commit",
    "prepare-commit-msg",
    "commit-msg",
    "post-commit",
    "pre-push",
    "pre-rebase",
    "post-checkout",
    "post-merge",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub min_app_version: Option<String>,
    #[serde(default)]
    pub permissions: Vec<String>,
    #[serde(default)]
    pub contributes: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginStateRecord {
    pub plugin_id: String,
    pub enabled: bool,
    pub config_json: String,
    pub granted_permissions_json: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledPluginInfo {
    pub manifest: PluginManifest,
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitHookEntry {
    pub name: String,
    pub exists: bool,
    pub enabled: bool,
    pub content: String,
}

pub fn plugins_dir() -> AppResult<PathBuf> {
    let dir = storage::app_data_dir()?.join("plugins");
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

pub fn validate_plugin_id(id: &str) -> AppResult<()> {
    let trimmed = id.trim();
    if trimmed.len() < 2 || trimmed.len() > 64 {
        return Err(AppError::Message(
            "ID do plugin deve ter entre 2 e 64 caracteres.".into(),
        ));
    }
    let valid = trimmed
        .bytes()
        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_');
    if !valid || !trimmed.as_bytes()[0].is_ascii_alphanumeric() {
        return Err(AppError::Message(
            "ID do plugin inválido: use apenas letras minúsculas, números, '-' ou '_'.".into(),
        ));
    }
    Ok(())
}

pub fn read_manifest_file(path: &Path) -> AppResult<PluginManifest> {
    let meta = fs::metadata(path)
        .map_err(|_| AppError::Message("Arquivo plugin.json não encontrado.".into()))?;
    if meta.len() > MAX_MANIFEST_BYTES {
        return Err(AppError::Message(
            "Arquivo plugin.json excede o tamanho máximo permitido (256 KB).".into(),
        ));
    }
    let raw = fs::read_to_string(path)?;
    let manifest: PluginManifest = serde_json::from_str(&raw)
        .map_err(|err| AppError::Message(format!("plugin.json inválido: {err}")))?;
    validate_plugin_id(&manifest.id)?;
    if manifest.name.trim().is_empty() || manifest.version.trim().is_empty() {
        return Err(AppError::Message(
            "plugin.json precisa definir 'name' e 'version'.".into(),
        ));
    }
    Ok(manifest)
}

pub fn discover_installed_plugins() -> AppResult<Vec<InstalledPluginInfo>> {
    let root = plugins_dir()?;
    let mut found = Vec::new();
    let entries = match fs::read_dir(&root) {
        Ok(e) => e,
        Err(_) => return Ok(found),
    };

    for entry in entries.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let manifest_path = dir.join("plugin.json");
        if !manifest_path.is_file() {
            continue;
        }
        if let Ok(manifest) = read_manifest_file(&manifest_path) {
            found.push(InstalledPluginInfo {
                manifest,
                path: dir.to_string_lossy().to_string(),
            });
        }
    }

    found.sort_by(|a, b| a.manifest.name.to_lowercase().cmp(&b.manifest.name.to_lowercase()));
    Ok(found)
}

pub fn install_plugin_from_folder(source_folder: &str) -> AppResult<InstalledPluginInfo> {
    let src = PathBuf::from(source_folder.trim());
    if !src.is_dir() {
        return Err(AppError::Message(
            "Selecione uma pasta válida contendo plugin.json.".into(),
        ));
    }
    let manifest_path = src.join("plugin.json");
    let manifest = read_manifest_file(&manifest_path)?;
    let dest = plugins_dir()?.join(&manifest.id);

    if dest.exists() {
        fs::remove_dir_all(&dest)?;
    }
    fs::create_dir_all(&dest)?;

    let mut copied = 0usize;
    copy_dir_safe(&src, &dest, &mut copied)?;

    Ok(InstalledPluginInfo {
        manifest,
        path: dest.to_string_lossy().to_string(),
    })
}

fn copy_dir_safe(src: &Path, dest: &Path, copied: &mut usize) -> AppResult<()> {
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let file_type = entry.file_type()?;
        if file_type.is_symlink() {
            continue;
        }
        let name = entry.file_name();
        let target = dest.join(&name);
        if file_type.is_dir() {
            let name_str = name.to_string_lossy();
            if name_str == ".git" || name_str == "node_modules" {
                continue;
            }
            fs::create_dir_all(&target)?;
            copy_dir_safe(&entry.path(), &target, copied)?;
        } else if file_type.is_file() {
            *copied += 1;
            if *copied > MAX_PLUGIN_FILES {
                return Err(AppError::Message(
                    "O plugin excede o limite máximo de arquivos permitidos (64).".into(),
                ));
            }
            let meta = entry.metadata()?;
            if meta.len() > 2 * 1024 * 1024 {
                return Err(AppError::Message(
                    "Arquivo do plugin excede o tamanho máximo de 2 MB.".into(),
                ));
            }
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

pub fn uninstall_plugin(plugin_id: &str) -> AppResult<()> {
    validate_plugin_id(plugin_id)?;
    let dest = plugins_dir()?.join(plugin_id);
    if dest.exists() {
        fs::remove_dir_all(&dest)?;
    }
    Ok(())
}

// ---------- Safe Git Hooks management (used by official Git Hooks Manager plugin) ----------

fn validate_hook_name(name: &str) -> AppResult<&'static str> {
    ALLOWED_GIT_HOOKS
        .iter()
        .copied()
        .find(|allowed| *allowed == name)
        .ok_or_else(|| AppError::Message(format!("Hook Git não suportado: {name}")))
}

fn resolve_hooks_dir(repo_path: &Path) -> AppResult<PathBuf> {
    let git_dir = repo_path.join(".git");
    if git_dir.is_dir() {
        let hooks = git_dir.join("hooks");
        fs::create_dir_all(&hooks)?;
        return Ok(hooks);
    }
    Err(AppError::Message(
        "Diretório .git/hooks não encontrado neste repositório.".into(),
    ))
}

pub fn list_git_hooks(repo_path: &Path) -> AppResult<Vec<GitHookEntry>> {
    let hooks_dir = resolve_hooks_dir(repo_path)?;
    let mut result = Vec::with_capacity(ALLOWED_GIT_HOOKS.len());

    for &name in ALLOWED_GIT_HOOKS {
        let active_path = hooks_dir.join(name);
        let disabled_path = hooks_dir.join(format!("{name}.disabled"));

        if active_path.is_file() {
            let content = fs::read_to_string(&active_path).unwrap_or_default();
            result.push(GitHookEntry {
                name: name.to_string(),
                exists: true,
                enabled: true,
                content,
            });
        } else if disabled_path.is_file() {
            let content = fs::read_to_string(&disabled_path).unwrap_or_default();
            result.push(GitHookEntry {
                name: name.to_string(),
                exists: true,
                enabled: false,
                content,
            });
        } else {
            result.push(GitHookEntry {
                name: name.to_string(),
                exists: false,
                enabled: false,
                content: String::new(),
            });
        }
    }
    Ok(result)
}

pub fn save_git_hook(
    repo_path: &Path,
    hook_name: &str,
    content: &str,
    enabled: bool,
) -> AppResult<GitHookEntry> {
    let name = validate_hook_name(hook_name)?;
    if content.len() > MAX_HOOK_BYTES {
        return Err(AppError::Message(
            "Conteúdo do hook excede o tamanho máximo (256 KB).".into(),
        ));
    }

    let hooks_dir = resolve_hooks_dir(repo_path)?;
    let active_path = hooks_dir.join(name);
    let disabled_path = hooks_dir.join(format!("{name}.disabled"));

    let normalized = content.replace("\r\n", "\n");
    if enabled {
        if disabled_path.exists() {
            let _ = fs::remove_file(&disabled_path);
        }
        fs::write(&active_path, &normalized)?;
        set_executable_if_unix(&active_path);
    } else {
        if active_path.exists() {
            let _ = fs::remove_file(&active_path);
        }
        fs::write(&disabled_path, &normalized)?;
    }

    Ok(GitHookEntry {
        name: name.to_string(),
        exists: true,
        enabled,
        content: normalized,
    })
}

pub fn delete_git_hook(repo_path: &Path, hook_name: &str) -> AppResult<()> {
    let name = validate_hook_name(hook_name)?;
    let hooks_dir = resolve_hooks_dir(repo_path)?;
    let active_path = hooks_dir.join(name);
    let disabled_path = hooks_dir.join(format!("{name}.disabled"));
    if active_path.exists() {
        fs::remove_file(active_path)?;
    }
    if disabled_path.exists() {
        fs::remove_file(disabled_path)?;
    }
    Ok(())
}

#[cfg(unix)]
fn set_executable_if_unix(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    if let Ok(meta) = fs::metadata(path) {
        let mut perms = meta.permissions();
        perms.set_mode(0o755);
        let _ = fs::set_permissions(path, perms);
    }
}

#[cfg(not(unix))]
fn set_executable_if_unix(_path: &Path) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_plugin_ids() {
        assert!(validate_plugin_id("conventional-commits").is_ok());
        assert!(validate_plugin_id("my_plugin_2").is_ok());
        assert!(validate_plugin_id("../escape").is_err());
        assert!(validate_plugin_id("UpperCase").is_err());
        assert!(validate_plugin_id("a").is_err());
    }

    #[test]
    fn manages_git_hooks_safely() {
        let tmp = tempfile::tempdir().unwrap();
        fs::create_dir_all(tmp.path().join(".git/hooks")).unwrap();

        let saved = save_git_hook(tmp.path(), "pre-commit", "#!/bin/sh\necho hi\n", true).unwrap();
        assert!(saved.exists && saved.enabled);

        let list = list_git_hooks(tmp.path()).unwrap();
        let pre = list.iter().find(|h| h.name == "pre-commit").unwrap();
        assert!(pre.exists && pre.enabled);

        let disabled =
            save_git_hook(tmp.path(), "pre-commit", "#!/bin/sh\necho hi\n", false).unwrap();
        assert!(disabled.exists && !disabled.enabled);

        delete_git_hook(tmp.path(), "pre-commit").unwrap();
        let list2 = list_git_hooks(tmp.path()).unwrap();
        let pre2 = list2.iter().find(|h| h.name == "pre-commit").unwrap();
        assert!(!pre2.exists);

        assert!(save_git_hook(tmp.path(), "../evil", "x", true).is_err());
    }
}
