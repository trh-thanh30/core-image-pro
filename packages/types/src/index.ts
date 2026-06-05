export type ImageAssetStatus = "queued" | "indexing" | "ready" | "failed";

export interface ImageAsset {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  lastModified: number;
  width?: number;
  height?: number;
  thumbnail?: Blob;
  embedding?: number[];
  ocrText?: string;
  status: ImageAssetStatus;
  indexedAt: number;
}

export interface ImageImportProgress {
  total: number;
  completed: number;
  currentFileName?: string;
}

export interface SearchResult {
  image: ImageAsset;
  score: number;
  reason: "visual" | "metadata" | "ocr";
}

export interface DuplicateGroup {
  id: string;
  imageIds: string[];
  maxScore: number;
  type: "duplicate" | "similar";
  createdAt: number;
}
