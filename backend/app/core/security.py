"""Verifies Supabase-issued access tokens.

Supports both Supabase signing modes:
  * asymmetric signing keys (RS256/ES256), verified against the project's JWKS endpoint
  * the legacy shared HS256 secret (SUPABASE_JWT_SECRET)
Tokens must be unexpired, carry the expected audience and issuer, and have a UUID subject.
"""

import uuid
from dataclasses import dataclass

import jwt
from jwt import PyJWKClient

from app.core.errors import Unauthorized
from app.core.settings import Settings

ASYMMETRIC_ALGS = ["RS256", "ES256", "EdDSA"]


@dataclass(frozen=True)
class TokenUser:
    id: uuid.UUID
    email: str | None
    display_name: str


class TokenVerifier:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._jwks: PyJWKClient | None = (
            PyJWKClient(settings.jwks_url, cache_keys=True, lifespan=3600, timeout=5) if settings.jwks_url else None
        )

    def verify(self, token: str) -> TokenUser:
        if not token or len(token) > 8192:
            raise Unauthorized("Missing or invalid token.")
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError as e:
            raise Unauthorized("Missing or invalid token.") from e

        alg = header.get("alg")
        options = {"require": ["exp", "sub", "aud"]}
        common = {
            "audience": self.settings.jwt_audience,
            "options": options,
            "leeway": 30,
        }
        if self.settings.jwt_issuer:
            common["issuer"] = self.settings.jwt_issuer

        try:
            if alg == "HS256":
                if not self.settings.supabase_jwt_secret:
                    raise Unauthorized("Missing or invalid token.")
                claims = jwt.decode(token, self.settings.supabase_jwt_secret, algorithms=["HS256"], **common)
            elif alg in ASYMMETRIC_ALGS and self._jwks is not None:
                key = self._jwks.get_signing_key_from_jwt(token).key
                claims = jwt.decode(token, key, algorithms=ASYMMETRIC_ALGS, **common)
            else:
                # Never accept "none" or unexpected algorithms.
                raise Unauthorized("Missing or invalid token.")
        except Unauthorized:
            raise
        except jwt.ExpiredSignatureError as e:
            raise Unauthorized("Session expired. Please sign in again.") from e
        except (jwt.PyJWTError, jwt.PyJWKClientError) as e:
            raise Unauthorized("Missing or invalid token.") from e

        if claims.get("role") not in (None, "authenticated"):
            raise Unauthorized("Missing or invalid token.")
        try:
            uid = uuid.UUID(str(claims["sub"]))
        except (ValueError, KeyError) as e:
            raise Unauthorized("Missing or invalid token.") from e

        meta = claims.get("user_metadata") or {}
        name = str(meta.get("display_name") or meta.get("full_name") or "")[:80]
        email = claims.get("email")
        return TokenUser(id=uid, email=str(email)[:320] if email else None, display_name=name)
