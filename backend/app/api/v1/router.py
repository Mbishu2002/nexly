from fastapi import APIRouter

from app.api.v1.routes import (
    account,
    admin,
    application,
    auth,
    booking,
    classroom,
    content,
    favorites,
    groups,
    learner,
    lessons,
    media,
    onboarding,
    payments,
    quizzes,
    safety,
    statements,
    teacher_portal,
    teachers,
    threads,
    ws,
)

api_router = APIRouter(prefix="/v1")

# Public
api_router.include_router(onboarding.router)
api_router.include_router(auth.router)
api_router.include_router(teachers.router)

# Learner
api_router.include_router(account.router)
api_router.include_router(safety.router)
api_router.include_router(learner.router)
api_router.include_router(lessons.router)
api_router.include_router(threads.router)
api_router.include_router(booking.router)
api_router.include_router(quizzes.router)
api_router.include_router(groups.router)
api_router.include_router(media.router)
api_router.include_router(favorites.router)

# Live messaging over WebSocket.
api_router.include_router(ws.router)

# Shared live session
api_router.include_router(classroom.router)

# Teacher
api_router.include_router(teacher_portal.router)
api_router.include_router(application.router)
api_router.include_router(statements.router)
api_router.include_router(content.router)

# Web-only surface. Kept last and clearly separated: the mobile app must never
# call these, and must never show a price or a link to them.
api_router.include_router(payments.router)

# Admin dashboard (admin/): admins only.
api_router.include_router(admin.router)
