import hmac
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.routes.resume import router as resume_router

load_dotenv()

app = FastAPI(
    title="TalentIQ Internal ML Service",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
)

INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "").strip()
APP_ENV = os.getenv("APP_ENV", "development").strip().lower()


@app.middleware("http")
async def verify_internal_key(request, call_next):
    if request.url.path == "/health":
        return await call_next(request)

    if not INTERNAL_API_KEY:
        if APP_ENV == "production":
            return JSONResponse(
                status_code=503,
                content={"detail": "Internal API key not configured"},
            )
        return await call_next(request)

    provided = request.headers.get("X-Internal-API-Key", "")
    if not hmac.compare_digest(provided, INTERNAL_API_KEY):
        return JSONResponse(
            status_code=401,
            content={"detail": "Unauthorized internal request"},
        )

    return await call_next(request)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "talentiq-ml-service"}


app.include_router(resume_router)
