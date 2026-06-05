export type ClipStatus = "idle" | "loading" | "ready" | "error";

export interface ClipEmbeddingService {
  status: ClipStatus;
  embedText(query: string): Promise<number[]>;
  embedImage(image: Blob): Promise<number[]>;
}

type TransformersModule = typeof import("@xenova/transformers");

interface ClipModels {
  tokenizer: unknown;
  textModel: unknown;
  processor: unknown;
  visionModel: unknown;
  rawImage: TransformersModule["RawImage"];
}

let clipModels: Promise<ClipModels> | null = null;

async function loadClipModels(): Promise<ClipModels> {
  if (!clipModels) {
    clipModels = import("@xenova/transformers").then(async (transformers) => {
      const { AutoProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage, env } =
        transformers;
      env.allowLocalModels = false;
      const modelId = "Xenova/clip-vit-base-patch32";

      const [tokenizer, textModel, processor, visionModel] = await Promise.all([
        AutoTokenizer.from_pretrained(modelId),
        CLIPTextModelWithProjection.from_pretrained(modelId),
        AutoProcessor.from_pretrained(modelId),
        CLIPVisionModelWithProjection.from_pretrained(modelId)
      ]);

      return {
        tokenizer,
        textModel,
        processor,
        visionModel,
        rawImage: RawImage
      };
    });
  }

  return clipModels;
}

function flattenEmbedding(output: unknown): number[] {
  if (Array.isArray(output)) {
    return output.flat(Infinity).map(Number);
  }

  if (output && typeof output === "object" && "data" in output) {
    const data = (output as { data: ArrayLike<number> }).data;
    return Array.from(data, Number);
  }

  return [];
}

function readModelEmbedding(output: unknown, key: "text_embeds" | "image_embeds"): number[] {
  if (output && typeof output === "object" && key in output) {
    return flattenEmbedding((output as Record<string, unknown>)[key]);
  }

  return flattenEmbedding(output);
}

export function createClipEmbeddingService(): ClipEmbeddingService {
  let status: ClipStatus = "idle";

  return {
    get status() {
      return status;
    },
    async embedText(query: string) {
      status = "loading";
      try {
        const { tokenizer, textModel } = await loadClipModels();
        status = "ready";
        const inputs = (tokenizer as (text: string[], options: Record<string, unknown>) => unknown)([query], {
          padding: true,
          truncation: true
        });
        const output = await (textModel as (inputs: unknown) => Promise<unknown>)(inputs);
        return readModelEmbedding(output, "text_embeds");
      } catch (error) {
        status = "error";
        throw error;
      }
    },
    async embedImage(image: Blob) {
      status = "loading";
      const imageUrl = URL.createObjectURL(image);
      try {
        const { processor, visionModel, rawImage } = await loadClipModels();
        status = "ready";
        const raw = await rawImage.read(imageUrl);
        const inputs = await (processor as (image: unknown) => Promise<unknown>)(raw);
        const output = await (visionModel as (inputs: unknown) => Promise<unknown>)(inputs);
        return readModelEmbedding(output, "image_embeds");
      } catch (error) {
        status = "error";
        throw error;
      } finally {
        URL.revokeObjectURL(imageUrl);
      }
    }
  };
}
