import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ImageImportProgress } from "@private-ai-gallery/types";
import { Bot, RefreshCw, Search, UploadCloud } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { type ApiImage, importImages, reprocessAllImageAnalysis, reprocessImageAnalysis } from "../../lib/api";
import { ImageDetail } from "./ImageDetail";
import { ImageFeatureCard } from "./ImageFeatureCard";
import { ImageImporter } from "./ImageImporter";

interface CaptioningViewProps {
  images: ApiImage[];
  onImagesImported?: (importedImages: ApiImage[]) => void;
  onUpdateImage?: (updatedImage: ApiImage) => void;
  onStatusChange?: (status: string) => void;
}

function getImageTypeLabel(type?: string | null): string {
  if (!type) return "Chưa phân loại";
  switch (type.toLowerCase()) {
    case "photo":
      return "Hình chụp";
    case "screenshot":
      return "Ảnh màn hình";
    case "diagram":
      return "Sơ đồ";
    case "illustration":
      return "Minh họa";
    case "document":
      return "Tài liệu";
    default:
      return type;
  }
}

export function CaptioningView({ images, onImagesImported, onUpdateImage, onStatusChange }: CaptioningViewProps) {
  const [query, setQuery] = useState("");
  const [selectedImage, setSelectedImage] = useState<ApiImage | null>(null);
  const [isReprocessingAll, setIsReprocessingAll] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<ImageImportProgress>({ total: 0, completed: 0 });

  // Filter based on search query
  const filtered = images.filter((img) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    const matchesCaption = img.caption?.toLowerCase().includes(q) || false;
    const matchesDetailed = img.detailedCaption?.toLowerCase().includes(q) || false;
    const matchesFileName = img.fileName.toLowerCase().includes(q);
    const matchesTags = img.tags?.some(tag => tag.toLowerCase().includes(q)) || false;
    const matchesType = img.imageType?.toLowerCase().includes(q) || false;
    return matchesCaption || matchesDetailed || matchesFileName || matchesTags || matchesType;
  });

  const handleReprocessAll = async () => {
    if (!window.confirm("Bạn có muốn phân tích lại toàn bộ hình ảnh bằng AI không? Việc này có thể mất một chút thời gian tùy thuộc vào số lượng ảnh.")) return;
    setIsReprocessingAll(true);
    const toastId = toast.loading("Đang phân tích lại toàn bộ hình ảnh...");
    try {
      const updatedList = await reprocessAllImageAnalysis();
      toast.success(`Đã phân tích lại thành công ${updatedList.length} hình ảnh.`, { id: toastId });
      onStatusChange?.(`Đã phân tích lại ${updatedList.length} hình ảnh.`);
      if (onUpdateImage) {
        updatedList.forEach(img => onUpdateImage(img));
      }
    } catch (err) {
      console.error(err);
      toast.error(`Lỗi khi phân tích lại toàn bộ: ${String(err)}`, { id: toastId });
      onStatusChange?.(`Phân tích lại toàn bộ thất bại: ${String(err)}`);
    } finally {
      setIsReprocessingAll(false);
    }
  };

  const handleImportForCaptioning = async (files: File[]) => {
    if (isImporting) return;

    const toastId = toast.loading(`Đang tải ${files.length} ảnh và tạo mô tả AI...`);
    setIsImporting(true);
    setProgress({ total: files.length, completed: 0 });
    onStatusChange?.("Đang tải ảnh và tạo mô tả AI...");

    try {
      const imported = await importImages(files);
      onImagesImported?.(imported);
      setProgress({ total: imported.length, completed: 0 });

      for (let index = 0; index < imported.length; index += 1) {
        const image = imported[index];
        setProgress({ total: imported.length, completed: index, currentFileName: image.fileName });
        toast.loading(`Đang tạo mô tả ${index + 1}/${imported.length}: ${image.fileName}`, { id: toastId });
        const updated = await reprocessImageAnalysis(image.id);
        onUpdateImage?.(updated);
      }

      setProgress({ total: imported.length, completed: imported.length });
      toast.success(`Đã tải lên và tạo mô tả AI cho ${imported.length} ảnh.`, { id: toastId });
      onStatusChange?.(`Đã tạo mô tả AI cho ${imported.length} ảnh mới.`);
    } catch (error) {
      console.error(error);
      toast.error(`Không thể upload/tạo mô tả AI: ${String(error)}`, { id: toastId });
      onStatusChange?.(`Upload hoặc tạo mô tả AI thất bại: ${String(error)}`);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Bot className="size-5 text-purple-500 animate-float" />
              Mô tả hình ảnh bằng trí tuệ nhân tạo
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
              Xem danh sách toàn bộ hình ảnh đi kèm với mô tả và phân tích chi tiết được tạo tự động bởi Florence-2 / Gemini API.
            </p>
          </div>

          <div className="flex items-center gap-2 max-w-lg w-full">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                className="pl-9 bg-background border-border"
                placeholder="Tìm bằng mô tả, nhãn, loại ảnh..."
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Button
              variant="outline"
              className="shrink-0 border-purple-200 text-purple-700 hover:bg-purple-50 dark:border-purple-500/30 dark:text-purple-400 dark:hover:bg-purple-950/20"
              onClick={handleReprocessAll}
              disabled={isReprocessingAll}
            >
              <RefreshCw className={`size-4 mr-2 ${isReprocessingAll ? "animate-spin" : ""}`} />
              Phân tích lại tất cả
            </Button>
          </div>
        </div>

        <ImageImporter
          isImporting={isImporting}
          progress={progress}
          onImport={handleImportForCaptioning}
          title="Upload ảnh để tạo mô tả AI"
          description="Ảnh tải lên tại đây chỉ chạy AI Captioning, không gọi OCR."
          buttonLabel="Chọn ảnh Captioning"
          processingLabel="Đang tải và tạo mô tả AI"
          icon={UploadCloud}
          accentClassName="text-purple-400"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 flex flex-col items-center justify-center text-center max-w-lg mx-auto mt-8">
          <div className="h-12 w-12 rounded-xl bg-muted border border-border flex items-center justify-center text-muted-foreground mb-4">
            <Bot className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">Không tìm thấy mô tả nào khớp</h3>
          <p className="text-xs text-muted-foreground mt-2 max-w-[280px] leading-normal">
            Không có ảnh nào chứa mô tả khớp với từ khóa tìm kiếm của bạn.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {filtered.map((img) => (
            <ImageFeatureCard
              key={img.id}
              imageUrl={img.thumbnailUrl}
              title={img.fileName}
              eyebrow="AI Caption"
              accentClassName="hover:border-purple-500/35"
              onClick={() => setSelectedImage(img)}
              description={img.imageType ? getImageTypeLabel(img.imageType) : "Chưa phân loại"}
              bottomRight={
                img.imageType ? (
                  <Badge
                    variant="secondary"
                    className="border-blue-300/30 bg-blue-500/15 text-blue-50 shadow-sm backdrop-blur-sm"
                  >
                    {getImageTypeLabel(img.imageType)}
                  </Badge>
                ) : null
              }
              content={
                <>
                  {img.caption ? (
                    <div className="rounded-lg border border-purple-200 bg-purple-50 p-3 text-sm font-medium italic leading-6 text-purple-900 dark:border-purple-900/20 dark:bg-purple-950/15 dark:text-purple-100/90">
                      <p className="line-clamp-3">"{img.caption}"</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border bg-muted/40 p-3 text-center text-xs text-muted-foreground">
                      Chưa có mô tả AI
                    </div>
                  )}

                  <div className="space-y-2 border-t border-border pt-3">
                    {img.dominantColors && img.dominantColors.length > 0 && (
                    <div className="flex items-center gap-1">
                      {img.dominantColors.map((color, idx) => (
                        <div
                          key={idx}
                          className="h-3.5 w-3.5 rounded-full border border-border"
                          style={{ backgroundColor: color }}
                          title={color}
                        />
                      ))}
                    </div>
                    )}

                    {img.tags && img.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {img.tags.slice(0, 3).map((tag, idx) => (
                        <span key={idx} className="text-xs px-1.5 py-0.5 rounded bg-muted border border-border text-muted-foreground">
                          {tag}
                        </span>
                      ))}
                      {img.tags.length > 3 && (
                        <span className="text-xs text-muted-foreground font-semibold self-center">
                          +{img.tags.length - 3}
                        </span>
                      )}
                    </div>
                    )}
                  </div>
                </>
              }
              footer={
                <Button className="w-full" type="button">
                  Xem phân tích AI
                </Button>
              }
            />
          ))}
        </div>
      )}

      {selectedImage && (
        <ImageDetail
          image={selectedImage}
          mode="captioning"
          onClose={() => setSelectedImage(null)}
          onUpdate={(updated) => {
            setSelectedImage(updated);
            if (onUpdateImage) {
              onUpdateImage(updated);
            }
          }}
        />
      )}
    </div>
  );
}
