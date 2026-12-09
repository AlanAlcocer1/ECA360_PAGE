"""Generación del PDF firmado: estampa firmas/textos y agrega hoja de auditoría.

Coordenadas de los campos: fracción (0–1) del cuadro visible de la página
(CropBox, igual que lo dibuja pdf.js), con origen arriba-izquierda.
"""

from __future__ import annotations

import base64
import hashlib
import io
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from PIL import Image
from pypdf import PdfReader, PdfWriter
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfgen import canvas

from app.config import get_settings

BRAND = HexColor("#C1121F")
INK = HexColor("#0A0A0A")
MUTED = HexColor("#555555")

ACTION_LABELS = {
    "created": "Contrato creado",
    "sent": "Enviado para firma",
    "resent": "Reenviado",
    "viewed": "Abierto por el firmante",
    "signed": "Firmado por el firmante",
    "completed": "Documento final generado",
    "cancelled": "Cancelado",
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def local_tz():
    tz_name = get_settings().contracts_timezone
    try:
        from zoneinfo import ZoneInfo

        return ZoneInfo(tz_name)
    except Exception:  # Windows sin tzdata: Mérida es UTC-6 todo el año
        return timezone(timedelta(hours=-6), "UTC-6")


def fmt_dt(value: Optional[datetime | str]) -> str:
    if not value:
        return "—"
    if isinstance(value, str):
        value = datetime.fromisoformat(value)
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    local = value.astimezone(local_tz())
    return local.strftime("%d/%m/%Y %H:%M:%S") + f" ({local.tzname() or 'hora local'})"


def fmt_date(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(local_tz()).strftime("%d/%m/%Y")


def decode_png_data_url(data_url: str) -> bytes:
    if not data_url or "," not in data_url:
        raise ValueError("Firma vacía")
    header, b64 = data_url.split(",", 1)
    if "image/png" not in header:
        raise ValueError("La firma debe ser PNG")
    raw = base64.b64decode(b64, validate=True)
    if len(raw) > 2 * 1024 * 1024:
        raise ValueError("Firma demasiado grande")
    img = Image.open(io.BytesIO(raw))
    img.verify()
    return raw


def count_pages(pdf_bytes: bytes) -> int:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    if reader.is_encrypted:
        raise ValueError("El PDF está protegido con contraseña")
    return len(reader.pages)


def _draw_image_fit(c: canvas.Canvas, png: bytes, x: float, y: float, w: float, h: float) -> None:
    img = Image.open(io.BytesIO(png)).convert("RGBA")
    bbox = img.getbbox()  # recorta espacio transparente
    if bbox:
        img = img.crop(bbox)
    iw, ih = img.size
    if iw == 0 or ih == 0:
        return
    scale = min(w / iw, h / ih)
    dw, dh = iw * scale, ih * scale
    dx = x + (w - dw) / 2
    dy = y + (h - dh) / 2
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    c.drawImage(ImageReader(buf), dx, dy, dw, dh, mask="auto")


def _draw_text_fit(c: canvas.Canvas, text: str, x: float, y: float, w: float, h: float) -> None:
    size = max(6.0, min(h * 0.62, 14.0))
    while size > 6 and c.stringWidth(text, "Helvetica", size) > w:
        size -= 0.5
    c.setFillColor(INK)
    c.setFont("Helvetica", size)
    c.drawString(x + 1, y + (h - size) / 2 + size * 0.2, text)


def build_signed_pdf(
    *,
    original: bytes,
    fields: list[dict[str, Any]],
    values: dict[str, Any],
    audit_page: bytes,
) -> bytes:
    """values: signature(png), name, date, owner_signature(png|None), owner_name, owner_date."""
    reader = PdfReader(io.BytesIO(original))
    writer = PdfWriter()

    by_page: dict[int, list[dict[str, Any]]] = {}
    for f in fields:
        by_page.setdefault(int(f.get("page", 1)), []).append(f)

    for idx, page in enumerate(reader.pages, start=1):
        page_fields = by_page.get(idx)
        if page_fields:
            mb = page.mediabox
            cb = page.cropbox
            rotation = (page.get("/Rotate") or 0) % 360
            buf = io.BytesIO()
            c = canvas.Canvas(buf, pagesize=(float(mb.right), float(mb.top)))
            cw, ch = float(cb.width), float(cb.height)
            left, top = float(cb.left), float(cb.top)
            for f in page_fields:
                fx, fy, fw, fh = (float(f[k]) for k in ("x", "y", "w", "h"))
                if rotation in (90, 270):
                    # pdf.js muestra la página girada; convertimos del espacio visual al de la página
                    vx, vy, vw, vh = fx, fy, fw, fh
                    if rotation == 90:
                        fx, fy = vy, 1 - vx - vw
                    else:
                        fx, fy = 1 - vy - vh, vx
                    fw, fh = vh, vw
                elif rotation == 180:
                    fx, fy = 1 - fx - fw, 1 - fy - fh
                x = left + fx * cw
                w = fw * cw
                h = fh * ch
                y = top - (fy + fh) * ch
                ftype = f.get("type")
                if rotation:
                    c.saveState()
                    c.translate(x + w / 2, y + h / 2)
                    c.rotate(-rotation)
                    if rotation in (90, 270):
                        w, h = h, w
                    x, y = -w / 2, -h / 2
                if ftype == "signature" and values.get("signature"):
                    _draw_image_fit(c, values["signature"], x, y, w, h)
                elif ftype == "owner_signature" and values.get("owner_signature"):
                    _draw_image_fit(c, values["owner_signature"], x, y, w, h)
                elif ftype == "name":
                    _draw_text_fit(c, values.get("name", ""), x, y, w, h)
                elif ftype == "owner_name":
                    _draw_text_fit(c, values.get("owner_name", ""), x, y, w, h)
                elif ftype == "date":
                    _draw_text_fit(c, values.get("date", ""), x, y, w, h)
                elif ftype == "owner_date":
                    _draw_text_fit(c, values.get("owner_date", ""), x, y, w, h)
                if rotation:
                    c.restoreState()
            c.save()
            buf.seek(0)
            overlay = PdfReader(buf).pages[0]
            page.merge_page(overlay)
        writer.add_page(page)

    for p in PdfReader(io.BytesIO(audit_page)).pages:
        writer.add_page(p)

    writer.add_metadata({"/Producer": "ECA360 Contratos", "/Title": values.get("title", "Contrato")})
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def build_audit_page(
    *,
    contract_id: int,
    title: str,
    original_filename: str,
    original_sha256: str,
    page_count: int,
    signer_name: str,
    signer_typed_name: str,
    signer_email: str,
    signer_ip: str,
    signer_user_agent: str,
    owner_name: str,
    signature_png: bytes,
    audit: list[dict[str, Any]],
) -> bytes:
    buf = io.BytesIO()
    W, H = letter
    c = canvas.Canvas(buf, pagesize=letter)
    margin = 54
    y = H - margin

    c.setFillColor(BRAND)
    c.rect(0, H - 8, W, 8, stroke=0, fill=1)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 18)
    c.drawString(margin, y - 10, "Certificado de firma electrónica")
    c.setFont("Helvetica", 9)
    c.setFillColor(MUTED)
    c.drawString(margin, y - 26, f"Emitido por {owner_name} · Documento ID ECA-{contract_id:05d}")
    y -= 56

    def row(label: str, value: str) -> None:
        nonlocal y
        c.setFont("Helvetica-Bold", 9)
        c.setFillColor(MUTED)
        c.drawString(margin, y, label)
        c.setFont("Helvetica", 10)
        c.setFillColor(INK)
        lines = simpleSplit(value or "—", "Helvetica", 10, W - margin * 2 - 150)
        for i, line in enumerate(lines):
            c.drawString(margin + 150, y - i * 13, line)
        y -= max(1, len(lines)) * 13 + 6

    def section(name: str) -> None:
        nonlocal y
        y -= 6
        c.setFont("Helvetica-Bold", 11)
        c.setFillColor(BRAND)
        c.drawString(margin, y, name.upper())
        c.setStrokeColor(HexColor("#E5E5E5"))
        c.line(margin, y - 5, W - margin, y - 5)
        y -= 22

    section("Documento")
    row("Título", title)
    row("Archivo original", original_filename)
    row("Páginas (original)", str(page_count))
    row("SHA-256 del original", original_sha256)

    section("Firmante")
    row("Nombre registrado", signer_name)
    row("Nombre escrito al firmar", signer_typed_name)
    row("Correo", signer_email)
    row("Dirección IP", signer_ip)
    row("Dispositivo / navegador", signer_user_agent[:300])
    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(MUTED)
    c.drawString(margin, y, "Firma")
    _draw_image_fit(c, signature_png, margin + 150, y - 50, 200, 60)
    y -= 70

    section("Historial")
    for ev in audit:
        label = ACTION_LABELS.get(ev.get("action", ""), ev.get("action", ""))
        detail = ev.get("detail") or ""
        ip = ev.get("ip")
        extra = " · ".join(x for x in [detail, f"IP {ip}" if ip else ""] if x)
        row(fmt_dt(ev.get("at")), label + (f" — {extra}" if extra else ""))

    y -= 8
    c.setFont("Helvetica", 8)
    c.setFillColor(MUTED)
    legal = (
        "El firmante accedió mediante un enlace único enviado a su correo electrónico, revisó el "
        "documento y manifestó su consentimiento para firmarlo electrónicamente. Las partes reconocen "
        "la validez de la firma electrónica conforme al Código de Comercio (arts. 89 a 114) y el "
        "Código Civil Federal (art. 1803). La huella SHA-256 permite verificar que el documento "
        "original no fue alterado."
    )
    for line in simpleSplit(legal, "Helvetica", 8, W - margin * 2):
        c.drawString(margin, y, line)
        y -= 11

    c.showPage()
    c.save()
    return buf.getvalue()
