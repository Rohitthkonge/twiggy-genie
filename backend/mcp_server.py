
import os

from backend.mcp_tools import register_tools
from mcp.server.fastmcp import FastMCP
from mcp.server.auth.settings import AuthSettings
from backend.mcp_auth import TwiggyTokenVerifier


BASE_URL = os.getenv(
    "PUBLIC_BASE_URL",
    "http://127.0.0.1:8000"
).rstrip("/")


mcp = FastMCP(
    "Twiggy Genie",
    instructions="Search restaurants and safely order food.",
    stateless_http=True,
    json_response=True,
    token_verifier=TwiggyTokenVerifier(),
    auth=AuthSettings(
        issuer_url=BASE_URL,
        resource_server_url=f"{BASE_URL}/mcp",
        required_scopes=["twiggy"]
    )
)


register_tools(mcp)


if __name__ == "__main__":
    mcp.run(transport="streamable-http")
