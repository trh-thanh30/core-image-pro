import type { ImageAsset } from "@private-ai-gallery/types";

export async function createImageAsset(file: File): Promise<ImageAsset> {
  const dimensions = await readImageDimensions(file);
  const thumbnail = await createThumbnail(file);

  return {
    id: crypto.randomUUID(),
    fileName: file.name,
    fileType: file.type,
    fileSize: file.size,
    lastModified: file.lastModified,
    width: dimensions.width,
    height: dimensions.height,
    thumbnail,
    status: "ready",
    indexedAt: Date.now()
  };
}

async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  const image = await loadImage(file);
  return {
    width: image.naturalWidth,
    height: image.naturalHeight
  };
}

async function createThumbnail(file: File): Promise<Blob> {
  const image = await loadImage(file);
  const canvas = document.createElement("canvas");
  const maxSize = 480;
  const scale = Math.min(maxSize / image.naturalWidth, maxSize / image.naturalHeight, 1);

  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas is not available.");
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Could not create image thumbnail."));
      }
    }, "image/jpeg", 0.82);
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not load ${file.name}.`));
    };
    image.src = objectUrl;
  });
}
