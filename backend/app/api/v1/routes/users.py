from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, File, Query, Response, UploadFile, status

from app.api.cookies import clear_auth_cookies
from app.api.deps import AdminUser, CurrentUser, DbSession, OrgOwner, UserServiceDep
from app.schemas.cso_profile import (
    CsoProfileDocumentExtractResponse,
    CsoProfileTextExtractRequest,
)
from app.schemas.user import (
    PasswordChangeRequest,
    UserCreate,
    UserMeUpdate,
    UserPublic,
    UserUpdate,
)
from app.services.cso_document import (
    extract_cso_profile_from_document,
    extract_cso_profile_from_text,
)

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserPublic)
async def read_me(current_user: CurrentUser) -> UserPublic:
    return UserPublic.model_validate(current_user)


@router.post(
    "/me/organization-profile/from-document",
    response_model=CsoProfileDocumentExtractResponse,
)
async def extract_organization_profile_from_document(
    current_user: OrgOwner,
    session: DbSession,
    file: UploadFile = File(...),
) -> CsoProfileDocumentExtractResponse:
    raw = await file.read()
    payload = await extract_cso_profile_from_document(
        user=current_user,
        filename=file.filename or "document",
        data=raw,
        session=session,
    )
    return CsoProfileDocumentExtractResponse.model_validate(payload)


@router.post(
    "/me/organization-profile/from-text",
    response_model=CsoProfileDocumentExtractResponse,
)
async def extract_organization_profile_from_text(
    body: CsoProfileTextExtractRequest,
    current_user: OrgOwner,
    session: DbSession,
) -> CsoProfileDocumentExtractResponse:
    payload = await extract_cso_profile_from_text(
        user=current_user,
        text=body.text,
        session=session,
        source_label="pasted-text",
    )
    return CsoProfileDocumentExtractResponse.model_validate(payload)


@router.patch("/me", response_model=UserPublic)
async def update_me(
    body: UserMeUpdate,
    current_user: CurrentUser,
    users: UserServiceDep,
) -> UserPublic:
    user = await users.update_me(current_user, body)
    return UserPublic.model_validate(user)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_my_password(
    body: PasswordChangeRequest,
    current_user: CurrentUser,
    users: UserServiceDep,
) -> Response:
    await users.change_password(current_user, body)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_me(
    response: Response,
    current_user: CurrentUser,
    users: UserServiceDep,
) -> Response:
    await users.delete_me(current_user)
    clear_auth_cookies(response)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("", response_model=list[UserPublic])
async def list_users(
    _: AdminUser,
    users: UserServiceDep,
    skip: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[UserPublic]:
    rows = await users.list_users(skip=skip, limit=limit)
    return [UserPublic.model_validate(u) for u in rows]


@router.post("", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: UserCreate,
    _: AdminUser,
    users: UserServiceDep,
) -> UserPublic:
    user = await users.create(body)
    return UserPublic.model_validate(user)


@router.get("/{user_id}", response_model=UserPublic)
async def get_user(
    user_id: UUID,
    _: AdminUser,
    users: UserServiceDep,
) -> UserPublic:
    user = await users.get(user_id)
    return UserPublic.model_validate(user)


@router.patch("/{user_id}", response_model=UserPublic)
async def update_user(
    user_id: UUID,
    body: UserUpdate,
    _: AdminUser,
    users: UserServiceDep,
) -> UserPublic:
    user = await users.update(user_id, body)
    return UserPublic.model_validate(user)
