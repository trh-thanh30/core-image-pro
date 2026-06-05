import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ImageImportProgress } from '@private-ai-gallery/types';
import { Clipboard, FileText, Search, UploadCloud } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { type ApiImage, importImages, reprocessImageOcr } from '../../lib/api';
import { ImageDetail } from './ImageDetail';
import { ImageFeatureCard } from './ImageFeatureCard';
import { ImageImporter } from './ImageImporter';

interface OcrViewProps {
  images: ApiImage[];
  onImagesImported?: (importedImages: ApiImage[]) => void;
  onUpdateImage?: (updatedImage: ApiImage) => void;
  onStatusChange?: (status: string) => void;
}

export function OcrView({ images, onImagesImported, onUpdateImage, onStatusChange }: OcrViewProps) {
  const [query, setQuery] = useState('');
  const [selectedImage, setSelectedImage] = useState<ApiImage | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<ImageImportProgress>({ total: 0, completed: 0 });

  // Filter images that have OCR text
  const ocrImages = images.filter((img) => img.ocrText && img.ocrText.trim().length > 0);

  // Filter based on search query
  const filtered = ocrImages.filter((img) => {
    if (!query.trim()) return true;
    return (
      img.ocrText?.toLowerCase().includes(query.toLowerCase()) ||
      img.fileName.toLowerCase().includes(query.toLowerCase())
    );
  });

  const handleCopy = (e: React.MouseEvent, text: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    toast.success('Đã sao chép văn bản OCR vào bộ nhớ tạm!');
  };

  const handleImportForOcr = async (files: File[]) => {
    if (isImporting) return;

    const toastId = toast.loading(`Đang tải ${files.length} ảnh và quét OCR...`);
    setIsImporting(true);
    setProgress({ total: files.length, completed: 0 });
    onStatusChange?.('Đang tải ảnh và quét OCR...');

    try {
      const imported = await importImages(files);
      onImagesImported?.(imported);
      setProgress({ total: imported.length, completed: 0 });

      for (let index = 0; index < imported.length; index += 1) {
        const image = imported[index];
        setProgress({ total: imported.length, completed: index, currentFileName: image.fileName });
        toast.loading(`Đang quét OCR ${index + 1}/${imported.length}: ${image.fileName}`, {
          id: toastId,
        });
        const updated = await reprocessImageOcr(image.id);
        onUpdateImage?.(updated);
      }

      setProgress({ total: imported.length, completed: imported.length });
      toast.success(`Đã tải lên và quét OCR ${imported.length} ảnh.`, { id: toastId });
      onStatusChange?.(`Đã quét OCR ${imported.length} ảnh mới.`);
    } catch (error) {
      console.error(error);
      toast.error(`Không thể upload/quét OCR: ${String(error)}`, { id: toastId });
      onStatusChange?.(`Upload hoặc quét OCR thất bại: ${String(error)}`);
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
              <FileText className="size-5 text-blue-500" />
              Nhận dạng ký tự quang học (OCR)
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
              Xem và tìm kiếm văn bản được trích xuất từ tất cả các hình ảnh trong thư viện của bạn.
            </p>
          </div>

          <div className="flex gap-2 max-w-md w-full">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                className="pl-9 bg-background border-border"
                placeholder="Tìm kiếm văn bản trong ảnh..."
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        <ImageImporter
          isImporting={isImporting}
          progress={progress}
          onImport={handleImportForOcr}
          title="Upload ảnh để quét OCR"
          description="Ảnh tải lên tại đây chỉ chạy OCR, không gọi AI Captioning."
          buttonLabel="Chọn ảnh OCR"
          processingLabel="Đang tải và quét OCR"
          icon={UploadCloud}
          accentClassName="text-blue-400"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 flex flex-col items-center justify-center text-center max-w-lg mx-auto mt-8">
          <div className="h-12 w-12 rounded-xl bg-muted border border-border flex items-center justify-center text-muted-foreground mb-4">
            <FileText className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">Không tìm thấy kết quả OCR nào</h3>
          <p className="text-xs text-muted-foreground mt-2 max-w-[280px] leading-normal">
            Không có ảnh nào chứa văn bản khớp với từ khóa tìm kiếm của bạn.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {filtered.map((img) => (
            <ImageFeatureCard
              key={img.id}
              imageUrl={img.thumbnailUrl}
              title={img.fileName}
              eyebrow="OCR"
              accentClassName="hover:border-blue-500/35"
              onClick={() => setSelectedImage(img)}
              action={
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8 text-muted-foreground hover:text-foreground"
                  onClick={(e) => handleCopy(e, img.ocrText || '')}
                  title="Sao chép OCR"
                >
                  <Clipboard className="size-4" />
                </Button>
              }
              description="Văn bản đã trích xuất từ ảnh"
              bottomRight={
                img.ocrConfidence != null && img.ocrConfidence > 0 ? (
                  <Badge
                    variant="secondary"
                    className="border-emerald-300/30 bg-emerald-500/15 text-emerald-50 shadow-sm backdrop-blur-sm"
                  >
                    {img.ocrConfidence.toFixed(0)}%
                  </Badge>
                ) : null
              }
              content={
                <div className="rounded-lg border border-border bg-muted/35 p-3">
                  <p className="line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-foreground">
                    {img.ocrText}
                  </p>
                </div>
              }
              footer={
                <Button className="w-full" type="button">
                  Xem chi tiết OCR
                </Button>
              }
            />
          ))}
        </div>
      )}

      {selectedImage && (
        <ImageDetail
          image={selectedImage}
          mode="ocr"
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
