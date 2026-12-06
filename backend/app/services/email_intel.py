import re
import dns.resolver
from app.models import Founder
from app.schemas import EmailIntelOut, EmailPatternCandidate


def _clean_name_parts(full_name: str) -> tuple[str, str]:
    cleaned = re.sub(r"[^a-zA-Z\s]", "", full_name).strip().lower()
    parts = [p for p in cleaned.split() if p]
    if not parts:
        return "founder", ""
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], parts[-1]


def _detect_provider(mx_hosts: list[str]) -> str:
    joined = " ".join(mx_hosts).lower()
    if "google" in joined or "gmail" in joined or "aspmx" in joined:
        return "Google Workspace"
    if "outlook" in joined or "protection.outlook" in joined or "microsoft" in joined:
        return "Microsoft 365"
    if "zoho" in joined:
        return "Zoho Mail"
    if "proton" in joined:
        return "Proton Mail"
    if "mimecast" in joined or "proofpoint" in joined:
        return "Enterprise Gateway (Mimecast/Proofpoint)"
    return "Custom / Self-Hosted SMTP" if mx_hosts else "No MX Records Found"


def generate_email_candidates(founder: Founder) -> list[EmailPatternCandidate]:
    first, last = _clean_name_parts(founder.name)
    domain = founder.company_domain.strip().lower()
    hint = (founder.email_pattern_hint or "first@domain").lower()

    raw_patterns: list[tuple[str, str, int]] = []
    if first:
        raw_patterns.append((f"{first}@{domain}", "first@domain", 88 if hint == "first@domain" else 68))
    if first and last:
        raw_patterns.append(
            (f"{first}.{last}@{domain}", "first.last@domain", 86 if hint == "first.last@domain" else 64)
        )
        raw_patterns.append((f"{first[0]}{last}@{domain}", "flast@domain", 48))
        raw_patterns.append((f"{first[0]}.{last}@{domain}", "f.last@domain", 42))
    raw_patterns.append((f"founders@{domain}", "role@domain (fallback)", 30))

    raw_patterns.sort(key=lambda item: item[2], reverse=True)
    return [
        EmailPatternCandidate(email=email, pattern=pattern, confidence=score)
        for email, pattern, score in raw_patterns
    ]


def inspect_founder_email_intel(founder: Founder) -> EmailIntelOut:
    domain = founder.company_domain.strip().lower()
    mx_records: list[str] = []
    mx_valid = False
    verification_notes = ""

    try:
        resolver = dns.resolver.Resolver()
        resolver.lifetime = 3.0
        resolver.timeout = 2.0
        answers = resolver.resolve(domain, "MX")
        sorted_mx = sorted(answers, key=lambda r: r.preference)
        mx_records = [str(r.exchange).rstrip(".") for r in sorted_mx[:5]]
        mx_valid = len(mx_records) > 0
        provider = _detect_provider(mx_records)
        verification_notes = (
            f"Live DNS MX check passed ({len(mx_records)} record(s) via {provider}). "
            "Domain actively receives email. For production scale, combine pattern generation "
            "with SMTP RCPT TO / catch-all verification (e.g., MillionVerifier) without sending real mail."
        )
    except Exception as exc:
        provider = "DNS Lookup Unavailable / Unverified"
        verification_notes = (
            f"Live DNS MX lookup could not resolve ({type(exc).__name__}). "
            "Patterns are still generated from verified company domain; re-verify when online."
        )

    candidates = generate_email_candidates(founder)
    if not mx_valid:
        candidates = [
            EmailPatternCandidate(
                email=c.email, pattern=c.pattern, confidence=max(20, c.confidence - 20)
            )
            for c in candidates
        ]

    return EmailIntelOut(
        founder_id=founder.id,
        founder_name=founder.name,
        company=founder.company,
        domain=domain,
        mx_valid=mx_valid,
        mx_records=mx_records,
        email_provider=provider,
        candidates=candidates,
        verification_notes=verification_notes,
        cost_per_1000_estimate="DIY Open-Source DNS/SMTP: ~$0–$3 / 1k | Hybrid (Pattern + Bulk Verifier): ~$4–$8 / 1k | Commercial (Apollo/Hunter): ~$35–$60 / 1k",
    )
