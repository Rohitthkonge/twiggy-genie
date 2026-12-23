
import jwt

from mcp.server.auth.provider import TokenVerifier, AccessToken

from backend.auth import SECRET, ALGORITHM
from backend.database import SessionLocal
from backend.models import User


class TwiggyTokenVerifier(TokenVerifier):

    async def verify_token(self, token: str) -> AccessToken | None:

        try:
            payload = jwt.decode(
                token,
                SECRET,
                algorithms=[ALGORITHM],
                options={"require": ["sub", "exp"]}
            )

            user_id = payload["sub"]

            with SessionLocal() as db:
                user = db.get(User, user_id)

                if not user:
                    return None

            return AccessToken(
                token=token,
                client_id=user_id,
                scopes=["twiggy"],
                expires_at=int(payload["exp"])
            )

        except jwt.InvalidTokenError:
            return None
