import re
from dataclasses import dataclass
from urllib.parse import urlsplit

# A bare host such as "linear.app", "www.linear.app" or "linear.app/pricing".
_BARE_DOMAIN = re.compile(
    r"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?::\d{1,5})?(?:/\S*)?$",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class NormalizedCompanyInput:
    """A user-entered company reference, split into what can be matched on."""

    name: str
    website: str | None
    domain: str | None


def normalize_domain(hostname: str | None) -> str | None:
    """Lower-case a hostname and drop a leading ``www.`` so variants match."""
    if not hostname:
        return None
    host = hostname.strip().lower().rstrip(".")
    return host.removeprefix("www.") or None


def domain_from_website(website: str | None) -> str | None:
    return normalize_domain(urlsplit(website).hostname) if website else None


def normalize_company_input(value: str) -> NormalizedCompanyInput:
    """Treat ``https://x.y``, ``x.y`` and ``www.x.y/path`` as the same website.

    Anything that does not look like a URL or bare domain is a company name.
    """
    text = value.strip()
    if "://" in text:
        website: str | None = text
    elif " " not in text and _BARE_DOMAIN.match(text):
        website = f"https://{text}"
    else:
        website = None
    domain = domain_from_website(website)
    if website and not domain:
        website = None
    return NormalizedCompanyInput(
        name=text,
        website=website.rstrip("/") if website else None,
        domain=domain,
    )


def display_name_from_domain(domain: str) -> str:
    return domain.split(".")[0].replace("-", " ").title()
