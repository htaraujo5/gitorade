use std::collections::HashMap;
use std::path::Path;

use chrono::{DateTime, Datelike, Timelike};
use serde::Serialize;

use crate::error::AppResult;
use crate::git;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContributorStat {
    pub name: String,
    pub email: String,
    pub commits: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepoInsights {
    pub total_commits: u32,
    pub contributors: Vec<ContributorStat>,
    /// Sunday (0) .. Saturday (6)
    pub weekday_counts: [u32; 7],
    /// 00 .. 23
    pub hour_counts: [u32; 24],
    pub first_commit_at: Option<String>,
    pub last_commit_at: Option<String>,
}

pub fn compute_repo_insights(repo_path: &Path, limit: usize) -> AppResult<RepoInsights> {
    let clamped = limit.clamp(50, 2000).to_string();
    let raw = git::run_git(
        &["log", "-n", &clamped, "--format=%an%x1f%ae%x1f%aI"],
        Some(repo_path),
    )
    .unwrap_or_default();

    let mut total_commits = 0u32;
    let mut by_email: HashMap<String, ContributorStat> = HashMap::new();
    let mut weekday_counts = [0u32; 7];
    let mut hour_counts = [0u32; 24];
    let mut first_commit_at: Option<String> = None;
    let mut last_commit_at: Option<String> = None;

    for line in raw.lines() {
        let parts: Vec<&str> = line.split('\x1f').collect();
        if parts.len() < 3 {
            continue;
        }
        let name = parts[0].trim();
        let email = parts[1].trim();
        let date_str = parts[2].trim();

        total_commits += 1;
        if last_commit_at.is_none() {
            last_commit_at = Some(date_str.to_string());
        }
        first_commit_at = Some(date_str.to_string());

        let key = if email.is_empty() {
            name.to_lowercase()
        } else {
            email.to_lowercase()
        };
        let entry = by_email.entry(key).or_insert_with(|| ContributorStat {
            name: name.to_string(),
            email: email.to_string(),
            commits: 0,
        });
        entry.commits += 1;

        if let Ok(dt) = DateTime::parse_from_rfc3339(date_str) {
            let wd = dt.weekday().num_days_from_sunday() as usize;
            if wd < 7 {
                weekday_counts[wd] += 1;
            }
            let hr = dt.hour() as usize;
            if hr < 24 {
                hour_counts[hr] += 1;
            }
        }
    }

    let mut contributors: Vec<ContributorStat> = by_email.into_values().collect();
    contributors.sort_by(|a, b| b.commits.cmp(&a.commits).then_with(|| a.name.cmp(&b.name)));
    contributors.truncate(12);

    Ok(RepoInsights {
        total_commits,
        contributors,
        weekday_counts,
        hour_counts,
        first_commit_at,
        last_commit_at,
    })
}
