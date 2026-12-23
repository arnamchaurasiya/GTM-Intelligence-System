from __future__ import annotations

import re
from urllib.parse import urlparse

DOMAIN_REGEX = re.compile(
    r"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$"
)


def normalize_domain(raw: str | None) -> str:
    """Normalize a URL or raw domain string into a lowercase bare domain."""
    if not raw:
        return ""
    value = raw.strip().lower()
    if not value:
        return ""
    if "://" not in value:
        value = f"https://{value}"
    parsed = urlparse(value)
    host = parsed.netloc or parsed.path.split("/")[0]
    host = host.split(":")[0]
    if host.startswith("www."):
        host = host[4:]
    return host.strip(".")


def is_valid_domain(domain: str) -> bool:
    return bool(domain and DOMAIN_REGEX.match(domain))


def ensure_website_url(domain: str, website: str | None = None) -> str:
    if website and website.strip().startswith(("http://", "https://")):
        return website.strip()
    return f"https://{domain}"
