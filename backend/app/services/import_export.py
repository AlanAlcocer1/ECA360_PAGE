from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from sqlalchemy.orm import Session, joinedload

from app.models import Comment, Event, EventBlock, MediaFile
from app.services import site as site_service

EXPORT_VERSION = 1

SITE_CONFIG_FIELDS = (
    "site_name",
    "logo_url",
    "favicon_url",
    "hero_eyebrow",
    "hero_title",
    "hero_subtitle",
    "footer_text",
    "color_brand",
    "color_brand_dark",
    "color_ink",
    "color_surface",
    "seo_title",
    "seo_description",
    "public_site_url",
)


def _iso(value: Optional[datetime]) -> Optional[str]:
    if value is None:
        return None
    return value.isoformat()


def _parse_dt(value: Any) -> Optional[datetime]:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value
    if isinstance(value, (int, float)):
        return datetime.utcfromtimestamp(value)
    text = str(value).strip()
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        return datetime.fromisoformat(text)
    except ValueError:
        return None


def build_export_payload(db: Session) -> dict[str, Any]:
    config = site_service.get_or_create_config(db)
    site_config = {field: getattr(config, field) for field in SITE_CONFIG_FIELDS}

    media_rows = db.query(MediaFile).order_by(MediaFile.id.asc()).all()
    media_files = []
    for row in media_rows:
        media_files.append(
            {
                "filename": row.filename,
                "original_name": row.original_name,
                "media_type": row.media_type,
                "mime_type": row.mime_type,
                "url": row.url,
                "thumbnail_url": row.thumbnail_url,
                "size_bytes": row.size_bytes or 0,
                "width": row.width,
                "height": row.height,
                "duration": row.duration,
                "created_at": _iso(row.created_at),
            }
        )

    events = (
        db.query(Event)
        .options(joinedload(Event.blocks), joinedload(Event.comments))
        .order_by(Event.id.asc())
        .all()
    )
    events_out = []
    for event in events:
        blocks = sorted(event.blocks, key=lambda b: (b.position, b.id))
        comments = sorted(event.comments, key=lambda c: (c.created_at or datetime.min, c.id))
        events_out.append(
            {
                "title": event.title,
                "slug": event.slug,
                "excerpt": event.excerpt,
                "cover_image": event.cover_image,
                "event_date": _iso(event.event_date),
                "location": event.location,
                "template": event.template,
                "status": event.status,
                "seo_title": event.seo_title,
                "seo_description": event.seo_description,
                "og_image": event.og_image,
                "year": event.year,
                "created_at": _iso(event.created_at),
                "updated_at": _iso(event.updated_at),
                "blocks": [
                    {
                        "type": b.type,
                        "position": b.position,
                        "content": dict(b.content or {}),
                        "settings": dict(b.settings or {}),
                        "created_at": _iso(b.created_at),
                    }
                    for b in blocks
                ],
                "comments": [
                    {
                        "name": c.name,
                        "content": c.content,
                        "rating": c.rating if c.rating is not None else 5,
                        "approved": bool(c.approved),
                        "created_at": _iso(c.created_at),
                    }
                    for c in comments
                ],
            }
        )

    return {
        "version": EXPORT_VERSION,
        "exported_at": datetime.utcnow().isoformat() + "Z",
        "site_config": site_config,
        "media_files": media_files,
        "events": events_out,
    }


def import_payload(db: Session, payload: dict[str, Any], *, mode: str = "merge") -> dict[str, Any]:
    if mode != "merge":
        raise ValueError(f"Modo de importación no soportado: {mode}")

    version = payload.get("version")
    if version != EXPORT_VERSION:
        raise ValueError(f"Versión de export no soportada: {version!r} (esperada {EXPORT_VERSION})")

    summary: dict[str, Any] = {
        "created": 0,
        "updated": 0,
        "media_upserted": 0,
        "comments": 0,
        "site_config_updated": False,
        "errors": [],
    }

    # --- site_config ---
    site_data = payload.get("site_config")
    if isinstance(site_data, dict) and site_data:
        try:
            row = site_service.get_or_create_config(db)
            for field in SITE_CONFIG_FIELDS:
                if field in site_data:
                    setattr(row, field, site_data[field])
            row.updated_at = datetime.utcnow()
            summary["site_config_updated"] = True
        except Exception as exc:  # noqa: BLE001
            summary["errors"].append(f"site_config: {exc}")

    # --- media_files (upsert by url) ---
    media_list = payload.get("media_files") or []
    if not isinstance(media_list, list):
        summary["errors"].append("media_files debe ser una lista")
        media_list = []

    for i, item in enumerate(media_list):
        if not isinstance(item, dict):
            summary["errors"].append(f"media_files[{i}]: entrada inválida")
            continue
        url = (item.get("url") or "").strip()
        if not url:
            summary["errors"].append(f"media_files[{i}]: falta url")
            continue
        try:
            row = db.query(MediaFile).filter(MediaFile.url == url).first()
            created_at = _parse_dt(item.get("created_at")) or datetime.utcnow()
            fields = {
                "filename": item.get("filename") or url.rsplit("/", 1)[-1] or "file",
                "original_name": item.get("original_name") or item.get("filename") or "file",
                "media_type": item.get("media_type") or "image",
                "mime_type": item.get("mime_type") or "application/octet-stream",
                "url": url,
                "thumbnail_url": item.get("thumbnail_url"),
                "size_bytes": int(item.get("size_bytes") or 0),
                "width": item.get("width"),
                "height": item.get("height"),
                "duration": item.get("duration"),
            }
            if row:
                for key, value in fields.items():
                    setattr(row, key, value)
            else:
                row = MediaFile(**fields, created_at=created_at)
                db.add(row)
            summary["media_upserted"] += 1
        except Exception as exc:  # noqa: BLE001
            summary["errors"].append(f"media_files[{i}] ({url}): {exc}")

    db.flush()

    # --- events (upsert by slug) ---
    events_list = payload.get("events") or []
    if not isinstance(events_list, list):
        summary["errors"].append("events debe ser una lista")
        events_list = []

    for i, item in enumerate(events_list):
        if not isinstance(item, dict):
            summary["errors"].append(f"events[{i}]: entrada inválida")
            continue
        slug = (item.get("slug") or "").strip()
        title = (item.get("title") or "").strip()
        if not slug or not title:
            summary["errors"].append(f"events[{i}]: faltan slug o title")
            continue
        try:
            event = db.query(Event).filter(Event.slug == slug).first()
            event_date = _parse_dt(item.get("event_date"))
            created_at = _parse_dt(item.get("created_at")) or datetime.utcnow()
            updated_at = _parse_dt(item.get("updated_at")) or datetime.utcnow()
            year = item.get("year")
            if year is None and event_date:
                year = event_date.year

            event_fields = {
                "title": title,
                "slug": slug,
                "excerpt": item.get("excerpt"),
                "cover_image": item.get("cover_image"),
                "event_date": event_date,
                "location": item.get("location"),
                "template": item.get("template"),
                "status": item.get("status") or "draft",
                "seo_title": item.get("seo_title") or title,
                "seo_description": item.get("seo_description"),
                "og_image": item.get("og_image") or item.get("cover_image"),
                "year": year,
            }

            is_new = event is None
            if is_new:
                event = Event(**event_fields, created_at=created_at, updated_at=updated_at)
                db.add(event)
                db.flush()
                summary["created"] += 1
            else:
                for key, value in event_fields.items():
                    setattr(event, key, value)
                event.updated_at = updated_at
                summary["updated"] += 1
                db.query(EventBlock).filter(EventBlock.event_id == event.id).delete()
                db.query(Comment).filter(Comment.event_id == event.id).delete()
                db.flush()

            blocks = item.get("blocks") or []
            if not isinstance(blocks, list):
                summary["errors"].append(f"events[{i}] ({slug}): blocks inválido")
                blocks = []
            for bi, b in enumerate(blocks):
                if not isinstance(b, dict) or not b.get("type"):
                    summary["errors"].append(f"events[{i}].blocks[{bi}]: inválido")
                    continue
                db.add(
                    EventBlock(
                        event_id=event.id,
                        type=b["type"],
                        position=int(b.get("position", bi)),
                        content=b.get("content") or {},
                        settings=b.get("settings") or {},
                        created_at=_parse_dt(b.get("created_at")) or datetime.utcnow(),
                    )
                )

            comments = item.get("comments") or []
            if not isinstance(comments, list):
                summary["errors"].append(f"events[{i}] ({slug}): comments inválido")
                comments = []
            for ci, c in enumerate(comments):
                if not isinstance(c, dict) or not c.get("name") or not c.get("content"):
                    summary["errors"].append(f"events[{i}].comments[{ci}]: inválido")
                    continue
                rating = c.get("rating", 5)
                try:
                    rating = int(rating)
                except (TypeError, ValueError):
                    rating = 5
                rating = max(1, min(5, rating))
                db.add(
                    Comment(
                        event_id=event.id,
                        name=str(c["name"])[:120],
                        content=str(c["content"]),
                        rating=rating,
                        approved=bool(c.get("approved", True)),
                        created_at=_parse_dt(c.get("created_at")) or datetime.utcnow(),
                    )
                )
                summary["comments"] += 1
        except Exception as exc:  # noqa: BLE001
            summary["errors"].append(f"events[{i}] ({slug}): {exc}")

    db.commit()
    return summary
