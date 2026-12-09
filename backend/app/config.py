from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "sqlite:///./eca360.db"
    admin_password: str = "eca360admin"
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "https://eca360-page.pages.dev,"
        "https://eca360.com.mx,https://www.eca360.com.mx"
    )
    upload_dir: str = "uploads"
    max_image_size_mb: int = 10
    max_video_size_mb: int = 200
    webp_quality: int = 85
    app_name: str = "ECA360 Eventos"
    app_url: str = "http://localhost:5173"
    api_url: str = "http://localhost:8000"

    # Storage: local (disco /uploads) | r2 (Cloudflare R2)
    storage_backend: str = "local"
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket: str = "eca360-media"
    r2_endpoint: str = ""
    r2_public_base_url: str = ""

    # Contratos / firma electrónica
    # PDFs privados: NUNCA en /uploads (es público) ni en R2 público.
    # Vacío → carpeta "contracts" junto a UPLOAD_DIR (en Docker: /data/contracts).
    contracts_dir: str = ""
    max_contract_size_mb: int = 25
    contracts_timezone: str = "America/Merida"
    # Resend (https://resend.com). Sin API key los correos no salen (se registra en log).
    resend_api_key: str = ""
    # Mientras el dominio no esté verificado en Resend, solo funciona onboarding@resend.dev
    # y únicamente hacia el correo dueño de la cuenta de Resend.
    resend_from: str = "ECA MID <onboarding@resend.dev>"

    @property
    def contracts_path(self) -> str:
        from pathlib import Path

        if self.contracts_dir:
            return self.contracts_dir
        return str(Path(self.upload_dir).resolve().parent / "contracts")

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return origins or ["*"]

    @property
    def cors_allow_all(self) -> bool:
        return "*" in self.cors_origin_list

    @property
    def r2_configured(self) -> bool:
        return bool(
            self.storage_backend == "r2"
            and self.r2_access_key_id
            and self.r2_secret_access_key
            and self.r2_endpoint
            and self.r2_public_base_url
            and self.r2_bucket
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()

