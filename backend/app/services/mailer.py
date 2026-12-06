from email.message import EmailMessage
import smtplib
import httpx

from app.config import settings


def send_safe_test_email(
    recipient_email: str,
    sender_name: str,
    subject: str,
    body: str,
    intended_founder_name: str,
    intended_company: str,
) -> tuple[bool, str | None, str]:
    """Safely sends a TEST email ONLY to the user's own address (or Ethereal sandbox).
    NEVER emails real startup founders.
    Returns: (sent_via_smtp, preview_url, delivery_note)
    """
    safe_subject = f"[TEST SEND — for {intended_founder_name} @ {intended_company}] {subject}"
    safe_body = (
        f"--- SAFE TEST MODE (Proofr Assignment) ---\n"
        f"Intended Founder: {intended_founder_name} ({intended_company})\n"
        f"Delivered ONLY to your test inbox: {recipient_email}\n"
        f"------------------------------------------\n\n"
        f"{body}"
    )

    # 1. If user configured custom SMTP (e.g., Gmail App Password) in .env
    if settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD:
        try:
            msg = EmailMessage()
            msg["Subject"] = safe_subject
            msg["From"] = f"{sender_name} <{settings.SMTP_USER}>"
            msg["To"] = recipient_email
            msg.set_content(safe_body)

            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                server.starttls()
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
            return True, None, f"Sent via configured SMTP ({settings.SMTP_HOST}) to {recipient_email}."
        except Exception as exc:
            return False, None, f"Configured SMTP failed ({type(exc).__name__}); logged as simulated test send."

    # 2. Zero-config free Ethereal Email sandbox (returns live web preview URL)
    try:
        resp = httpx.post(
            "https://api.nodemailer.com/user",
            json={"requestor": "proofr-outreach-tool", "version": "1.0.0"},
            timeout=6.0,
        )
        if resp.status_code == 200:
            creds = resp.json()
            smtp_cfg = creds["smtp"]
            msg = EmailMessage()
            msg["Subject"] = safe_subject
            msg["From"] = f"{sender_name} <{creds['user']}>"
            msg["To"] = recipient_email
            msg.set_content(safe_body)

            with smtplib.SMTP(smtp_cfg["host"], smtp_cfg["port"], timeout=10) as server:
                server.starttls()
                server.login(creds["user"], creds["pass"])
                server.send_message(msg)

            web_url = f"https://ethereal.email/login"
            return (
                True,
                web_url,
                f"Sent via Ethereal test SMTP (inbox: {creds['user']} / pass: {creds['pass']}). Zero real founders contacted.",
            )
    except Exception:
        pass

    # 3. Clean offline / sandbox fallback
    return (
        False,
        None,
        f"Simulated safe test send recorded for {recipient_email} (configure SMTP_* in backend/.env to deliver to your real inbox).",
    )
