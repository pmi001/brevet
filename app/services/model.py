import os
import json
import logging
import time
import requests

logger = logging.getLogger(__name__)

# When set to "1", logs full prompts (may contain proprietary text). Keep off in production.
LOG_FULL_PROMPTS = os.environ.get("LOG_FULL_PROMPTS", "0") == "1"

# Timeout / retries (configurable via env)
MISTRAL_CONNECT_TIMEOUT = float(os.environ.get("MISTRAL_CONNECT_TIMEOUT", "10"))
MISTRAL_READ_TIMEOUT = float(os.environ.get("MISTRAL_READ_TIMEOUT", "180"))
MISTRAL_RETRIES = int(os.environ.get("MISTRAL_RETRIES", "2"))
MISTRAL_RETRY_BACKOFF_S = float(os.environ.get("MISTRAL_RETRY_BACKOFF_S", "1.5"))

def _strip_code_fences(text: str) -> str:
    t = (text or "").strip()
    if t.startswith("```"):
        lines = t.splitlines()
        if len(lines) >= 3 and lines[0].startswith("```") and lines[-1].strip() == "```":
            return "\n".join(lines[1:-1]).strip()
    return t


def _log_prompt(label: str, text: str) -> None:
    if text is None:
        logger.info("%s: <None>", label)
        return
    preview = text[:400]
    logger.info("%s: chars=%s preview=%r", label, len(text), preview)
    if LOG_FULL_PROMPTS:
        logger.info("%s (FULL)\n%s", label, text)


# Mistral configuration
MISTRAL_API_KEY = os.environ.get("MISTRAL_API_KEY")
MISTRAL_MODEL = os.environ.get("MISTRAL_MODEL", "mistral-large-latest")
MISTRAL_URL = os.environ.get("MISTRAL_URL", "https://api.mistral.ai/v1/chat/completions")


class ModelError(Exception):
    """Raised when the LLM provider call fails or returns an unexpected payload."""


def call_model(system_prompt: str, user_prompt: str) -> str:
    """Call Mistral chat completions and return the assistant content string."""
    if not MISTRAL_API_KEY:
        raise ModelError("MISTRAL_API_KEY absente de l'environnement.")

    payload = {
        "model": MISTRAL_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt or ""},
            {"role": "user", "content": user_prompt or ""},
        ],
        "temperature": float(os.environ.get("MISTRAL_TEMPERATURE", "0.4")),
    }

    # Optional max_tokens (0 or empty => omit)
    try:
        max_tokens = int(os.environ.get("MISTRAL_MAX_TOKENS", "0"))
    except Exception:
        max_tokens = 0
    if max_tokens > 0:
        payload["max_tokens"] = max_tokens

    headers = {
        "Authorization": f"Bearer {MISTRAL_API_KEY}",
        "Content-Type": "application/json",
    }

    logger.info("=== Sending request to Mistral === model=%s", MISTRAL_MODEL)
    _log_prompt("System prompt", system_prompt or "")
    _log_prompt("User prompt", user_prompt or "")

    timeout = (MISTRAL_CONNECT_TIMEOUT, MISTRAL_READ_TIMEOUT)
    last_exc: Exception | None = None

    for attempt in range(MISTRAL_RETRIES + 1):
        try:
            resp = requests.post(MISTRAL_URL, json=payload, headers=headers, timeout=timeout)
            if not resp.ok:
                body_preview = (resp.text or "")[:2000]
                raise ModelError(f"Erreur API Mistral (HTTP {resp.status_code}) : {body_preview}")

            try:
                data = resp.json()
            except Exception as e:
                raise ModelError(f"Réponse JSON invalide de Mistral : {e}") from e

            # Truncated debug logging
            logger.info("=== RAW MISTRAL RESPONSE (truncated) ===")
            try:
                logger.info("%s", json.dumps(data, ensure_ascii=False)[:8000])
            except Exception:
                logger.info("%s", str(data)[:8000])
            logger.info("========================================")

            choices = data.get("choices") if isinstance(data, dict) else None
            if not choices or not isinstance(choices, list):
                raise ModelError(f"Réponse inattendue (pas de 'choices') : {str(data)[:2000]}")
            message = choices[0].get("message") if isinstance(choices[0], dict) else None
            content = message.get("content") if isinstance(message, dict) else None
            if not content or not isinstance(content, str):
                raise ModelError(f"Réponse inattendue (pas de contenu) : {str(data)[:2000]}")

            resp_id = data.get("id") if isinstance(data, dict) else None
            usage = data.get("usage") if isinstance(data, dict) else None
            if resp_id:
                logger.info("Mistral response id: %s", resp_id)
            if usage:
                logger.info("Mistral usage: %s", usage)

            content = _strip_code_fences(content)
            return content

        except ModelError:
            raise
        except (requests.exceptions.ReadTimeout, requests.exceptions.ConnectTimeout) as e:
            last_exc = e
            if attempt >= MISTRAL_RETRIES:
                break
            sleep_s = MISTRAL_RETRY_BACKOFF_S * (2 ** attempt)
            logger.warning(
                "Mistral timeout (attempt %s/%s). Retrying in %.1fs...",
                attempt + 1,
                MISTRAL_RETRIES + 1,
                sleep_s,
            )
            time.sleep(sleep_s)
        except Exception as e:
            last_exc = e
            logger.error("Erreur API Mistral : %s", e)
            break

    raise ModelError(f"Erreur API Mistral : {last_exc}") from last_exc
