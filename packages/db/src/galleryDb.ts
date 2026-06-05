import Dexie, { type Table } from "dexie";
import type { DuplicateGroup, ImageAsset } from "@private-ai-gallery/types";

class GalleryDatabase extends Dexie {
  images!: Table<ImageAsset, string>;
  duplicateGroups!: Table<DuplicateGroup, string>;

  constructor() {
    super("private_ai_gallery");

    this.version(1).stores({
      images: "id, fileName, fileType, fileSize, lastModified, status, indexedAt",
      duplicateGroups: "id, type, maxScore, createdAt"
    });
  }
}

export const galleryDb = new GalleryDatabase();

export async function saveImages(images: ImageAsset[]): Promise<void> {
  await galleryDb.images.bulkPut(images);
}

export async function listImages(): Promise<ImageAsset[]> {
  return galleryDb.images.orderBy("indexedAt").reverse().toArray();
}

export async function clearImages(): Promise<void> {
  await galleryDb.transaction("rw", galleryDb.images, galleryDb.duplicateGroups, async () => {
    await galleryDb.images.clear();
    await galleryDb.duplicateGroups.clear();
  });
}
