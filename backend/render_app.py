"""Render entry point. Keep local development on backend.main:app."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from fastapi.responses import FileResponse
from starlette.staticfiles import StaticFiles
from mcp.server.transport_security import TransportSecuritySettings

base = (os.getenv("PUBLIC_BASE_URL") or os.getenv("RENDER_EXTERNAL_URL") or "").rstrip("/")
if not base.startswith("https://") or not urlsplit(base).hostname or urlsplit(base).path:
    raise RuntimeError("Set PUBLIC_BASE_URL to the HTTPS origin without a path")
if len(os.getenv("JWT_SECRET", "")) < 32:
    raise RuntimeError("Configure a fresh JWT_SECRET with at least 32 random characters")
os.environ["PUBLIC_BASE_URL"] = base

from backend.mcp_server import mcp

mcp.settings.transport_security = TransportSecuritySettings(
    enable_dns_rebinding_protection=True,
    allowed_hosts=[urlsplit(base).netloc, urlsplit(base).hostname + ":443"],
    allowed_origins=[base],
)

from backend.main import app

dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if not (dist / "index.html").is_file():
    raise RuntimeError("Build frontend first")

# The existing MCP mount catches all unmatched paths. Insert UI routes first.
from starlette.routing import Mount, Route


async def homepage(request):
    return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})


app.router.routes[:0] = [
    Route("/", homepage, methods=["GET"]),
    Mount("/assets", app=StaticFiles(directory=dist / "assets"), name="assets"),
]
