from __future__ import annotations

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from private_ai_gallery_api.models.similar_group import SimilarGroup


class SimilarGroupRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list(self) -> list[SimilarGroup]:
        statement = select(SimilarGroup).order_by(SimilarGroup.max_score.desc())
        return list(self.db.scalars(statement).all())

    def get(self, group_id: str) -> SimilarGroup | None:
        return self.db.get(SimilarGroup, group_id)

    def add(self, group: SimilarGroup) -> SimilarGroup:
        self.db.add(group)
        self.db.commit()
        self.db.refresh(group)
        return group

    def bulk_add(self, groups: list[SimilarGroup]) -> list[SimilarGroup]:
        self.db.add_all(groups)
        self.db.commit()
        for group in groups:
            self.db.refresh(group)
        return groups

    def delete(self, group_id: str) -> bool:
        group = self.get(group_id)
        if not group:
            return False
        self.db.delete(group)
        self.db.commit()
        return True

    def clear(self) -> int:
        count = len(self.list())
        self.db.execute(delete(SimilarGroup))
        self.db.commit()
        return count
