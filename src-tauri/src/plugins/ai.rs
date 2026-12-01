use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::error::{AppError, AppResult};

const MAX_DIFF_CHARS: usize = 14_000;
const REQUEST_TIMEOUT_SECS: u64 = 60;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiRequestConfig {
    pub provider: String,
    #[serde(default)]
    pub api_key: String,
    pub model: String,
    #[serde(default)]
    pub base_url: String,
    #[serde(default)]
    pub language: String,
    #[serde(default)]
    pub conventional_commits: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCommitSuggestion {
    pub summary: String,
    pub description: String,
}

pub fn truncate_diff(raw: &str) -> String {
    if raw.chars().count() <= MAX_DIFF_CHARS {
        return raw.to_string();
    }
    let clipped: String = raw.chars().take(MAX_DIFF_CHARS).collect();
    format!("{clipped}\n\n... [diff truncado para caber no contexto do modelo]")
}

fn validate_endpoint_url(url: &str) -> AppResult<String> {
    let trimmed = url.trim().trim_end_matches('/');
    let lower = trimmed.to_ascii_lowercase();
    let is_https = lower.starts_with("https://");
    let is_local_http = lower.starts_with("http://localhost")
        || lower.starts_with("http://127.0.0.1")
        || lower.starts_with("http://[::1]");
    if !is_https && !is_local_http {
        return Err(AppError::Message(
            "URL da API inválida: use https:// ou http://localhost / http://127.0.0.1 para modelos locais.".into(),
        ));
    }
    Ok(trimmed.to_string())
}

fn lang_instruction(lang: &str) -> &'static str {
    if lang.eq_ignore_ascii_case("en") {
        "Respond in English."
    } else {
        "Responda em Português (Brasil)."
    }
}

pub fn generate_commit_message(
    diff: &str,
    cfg: &AiRequestConfig,
) -> AppResult<AiCommitSuggestion> {
    let trimmed = diff.trim();
    if trimmed.is_empty() {
        return Err(AppError::Message(
            "Não há alterações em staged para analisar. Faça stage de pelo menos um arquivo.".into(),
        ));
    }

    let convention = if cfg.conventional_commits {
        "Use Conventional Commits format on the first line (e.g. feat(scope): short summary, max 72 chars)."
    } else {
        "Write a clear, concise commit title on the first line (max 72 chars)."
    };

    let system = format!(
        "You are an expert Git assistant. {} {} Output ONLY the commit message: first line is the summary, optionally followed by a blank line and 2-4 concise bullet points describing key changes. Do not wrap in markdown code fences.",
        convention,
        lang_instruction(&cfg.language)
    );
    let user = format!("Staged git diff:\n\n{}", truncate_diff(trimmed));

    let raw = call_provider(cfg, &system, &user)?;
    Ok(parse_commit_suggestion(&raw))
}

pub fn analyze_commit(commit_patch: &str, cfg: &AiRequestConfig) -> AppResult<String> {
    let trimmed = commit_patch.trim();
    if trimmed.is_empty() {
        return Err(AppError::Message("Commit sem alterações textuais para analisar.".into()));
    }
    let system = format!(
        "You are a senior software engineer reviewing a Git commit. {} Provide a concise structured analysis with:\n- **Resumo**: what changed and why\n- **Pontos de atenção / Riscos**: potential bugs, edge cases, or breaking changes (or state if none stand out)\n- **Impacto**: affected areas.\nKeep it brief and actionable.",
        lang_instruction(&cfg.language)
    );
    let user = format!("Git commit details and diff:\n\n{}", truncate_diff(trimmed));
    call_provider(cfg, &system, &user)
}

pub fn analyze_diff(
    file_path: Option<&str>,
    diff_text: &str,
    cfg: &AiRequestConfig,
) -> AppResult<String> {
    let trimmed = diff_text.trim();
    if trimmed.is_empty() {
        return Err(AppError::Message("Não há diff textual para analisar.".into()));
    }
    let system = format!(
        "You are a senior code reviewer analyzing a Git diff. {} Provide a concise review with:\n- **Resumo das alterações**\n- **Possíveis bugs ou melhorias**\nKeep it short and direct.",
        lang_instruction(&cfg.language)
    );
    let header = file_path
        .map(|p| format!("File: {p}\n\n"))
        .unwrap_or_default();
    let user = format!("{header}Diff:\n\n{}", truncate_diff(trimmed));
    call_provider(cfg, &system, &user)
}

fn call_provider(cfg: &AiRequestConfig, system: &str, user: &str) -> AppResult<String> {
    let provider = cfg.provider.trim().to_ascii_lowercase();
    let model = cfg.model.trim();
    if model.is_empty() {
        return Err(AppError::Message(
            "Informe o nome do modelo nas configurações do plugin AI Assistant.".into(),
        ));
    }

    match provider.as_str() {
        "openai" => {
            let base = if cfg.base_url.trim().is_empty() {
                "https://api.openai.com/v1".to_string()
            } else {
                validate_endpoint_url(&cfg.base_url)?
            };
            call_openai_compat(&base, &cfg.api_key, model, system, user, true)
        }
        "custom" => {
            if cfg.base_url.trim().is_empty() {
                return Err(AppError::Message(
                    "Informe a Base URL para o provedor Custom / OpenAI-compatible.".into(),
                ));
            }
            let base = validate_endpoint_url(&cfg.base_url)?;
            call_openai_compat(&base, &cfg.api_key, model, system, user, false)
        }
        "ollama" => {
            let base = if cfg.base_url.trim().is_empty() {
                "http://localhost:11434".to_string()
            } else {
                validate_endpoint_url(&cfg.base_url)?
            };
            call_ollama(&base, model, system, user)
        }
        "gemini" => call_gemini(&cfg.api_key, model, system, user),
        "anthropic" => call_anthropic(&cfg.api_key, model, system, user),
        other => Err(AppError::Message(format!(
            "Provedor de IA não suportado: {other}"
        ))),
    }
}

fn call_openai_compat(
    base_url: &str,
    api_key: &str,
    model: &str,
    system: &str,
    user: &str,
    require_key: bool,
) -> AppResult<String> {
    let key = api_key.trim();
    if require_key && key.is_empty() {
        return Err(AppError::Message(
            "Informe sua API Key nas configurações do plugin AI Assistant.".into(),
        ));
    }
    let url = if base_url.ends_with("/chat/completions") {
        base_url.to_string()
    } else {
        format!("{base_url}/chat/completions")
    };

    let mut req = ureq::post(&url)
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .set("Content-Type", "application/json");
    if !key.is_empty() {
        req = req.set("Authorization", &format!("Bearer {key}"));
    }

    let payload = json!({
        "model": model,
        "temperature": 0.2,
        "messages": [
            { "role": "system", "content": system },
            { "role": "user", "content": user }
        ]
    });

    let val = send_json_request(req, payload)?;
    val.pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::Message("Resposta vazia ou inesperada do modelo OpenAI.".into()))
}

fn call_ollama(base_url: &str, model: &str, system: &str, user: &str) -> AppResult<String> {
    let url = format!("{base_url}/api/chat");
    let req = ureq::post(&url)
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .set("Content-Type", "application/json");

    let payload = json!({
        "model": model,
        "stream": false,
        "messages": [
            { "role": "system", "content": system },
            { "role": "user", "content": user }
        ]
    });

    let val = send_json_request(req, payload)?;
    val.pointer("/message/content")
        .and_then(Value::as_str)
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| {
            AppError::Message(
                "Resposta vazia do Ollama. Verifique se o modelo está instalado (ollama pull)."
                    .into(),
            )
        })
}

fn call_gemini(api_key: &str, model: &str, system: &str, user: &str) -> AppResult<String> {
    let key = api_key.trim();
    if key.is_empty() {
        return Err(AppError::Message(
            "Informe sua Google Gemini API Key nas configurações do plugin AI Assistant.".into(),
        ));
    }
    let clean_model = model.trim_start_matches("models/");
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{clean_model}:generateContent"
    );
    let req = ureq::post(&url)
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .set("Content-Type", "application/json")
        .set("x-goog-api-key", key);

    let payload = json!({
        "systemInstruction": {
            "parts": [{ "text": system }]
        },
        "contents": [{
            "role": "user",
            "parts": [{ "text": user }]
        }],
        "generationConfig": {
            "temperature": 0.2
        }
    });

    let val = send_json_request(req, payload)?;
    val.pointer("/candidates/0/content/parts/0/text")
        .and_then(Value::as_str)
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::Message("Resposta vazia ou inesperada do Google Gemini.".into()))
}

fn call_anthropic(api_key: &str, model: &str, system: &str, user: &str) -> AppResult<String> {
    let key = api_key.trim();
    if key.is_empty() {
        return Err(AppError::Message(
            "Informe sua Anthropic API Key nas configurações do plugin AI Assistant.".into(),
        ));
    }
    let req = ureq::post("https://api.anthropic.com/v1/messages")
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .set("Content-Type", "application/json")
        .set("x-api-key", key)
        .set("anthropic-version", "2023-06-01");

    let payload = json!({
        "model": model,
        "max_tokens": 1024,
        "system": system,
        "messages": [
            { "role": "user", "content": user }
        ]
    });

    let val = send_json_request(req, payload)?;
    val.pointer("/content/0/text")
        .and_then(Value::as_str)
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::Message("Resposta vazia ou inesperada da Anthropic.".into()))
}

fn send_json_request(req: ureq::Request, payload: Value) -> AppResult<Value> {
    match req.send_json(payload) {
        Ok(resp) => resp
            .into_json::<Value>()
            .map_err(|err| AppError::Message(format!("Falha ao ler JSON da API de IA: {err}"))),
        Err(ureq::Error::Status(code, resp)) => {
            let body = resp.into_string().unwrap_or_default();
            let short: String = body.chars().take(240).collect();
            Err(AppError::Message(format!(
                "API de IA retornou HTTP {code}: {short}"
            )))
        }
        Err(ureq::Error::Transport(err)) => Err(AppError::Message(format!(
            "Não foi possível conectar ao servidor de IA: {err}"
        ))),
    }
}

pub fn parse_commit_suggestion(raw: &str) -> AiCommitSuggestion {
    let cleaned = raw
        .trim()
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();
    let mut lines = cleaned.lines();
    let summary = lines
        .next()
        .unwrap_or("")
        .trim()
        .trim_matches('"')
        .to_string();
    let rest: Vec<&str> = lines.collect();
    let description = rest.join("\n").trim().to_string();
    AiCommitSuggestion {
        summary,
        description,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_endpoint_urls() {
        assert!(validate_endpoint_url("https://api.openai.com/v1").is_ok());
        assert!(validate_endpoint_url("http://localhost:11434").is_ok());
        assert!(validate_endpoint_url("http://127.0.0.1:1234/v1").is_ok());
        assert!(validate_endpoint_url("http://evil.example.com/v1").is_err());
        assert!(validate_endpoint_url("file:///etc/passwd").is_err());
    }

    #[test]
    fn parses_commit_suggestion() {
        let s = parse_commit_suggestion("feat(ai): add BYOK assistant\n\n- Support Ollama\n- Support Gemini");
        assert_eq!(s.summary, "feat(ai): add BYOK assistant");
        assert_eq!(s.description, "- Support Ollama\n- Support Gemini");
    }
}
