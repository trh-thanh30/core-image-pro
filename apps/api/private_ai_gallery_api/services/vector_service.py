from __future__ import annotations

import numpy as np


def normalize(vector: np.ndarray) -> list[float]:
    norm = float(np.linalg.norm(vector))
    if norm == 0:
        return vector.astype(float).tolist()
    return (vector / norm).astype(float).tolist()


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0

    vector_a = np.array(a, dtype=np.float32)
    vector_b = np.array(b, dtype=np.float32)
    denominator = float(np.linalg.norm(vector_a) * np.linalg.norm(vector_b))
    if denominator == 0:
        return 0.0
    return float(np.dot(vector_a, vector_b) / denominator)
