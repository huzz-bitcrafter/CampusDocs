"""API v1 router aggregation."""

from fastapi import APIRouter

from app.api.v1 import auth, chat, documents, files, flashcards, health, home, media, notes, quizzes, sources, spaces, workspaces

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(spaces.router)
api_v1_router.include_router(files.router)
api_v1_router.include_router(home.router)
api_v1_router.include_router(workspaces.router)
api_v1_router.include_router(documents.router)
api_v1_router.include_router(sources.router)
api_v1_router.include_router(chat.router)
api_v1_router.include_router(notes.router)
api_v1_router.include_router(flashcards.router)
api_v1_router.include_router(quizzes.router)
api_v1_router.include_router(media.router)
