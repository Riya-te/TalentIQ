import hmac
import os
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.routes.resume import router as resume_router

load_dotenv()

# Cap raw HTTP body size before JSON parsing (~14.5 MB covers 10 MB Base64 PDF + JSON envelope)
MAX_REQUEST_BODY_BYTES = int(os.getenv("MAX_REQUEST_BODY_BYTES", str(15 * 1024 * 1024)))

app = FastAPI(
    title="TalentIQ Internal ML Service",
    version="1.1.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


def _get_app_env() -> str:
    return os.getenv("APP_ENV", "development").strip().lower()


def _get_internal_api_key() -> str:
    return os.getenv("INTERNAL_API_KEY", "").strip()


def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"success": False, "error": {"code": code, "message": message}},
    )


@app.middleware("http")
async def security_and_limits_middleware(request: Request, call_next):
    # Enforce request body size limit before parsing
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_REQUEST_BODY_BYTES:
                return _error_response(413, "PAYLOAD_TOO_LARGE", "Request body exceeds maximum size limit")
        except ValueError:
            return _error_response(400, "INVALID_CONTENT_LENGTH", "Invalid Content-Length header")

    if request.url.path == "/health":
        return await call_next(request)

    app_env = _get_app_env()
    internal_api_key = _get_internal_api_key()

    # Fail closed in ALL non-test environments if INTERNAL_API_KEY is missing
    if not internal_api_key:
        if app_env == "test":
            return await call_next(request)
        return _error_response(
            503,
            "INTERNAL_AUTH_NOT_CONFIGURED",
            "INTERNAL_API_KEY must be configured for non-test environments",
        )

    provided = request.headers.get("X-Internal-API-Key", "")
    if not provided or not hmac.compare_digest(provided, internal_api_key):
        return _error_response(401, "UNAUTHORIZED", "Unauthorized internal request")

    return await call_next(request)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException):
    code_map = {
        400: "BAD_REQUEST",
        401: "UNAUTHORIZED",
        404: "NOT_FOUND",
        413: "PAYLOAD_TOO_LARGE",
        503: "SERVICE_UNAVAILABLE",
    }
    return _error_response(
        exc.status_code,
        code_map.get(exc.status_code, "HTTP_ERROR"),
        str(exc.detail),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, _exc: RequestValidationError):
    return _error_response(422, "VALIDATION_ERROR", "Invalid request payload")


@app.exception_handler(Exception)
async def generic_exception_handler(_request: Request, _exc: Exception):
    return _error_response(500, "INTERNAL_ERROR", "Internal ML service error")


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "talentiq-ml-service"}


app.include_router(resume_router)
