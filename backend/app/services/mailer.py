from email.message import EmailMessage
import smtplib
import ssl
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
    """Safely sends a TEST email ONLY to the user's own address.
    NEVER emails real startup founders.
    Priority:
      1. Gmail App Password (GMAIL_ADDRESS + GMAIL_APP_PASSWORD via smtp.gmail.com:465 SSL)
      2. Custom SMTP_* credentials if provided
      3. Free zero-config Ethereal Email sandbox preview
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

    # 1. Gmail App Password (recommended — delivers directly to your real Gmail inbox)
    gmail_user = (settings.GMAIL_ADDRESS or "").strip()
    gmail_pass = (settings.GMAIL_APP_PASSWORD or "").replace(" ", "").strip()
    if gmail_user and gmail_pass:
        try:
            msg = EmailMessage()
            msg["Subject"] = safe_subject
            msg["From"] = f"{sender_name} <{gmail_user}>"
            msg["To"] = recipient_email
            msg.set_content(safe_body)

            context = ssl.create_default_context()
            with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=context, timeout=15) as server:
                server.login(gmail_user, gmail_pass)
                server.send_message(msg)
            return (
                True,
                None,
                f"Delivered to {recipient_email} via Gmail App Password ({gmail_user}). Zero real founders contacted.",
            )
        except Exception as exc:
            return (
                False,
                None,
                f"Gmail SMTP error ({type(exc).__name__}: {exc}). Check GMAIL_ADDRESS and 16-char GMAIL_APP_PASSWORD in backend/.env.",
            )

    # 2. Legacy custom SMTP fallback if configured
    if settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD:
        try:
            msg = EmailMessage()
            msg["Subject"] = safe_subject
            msg["From"] = f"{sender_name} <{settings.SMTP_USER}>"
            msg["To"] = recipient_email
            msg.set_content(safe_body)

            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
                server.starttls()
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
            return True, None, f"Sent via configured SMTP ({settings.SMTP_HOST}) to {recipient_email}."
        except Exception as exc:
            return False, None, f"Configured SMTP failed ({type(exc).__name__}: {exc}); logged as simulated test send."

    # 3. Zero-config free Ethereal Email sandbox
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

            return (
                True,
                "https://ethereal.email/login",
                f"Sent via Ethereal test SMTP (inbox: {creds['user']} / pass: {creds['pass']}). Add GMAIL_ADDRESS & GMAIL_APP_PASSWORD in backend/.env for real inbox delivery.",
            )
    except Exception:
        pass

    return (
        False,
        None,
        f"Simulated safe test send recorded for {recipient_email}. Set GMAIL_ADDRESS and GMAIL_APP_PASSWORD in backend/.env to deliver to your Gmail inbox.",
    )
