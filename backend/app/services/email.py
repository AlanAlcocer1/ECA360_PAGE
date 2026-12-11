"""Envío de correos con Resend (https://resend.com/docs/api-reference/emails/send-email)."""

from __future__ import annotations

import base64
import html
import logging
from typing import Optional

import httpx

from app.config import get_settings

log = logging.getLogger("eca360.email")


class EmailError(RuntimeError):
    pass


def send_email(
    *,
    to: list[str],
    subject: str,
    html_body: str,
    reply_to: Optional[str] = None,
    attachments: Optional[list[tuple[str, bytes]]] = None,
) -> str:
    """Envía y devuelve el id de Resend. Lanza EmailError si falla."""
    settings = get_settings()
    if not settings.resend_api_key:
        log.warning("RESEND_API_KEY vacío: correo NO enviado → %s | %s", to, subject)
        raise EmailError("Falta configurar RESEND_API_KEY en el servidor")

    payload: dict = {
        "from": settings.resend_from,
        "to": to,
        "subject": subject,
        "html": html_body,
    }
    if reply_to:
        payload["reply_to"] = reply_to
    if attachments:
        payload["attachments"] = [
            {"filename": name, "content": base64.b64encode(data).decode("ascii")}
            for name, data in attachments
        ]

    try:
        resp = httpx.post(
            "https://api.resend.com/emails",
            json=payload,
            headers={"Authorization": f"Bearer {settings.resend_api_key}"},
            timeout=30,
        )
    except httpx.HTTPError as exc:
        raise EmailError(f"No se pudo conectar con Resend: {exc}") from exc

    if resp.status_code >= 300:
        try:
            msg = resp.json().get("message") or resp.text
        except ValueError:
            msg = resp.text
        raise EmailError(f"Resend rechazó el correo ({resp.status_code}): {msg}")
    return resp.json().get("id", "")


def email_layout(*, heading: str, body_html: str, button_url: Optional[str] = None,
                 button_label: Optional[str] = None, footer: str = "") -> str:
    button = ""
    if button_url and button_label:
        button = (
            f'<p style="margin:28px 0"><a href="{html.escape(button_url)}" '
            'style="background:#C1121F;color:#fff;text-decoration:none;padding:14px 26px;'
            f'font-weight:600;display:inline-block;border-radius:6px">{html.escape(button_label)}</a></p>'
        )
    return f"""<!doctype html>
<html><body style="margin:0;background:#F5F5F5;font-family:Arial,Helvetica,sans-serif;color:#0A0A0A">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-top:6px solid #C1121F">
<tr><td style="padding:32px">
<p style="margin:0 0 4px;font-size:22px;font-weight:700">ECA<span style="color:#C1121F">360</span></p>
<h1 style="font-size:20px;margin:24px 0 12px">{html.escape(heading)}</h1>
<div style="font-size:15px;line-height:1.6">{body_html}</div>
{button}
<p style="font-size:12px;color:#777;margin-top:32px">{footer}</p>
</td></tr></table></td></tr></table></body></html>"""
