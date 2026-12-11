"""Contratos con firma electrónica (alternativa propia a PandaDoc).

Admin  → /admin/contracts/...   (requiere sesión admin)
Público → /contracts/sign/{token}  (enlace único enviado por correo)
"""

from __future__ import annotations

import html
import logging
import re
import secrets
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import Contract, ContractSettings, SiteConfig
from app.services import contracts_pdf as cpdf
from app.services.email import EmailError, email_layout, send_email
from app.utils.auth import require_admin

log = logging.getLogger("eca360.contracts")
router = APIRouter(tags=["contracts"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
FIELD_TYPES = ("signature", "name", "date", "owner_signature", "owner_name", "owner_date")
SIGNER_TYPES = {"signature", "name", "date"}


# ───────────────────────── helpers ─────────────────────────


def _storage_dir() -> Path:
    path = Path(get_settings().contracts_path)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _read_file(rel: str) -> bytes:
    path = (_storage_dir() / rel).resolve()
    if _storage_dir().resolve() not in path.parents:
        raise HTTPException(status_code=400, detail="Ruta inválida")
    if not path.exists():
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    return path.read_bytes()


def _write_file(data: bytes, suffix: str) -> str:
    name = f"{uuid.uuid4().hex}{suffix}"
    (_storage_dir() / name).write_bytes(data)
    return name


def _client_ip(request: Request) -> str:
    # El proxy de Cloudflare Pages (functions/__api) reenvía la IP real en X-Client-IP
    for header in ("x-client-ip", "cf-connecting-ip", "x-real-ip"):
        if request.headers.get(header):
            return request.headers[header].strip()[:64]
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()[:64]
    return request.client.host if request.client else ""


def _audit(contract: Contract, action: str, request: Optional[Request] = None, detail: str = "") -> None:
    entry: dict[str, Any] = {"at": datetime.utcnow().isoformat(), "action": action}
    if request is not None:
        entry["ip"] = _client_ip(request)
        entry["user_agent"] = (request.headers.get("user-agent") or "")[:300]
    if detail:
        entry["detail"] = detail
    contract.audit = [*(contract.audit or []), entry]  # reasignar para que SQLAlchemy detecte el cambio


def _get_settings_row(db: Session) -> ContractSettings:
    row = db.get(ContractSettings, 1)
    if not row:
        row = ContractSettings(id=1, owner_name="ECA MID")
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def _public_site_url(db: Session) -> str:
    site = db.get(SiteConfig, 1)
    url = (site.public_site_url if site and site.public_site_url else get_settings().app_url) or ""
    return url.rstrip("/")


def _sign_url(db: Session, contract: Contract, base_url: Optional[str] = None) -> str:
    base = (base_url or _public_site_url(db)).rstrip("/")
    return f"{base}/firmar/{contract.token}"


def _get_contract(db: Session, contract_id: int) -> Contract:
    contract = db.get(Contract, contract_id)
    if not contract:
        raise HTTPException(status_code=404, detail="Contrato no encontrado")
    return contract


def _by_token(db: Session, token: str) -> Contract:
    contract = db.query(Contract).filter(Contract.token == token).first()
    if not contract or contract.status == "draft":
        raise HTTPException(status_code=404, detail="Este enlace no es válido")
    return contract


def _safe_filename(title: str, suffix: str) -> str:
    base = re.sub(r"[^A-Za-z0-9áéíóúÁÉÍÓÚñÑ _-]+", "", title).strip() or "contrato"
    return f"{base[:80]}{suffix}.pdf"


def _contract_out(c: Contract, db: Session) -> dict[str, Any]:
    return {
        "id": c.id,
        "title": c.title,
        "status": c.status,
        "signer_name": c.signer_name,
        "signer_email": c.signer_email,
        "message": c.message,
        "original_filename": c.original_filename,
        "original_sha256": c.original_sha256,
        "signed_sha256": c.signed_sha256,
        "page_count": c.page_count,
        "fields": c.fields or [],
        "audit": c.audit or [],
        "signer_ip": c.signer_ip,
        "created_at": c.created_at,
        "sent_at": c.sent_at,
        "viewed_at": c.viewed_at,
        "signed_at": c.signed_at,
        "sign_url": _sign_url(db, c) if c.status != "draft" else None,
    }


# ───────────────────────── schemas ─────────────────────────


class FieldIn(BaseModel):
    id: str = Field(..., max_length=64)
    type: Literal["signature", "name", "date", "owner_signature", "owner_name", "owner_date"]
    page: int = Field(..., ge=1)
    x: float = Field(..., ge=0, le=1)
    y: float = Field(..., ge=0, le=1)
    w: float = Field(..., gt=0, le=1)
    h: float = Field(..., gt=0, le=1)


class ContractUpdate(BaseModel):
    title: Optional[str] = Field(None, max_length=255)
    signer_name: Optional[str] = Field(None, max_length=160)
    signer_email: Optional[str] = Field(None, max_length=255)
    message: Optional[str] = Field(None, max_length=4000)
    fields: Optional[list[FieldIn]] = None

    @field_validator("signer_email")
    @classmethod
    def _email(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not EMAIL_RE.match(v.strip()):
            raise ValueError("Correo inválido")
        return v.strip() if v else v


class SendRequest(BaseModel):
    # Origen del front que envía (p. ej. http://localhost:5173) para armar el enlace en pruebas
    site_url: Optional[str] = Field(None, max_length=255)


class SettingsIn(BaseModel):
    owner_name: str = Field(..., min_length=1, max_length=160)
    notify_email: Optional[str] = Field(None, max_length=255)
    owner_signature: Optional[str] = None  # data URL PNG; "" = borrar

    @field_validator("notify_email")
    @classmethod
    def _email(cls, v: Optional[str]) -> Optional[str]:
        if v and not EMAIL_RE.match(v.strip()):
            raise ValueError("Correo inválido")
        return v.strip() if v else None


class SignRequest(BaseModel):
    signature: str = Field(..., min_length=50, max_length=3_000_000)
    typed_name: str = Field(..., min_length=2, max_length=160)
    accept: bool


# ───────────────────────── admin: ajustes ─────────────────────────


@router.get("/admin/contracts/settings")
def get_contract_settings(db: Session = Depends(get_db), _: str = Depends(require_admin)):
    row = _get_settings_row(db)
    s = get_settings()
    return {
        "owner_name": row.owner_name,
        "notify_email": row.notify_email,
        "owner_signature": row.owner_signature,
        "email_configured": bool(s.resend_api_key),
        "email_from": s.resend_from,
    }


@router.put("/admin/contracts/settings")
def update_contract_settings(
    payload: SettingsIn, db: Session = Depends(get_db), _: str = Depends(require_admin)
):
    row = _get_settings_row(db)
    row.owner_name = payload.owner_name.strip()
    row.notify_email = payload.notify_email
    if payload.owner_signature is not None:
        if payload.owner_signature == "":
            row.owner_signature = None
        else:
            try:
                cpdf.decode_png_data_url(payload.owner_signature)
            except Exception as exc:
                raise HTTPException(status_code=400, detail=f"Firma inválida: {exc}") from exc
            row.owner_signature = payload.owner_signature
    db.commit()
    return get_contract_settings(db)


# ───────────────────────── admin: contratos ─────────────────────────


@router.get("/admin/contracts")
def list_contracts(db: Session = Depends(get_db), _: str = Depends(require_admin)):
    items = db.query(Contract).order_by(Contract.created_at.desc()).limit(500).all()
    return [
        {
            "id": c.id,
            "title": c.title,
            "status": c.status,
            "signer_name": c.signer_name,
            "signer_email": c.signer_email,
            "created_at": c.created_at,
            "sent_at": c.sent_at,
            "viewed_at": c.viewed_at,
            "signed_at": c.signed_at,
        }
        for c in items
    ]


@router.post("/admin/contracts")
async def create_contract(
    request: Request,
    file: UploadFile = File(...),
    title: str = Form(...),
    signer_name: str = Form(...),
    signer_email: str = Form(...),
    message: str = Form(""),
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    settings = get_settings()
    if not EMAIL_RE.match(signer_email.strip()):
        raise HTTPException(status_code=400, detail="Correo del firmante inválido")
    data = await file.read()
    if not data.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="El archivo debe ser un PDF")
    if len(data) > settings.max_contract_size_mb * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"Máximo {settings.max_contract_size_mb} MB")
    try:
        pages = cpdf.count_pages(data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail="No se pudo leer el PDF") from exc

    contract = Contract(
        title=title.strip()[:255] or "Contrato",
        token=secrets.token_urlsafe(32),
        status="draft",
        signer_name=signer_name.strip()[:160],
        signer_email=signer_email.strip()[:255],
        message=(message or "").strip()[:4000] or None,
        original_filename=(file.filename or "contrato.pdf")[:255],
        original_path=_write_file(data, ".pdf"),
        original_sha256=cpdf.sha256_bytes(data),
        page_count=pages,
        fields=[],
        audit=[],
    )
    _audit(contract, "created", request)
    db.add(contract)
    db.commit()
    db.refresh(contract)
    return _contract_out(contract, db)


@router.get("/admin/contracts/{contract_id}")
def get_contract(contract_id: int, db: Session = Depends(get_db), _: str = Depends(require_admin)):
    return _contract_out(_get_contract(db, contract_id), db)


@router.put("/admin/contracts/{contract_id}")
def update_contract(
    contract_id: int,
    payload: ContractUpdate,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    contract = _get_contract(db, contract_id)
    if contract.status not in ("draft",):
        raise HTTPException(status_code=409, detail="Solo se pueden editar contratos en borrador")
    if payload.title is not None:
        contract.title = payload.title.strip() or contract.title
    if payload.signer_name is not None:
        contract.signer_name = payload.signer_name.strip() or contract.signer_name
    if payload.signer_email is not None:
        contract.signer_email = payload.signer_email
    if payload.message is not None:
        contract.message = payload.message.strip() or None
    if payload.fields is not None:
        fields = []
        for f in payload.fields:
            if f.page > contract.page_count:
                raise HTTPException(status_code=400, detail="Campo en una página que no existe")
            fields.append(f.model_dump())
        contract.fields = fields
    db.commit()
    db.refresh(contract)
    return _contract_out(contract, db)


def _send_invite(db: Session, contract: Contract, sign_url: str) -> None:
    owner = _get_settings_row(db)
    intro = (
        f"<p>Hola {html.escape(contract.signer_name)},</p>"
        f"<p><strong>{html.escape(owner.owner_name)}</strong> te envió el documento "
        f"<strong>{html.escape(contract.title)}</strong> para que lo revises y lo firmes.</p>"
    )
    if contract.message:
        intro += (
            '<p style="background:#F5F5F5;padding:12px 14px;border-left:3px solid #C1121F">'
            f"{html.escape(contract.message).replace(chr(10), '<br>')}</p>"
        )
    intro += "<p>Puedes firmarlo desde tu celular o computadora, sin crear cuenta.</p>"
    send_email(
        to=[contract.signer_email],
        subject=f"Firma pendiente: {contract.title}",
        html_body=email_layout(
            heading="Tienes un documento por firmar",
            body_html=intro,
            button_url=sign_url,
            button_label="Revisar y firmar",
            footer="Este enlace es personal; no lo compartas. Si no esperabas este correo, ignóralo.",
        ),
        reply_to=owner.notify_email or None,
    )


@router.post("/admin/contracts/{contract_id}/send")
def send_contract(
    contract_id: int,
    request: Request,
    payload: Optional[SendRequest] = None,
    db: Session = Depends(get_db),
    _: str = Depends(require_admin),
):
    contract = _get_contract(db, contract_id)
    site_url = payload.site_url if payload and payload.site_url else None
    if site_url and not re.match(r"^https?://[^\s/]+$", site_url.rstrip("/")):
        site_url = None
    if contract.status in ("signed", "cancelled"):
        raise HTTPException(status_code=409, detail="Este contrato ya no se puede enviar")
    fields = contract.fields or []
    if not any(f.get("type") == "signature" for f in fields):
        raise HTTPException(status_code=400, detail="Agrega al menos un campo de firma del cliente")
    owner = _get_settings_row(db)
    if any(f.get("type") == "owner_signature" for f in fields) and not owner.owner_signature:
        raise HTTPException(
            status_code=400, detail="Colocaste tu firma pero aún no la guardas en Contratos → Mi firma"
        )

    sign_url = _sign_url(db, contract, site_url)
    try:
        _send_invite(db, contract, sign_url)
    except EmailError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    first = contract.status == "draft"
    if first:
        contract.status = "sent"
        contract.sent_at = datetime.utcnow()
    _audit(contract, "sent" if first else "resent", request, detail=contract.signer_email)
    db.commit()
    db.refresh(contract)
    return _contract_out(contract, db)


@router.post("/admin/contracts/{contract_id}/cancel")
def cancel_contract(
    contract_id: int, request: Request, db: Session = Depends(get_db), _: str = Depends(require_admin)
):
    contract = _get_contract(db, contract_id)
    if contract.status == "signed":
        raise HTTPException(status_code=409, detail="Un contrato firmado no se puede cancelar")
    contract.status = "cancelled"
    _audit(contract, "cancelled", request)
    db.commit()
    return _contract_out(contract, db)


@router.delete("/admin/contracts/{contract_id}")
def delete_contract(contract_id: int, db: Session = Depends(get_db), _: str = Depends(require_admin)):
    contract = _get_contract(db, contract_id)
    if contract.status == "signed":
        raise HTTPException(
            status_code=409, detail="Los contratos firmados no se borran (son tu respaldo legal)"
        )
    for rel in (contract.original_path, contract.signed_path):
        if rel:
            try:
                (_storage_dir() / rel).unlink(missing_ok=True)
            except OSError:
                pass
    db.delete(contract)
    db.commit()
    return {"success": True}


@router.get("/admin/contracts/{contract_id}/original.pdf")
def admin_original_pdf(contract_id: int, db: Session = Depends(get_db), _: str = Depends(require_admin)):
    contract = _get_contract(db, contract_id)
    return Response(_read_file(contract.original_path), media_type="application/pdf")


@router.get("/admin/contracts/{contract_id}/signed.pdf")
def admin_signed_pdf(contract_id: int, db: Session = Depends(get_db), _: str = Depends(require_admin)):
    contract = _get_contract(db, contract_id)
    if not contract.signed_path:
        raise HTTPException(status_code=404, detail="Aún no está firmado")
    return Response(
        _read_file(contract.signed_path),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{_safe_filename(contract.title, " - firmado")}"'
        },
    )


# ───────────────────────── público: firmar ─────────────────────────


@router.get("/contracts/sign/{token}")
def public_contract(token: str, request: Request, db: Session = Depends(get_db)):
    contract = _by_token(db, token)
    owner = _get_settings_row(db)
    if contract.status == "sent":
        contract.status = "viewed"
        contract.viewed_at = datetime.utcnow()
        _audit(contract, "viewed", request)
        db.commit()
    elif contract.status == "viewed":
        pass
    return {
        "title": contract.title,
        "status": contract.status,
        "signer_name": contract.signer_name,
        "owner_name": owner.owner_name,
        "message": contract.message,
        "page_count": contract.page_count,
        "fields": contract.fields or [],
        "owner_signature": owner.owner_signature,
        "today": cpdf.fmt_date(datetime.utcnow()),
        "signed_at": contract.signed_at,
    }


@router.get("/contracts/sign/{token}/document.pdf")
def public_contract_pdf(token: str, db: Session = Depends(get_db)):
    contract = _by_token(db, token)
    if contract.status == "cancelled":
        raise HTTPException(status_code=410, detail="Este contrato fue cancelado")
    if contract.status == "signed" and contract.signed_path:
        return Response(
            _read_file(contract.signed_path),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{_safe_filename(contract.title, " - firmado")}"'
            },
        )
    return Response(
        _read_file(contract.original_path),
        media_type="application/pdf",
        headers={"Cache-Control": "no-store"},
    )


@router.post("/contracts/sign/{token}")
def public_sign(token: str, payload: SignRequest, request: Request, db: Session = Depends(get_db)):
    contract = _by_token(db, token)
    if contract.status == "signed":
        raise HTTPException(status_code=409, detail="Este contrato ya fue firmado")
    if contract.status == "cancelled":
        raise HTTPException(status_code=410, detail="Este contrato fue cancelado")
    if not payload.accept:
        raise HTTPException(status_code=400, detail="Debes aceptar firmar electrónicamente")
    try:
        signature_png = cpdf.decode_png_data_url(payload.signature)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Firma inválida: {exc}") from exc

    owner = _get_settings_row(db)
    owner_sig = None
    if owner.owner_signature:
        owner_sig = cpdf.decode_png_data_url(owner.owner_signature)

    original = _read_file(contract.original_path)
    if cpdf.sha256_bytes(original) != contract.original_sha256:
        log.error("Contrato %s: el PDF original no coincide con su huella", contract.id)
        raise HTTPException(status_code=500, detail="Error de integridad del documento")

    now = datetime.utcnow()
    ip = _client_ip(request)
    ua = (request.headers.get("user-agent") or "")[:500]
    typed_name = payload.typed_name.strip()

    contract.signer_typed_name = typed_name
    contract.signer_ip = ip
    contract.signer_user_agent = ua
    _audit(contract, "signed", request, detail=f"Firmó como “{typed_name}”")

    today = cpdf.fmt_date(now)
    audit_page = cpdf.build_audit_page(
        contract_id=contract.id,
        title=contract.title,
        original_filename=contract.original_filename,
        original_sha256=contract.original_sha256,
        page_count=contract.page_count,
        signer_name=contract.signer_name,
        signer_typed_name=typed_name,
        signer_email=contract.signer_email,
        signer_ip=ip,
        signer_user_agent=ua,
        owner_name=owner.owner_name,
        signature_png=signature_png,
        audit=contract.audit or [],
    )
    signed = cpdf.build_signed_pdf(
        original=original,
        fields=contract.fields or [],
        values={
            "title": contract.title,
            "signature": signature_png,
            "name": typed_name,
            "date": today,
            "owner_signature": owner_sig,
            "owner_name": owner.owner_name,
            "owner_date": today,
        },
        audit_page=audit_page,
    )
    contract.signed_path = _write_file(signed, "-firmado.pdf")
    contract.signed_sha256 = cpdf.sha256_bytes(signed)
    contract.signed_at = now
    contract.status = "signed"
    _audit(contract, "completed", detail=f"SHA-256 final {contract.signed_sha256[:16]}…")
    db.commit()

    # Correos con el PDF firmado (si fallan, la firma ya quedó guardada)
    filename = _safe_filename(contract.title, " - firmado")
    footer = f"Huella SHA-256 del documento firmado: {contract.signed_sha256}"
    try:
        send_email(
            to=[contract.signer_email],
            subject=f"Documento firmado: {contract.title}",
            html_body=email_layout(
                heading="¡Listo! Tu documento quedó firmado",
                body_html=(
                    f"<p>Hola {html.escape(contract.signer_name)}, adjuntamos tu copia de "
                    f"<strong>{html.escape(contract.title)}</strong> firmada.</p>"
                    f"<p>Gracias por confiar en {html.escape(owner.owner_name)}.</p>"
                ),
                footer=footer,
            ),
            reply_to=owner.notify_email or None,
            attachments=[(filename, signed)],
        )
    except EmailError as exc:
        log.error("Contrato %s: no se envió copia al firmante: %s", contract.id, exc)
    if owner.notify_email:
        try:
            send_email(
                to=[owner.notify_email],
                subject=f"✅ Firmado: {contract.title} — {contract.signer_name}",
                html_body=email_layout(
                    heading="Un cliente firmó tu contrato",
                    body_html=(
                        f"<p><strong>{html.escape(contract.signer_name)}</strong> "
                        f"({html.escape(contract.signer_email)}) firmó "
                        f"<strong>{html.escape(contract.title)}</strong> el {cpdf.fmt_dt(now)}.</p>"
                        "<p>Adjuntamos el PDF firmado con su hoja de auditoría. También está en el "
                        "administrador → Contratos.</p>"
                    ),
                    footer=footer,
                ),
                attachments=[(filename, signed)],
            )
        except EmailError as exc:
            log.error("Contrato %s: no se envió aviso al dueño: %s", contract.id, exc)

    return {"success": True, "status": "signed", "signed_at": now}
