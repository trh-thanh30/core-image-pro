import axios from "axios";

// ─── Environment Configuration ──────────────────────────────────
const metaEnv = (import.meta as any).env || {};
const VITE_API_URL = metaEnv.VITE_API_URL;

const BASE_URL = VITE_API_URL 
  ? `${VITE_API_URL}/api` 
  : "/api";

export const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    "ngrok-skip-browser-warning": "true",
  },
});

// Axios response interceptor to format errors identical to old fetch assertOk
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response) {
      let detail = error.response.data?.detail || error.response.statusText;
      if (error.response.data instanceof Blob && error.response.data.type.includes("application/json")) {
        try {
          const payload = JSON.parse(await error.response.data.text());
          detail = payload.detail || detail;
        } catch {
          // Keep the HTTP status text when the blob cannot be parsed as JSON.
        }
      }
      return Promise.reject(new Error(`${error.response.status} ${detail}`));
    }
    return Promise.reject(error);
  }
);

// ─── Types ────────────────────────────────────────────────────

export interface OcrBlock {
  text: string;
  confidence: number;
  box: number[][]; // [[x, y], [x, y], [x, y], [x, y]]
}

export interface ApiImage {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  width: number;
  height: number;
  thumbnailUrl: string;
  status: "ready" | "failed" | "processing" | "pending" | "indexed";
  embeddingReady: boolean;
  ocrText?: string | null;
  ocrConfidence?: number | null;
  ocrBlocks?: OcrBlock[] | null;
  caption?: string | null;
  detailedCaption?: string | null;
  tags?: string[] | null;
  imageType?: string | null;
  dominantColors?: string[] | null;
  indexedAt: number;
  score?: number;
  reason?: "visual" | "metadata" | "ocr" | "caption" | "tag" | "image_type";
}

export interface DuplicateGroupImage {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  width: number;
  height: number;
  thumbnailUrl: string;
  isBestPick: boolean;
}

export interface DuplicateGroup {
  id: string;
  images: DuplicateGroupImage[];
  maxScore: number;
  type: "duplicate" | "very_similar" | "similar";
  bestImageId: string;
  count: number;
  createdAt?: number | null;
}

// ─── Helpers to patch relative thumbnail URLs ─────────────────

function patchImageUrls(image: ApiImage): ApiImage {
  if (VITE_API_URL && image.thumbnailUrl.startsWith("/api")) {
    return {
      ...image,
      thumbnailUrl: `${VITE_API_URL}${image.thumbnailUrl}`,
    };
  }
  return image;
}

function patchImagesUrls(images: ApiImage[]): ApiImage[] {
  return images.map(patchImageUrls);
}

function patchDuplicateGroupUrls(group: DuplicateGroup): DuplicateGroup {
  if (!VITE_API_URL) return group;
  return {
    ...group,
    images: group.images.map((img) => {
      if (img.thumbnailUrl.startsWith("/api")) {
        return {
          ...img,
          thumbnailUrl: `${VITE_API_URL}${img.thumbnailUrl}`,
        };
      }
      return img;
    }),
  };
}

function patchDuplicateGroupsUrls(groups: DuplicateGroup[]): DuplicateGroup[] {
  return groups.map(patchDuplicateGroupUrls);
}

// ─── Images ───────────────────────────────────────────────────

export async function listImages(): Promise<ApiImage[]> {
  const response = await api.get<ApiImage[]>("/images");
  return patchImagesUrls(response.data);
}

export function imageOriginalUrl(imageId: string): string {
  const path = `/api/images/${imageId}/original`;
  return VITE_API_URL ? `${VITE_API_URL}${path}` : path;
}

export async function importImages(files: File[]): Promise<ApiImage[]> {
  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }

  const response = await api.post<ApiImage[]>("/images", formData);
  return patchImagesUrls(response.data);
}

export async function searchImages(query: string): Promise<ApiImage[]> {
  const response = await api.post<ApiImage[]>("/search", { query });
  return patchImagesUrls(response.data);
}

export async function clearImages(): Promise<void> {
  await api.delete("/images");
}

export async function deleteImage(imageId: string): Promise<void> {
  await api.delete(`/images/${imageId}`);
}

export async function reprocessOcr(): Promise<ApiImage[]> {
  const response = await api.post<ApiImage[]>("/images/ocr/reprocess");
  return patchImagesUrls(response.data);
}

export async function reprocessImageOcr(imageId: string): Promise<ApiImage> {
  const response = await api.post<ApiImage>(`/images/${imageId}/ocr/reprocess`);
  return patchImageUrls(response.data);
}

export async function reprocessImageAnalysis(imageId: string): Promise<ApiImage> {
  const response = await api.post<ApiImage>(`/images/${imageId}/reprocess`);
  return patchImageUrls(response.data);
}

export async function reprocessAllImageAnalysis(): Promise<ApiImage[]> {
  const response = await api.post<ApiImage[]>("/images/reprocess");
  return patchImagesUrls(response.data);
}

export async function removeBackground(file: File): Promise<Blob> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.post("/images/remove-background", formData, {
    responseType: "blob",
  });
  return response.data;
}

// ─── Duplicates ───────────────────────────────────────────────

export async function scanDuplicates(threshold = 0.8): Promise<DuplicateGroup[]> {
  const response = await api.post<DuplicateGroup[]>("/duplicates/scan", { threshold });
  return patchDuplicateGroupsUrls(response.data);
}

export async function listDuplicates(): Promise<DuplicateGroup[]> {
  const response = await api.get<DuplicateGroup[]>("/duplicates");
  return patchDuplicateGroupsUrls(response.data);
}

export async function deleteDuplicateGroup(groupId: string): Promise<void> {
  await api.delete(`/duplicates/${groupId}`);
}
