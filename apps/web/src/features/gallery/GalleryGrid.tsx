import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Check, EyeOff, FileText, RefreshCw, Sparkles, Tag, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { ApiImage } from '../../lib/api';
import { ImageDetail } from './ImageDetail';
import { ImageFeatureCard } from './ImageFeatureCard';

interface GalleryGridProps {
  images: ApiImage[];
  searchQuery?: string;
  onDeleteImage?: (image: ApiImage) => Promise<void> | void;
  onUpdateImage?: (updatedImage: ApiImage) => void;
}

function reasonBadge(reason?: string | null): {
  icon: ReactNode | null;
  text: string;
  className: string;
} {
  switch (reason) {
    case 'visual':
      return {
        icon: <Sparkles className="h-3 w-3 text-purple-600 dark:text-purple-400" />,
        text: 'Khớp hình ảnh',
        className:
          'bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/40 dark:text-purple-400 dark:border-purple-900/30',
      };
    case 'ocr':
      return {
        icon: <FileText className="h-3 w-3 text-blue-600 dark:text-blue-400" />,
        text: 'Khớp chữ OCR',
        className:
          'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-900/30',
      };
    case 'caption':
      return {
        icon: <Sparkles className="h-3 w-3 text-pink-600 dark:text-pink-400" />,
        text: 'Khớp mô tả AI',
        className:
          'bg-pink-50 text-pink-700 border border-pink-200 dark:bg-pink-950/40 dark:text-pink-400 dark:border-pink-900/30',
      };
    case 'metadata':
      return {
        icon: <Tag className="h-3 w-3 text-amber-600 dark:text-amber-400" />,
        text: 'Khớp thuộc tính',
        className:
          'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900/30',
      };
    default:
      return { icon: null, text: '', className: '' };
  }
}

function scoreColor(score: number): string {
  if (score >= 0.8)
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/90 dark:text-emerald-400 dark:border-emerald-800/50';
  if (score >= 0.5)
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/90 dark:text-amber-400 dark:border-amber-900/50';
  return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/90 dark:text-red-400 dark:border-red-900/50';
}

function hasExtractedInfo(image: ApiImage): boolean {
  return Boolean(
    image.embeddingReady ||
    image.ocrText ||
    image.caption ||
    image.detailedCaption ||
    image.tags?.length ||
    image.imageType ||
    image.dominantColors?.length
  );
}

function imageStatusBadge(image: ApiImage): { icon: ReactNode; text: string; className: string } {
  if (image.status === 'failed') {
    return {
      icon: <EyeOff className="h-3 w-3 text-red-600 dark:text-red-400" />,
      text: 'Lỗi xử lý',
      className:
        'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/30',
    };
  }

  if ((image.status === 'processing' || image.status === 'pending') && !hasExtractedInfo(image)) {
    return {
      icon: <RefreshCw className="h-3 w-3 text-amber-600 dark:text-amber-400 animate-spin" />,
      text: 'Đang xử lý',
      className:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900/30',
    };
  }

  if (image.embeddingReady || image.status === 'indexed') {
    return {
      icon: <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-500" />,
      text: 'Đã chỉ mục',
      className: 'bg-muted/40 text-muted-foreground border-border',
    };
  }

  return {
    icon: <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-500" />,
    text: 'Đã có dữ liệu',
    className: 'bg-muted/40 text-muted-foreground border-border',
  };
}

export function GalleryGrid({
  images,
  searchQuery,
  onDeleteImage,
  onUpdateImage,
}: GalleryGridProps) {
  const [selectedImage, setSelectedImage] = useState<ApiImage | null>(null);
  const [imageToDelete, setImageToDelete] = useState<ApiImage | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleConfirmDelete() {
    if (!imageToDelete || isDeleting) return;

    setIsDeleting(true);
    try {
      await onDeleteImage?.(imageToDelete);
      if (selectedImage?.id === imageToDelete.id) {
        setSelectedImage(null);
      }
      setImageToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  }

  if (images.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-12 flex flex-col items-center justify-center text-center max-w-lg mx-auto mt-8">
        <div className="h-12 w-12 rounded-xl bg-muted border border-border flex items-center justify-center text-muted-foreground mb-4 shadow-sm">
          <EyeOff className="h-6 w-6" />
        </div>
        <h3 className="text-sm font-semibold text-foreground">Không tìm thấy hình ảnh nào</h3>
        <p className="text-xs text-muted-foreground mt-2 max-w-[280px] leading-normal">
          Tải lên ảnh cục bộ hoặc thay đổi từ khóa tìm kiếm để xem ảnh.
        </p>
      </div>
    );
  }

  return (
    <>
      <div
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5"
        aria-label="Gallery results"
      >
        {images.map((image) => {
          const badge = reasonBadge(image.reason);
          const statusBadge = imageStatusBadge(image);
          const hasScore = image.score != null && image.score > 0;

          return (
            <ImageFeatureCard
              key={image.id}
              imageUrl={image.thumbnailUrl}
              title={image.fileName}
              eyebrow="Thư viện"
              accentClassName="hover:border-foreground/20"
              onClick={() => setSelectedImage(image)}
              bottomRight={
                hasScore ? (
                  <Badge
                    variant="secondary"
                    className={`shadow-md backdrop-blur-sm ${scoreColor(image.score!)}`}
                  >
                    Khớp {Math.round(image.score! * 100)}%
                  </Badge>
                ) : null
              }
              topRight={
                onDeleteImage ? (
                  <button
                    aria-label={`Xóa ${image.fileName}`}
                    className="flex size-8 items-center justify-center rounded-md border border-red-200 bg-red-50/90 text-red-700 opacity-0 shadow-md backdrop-blur-sm transition-all hover:bg-red-100 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-red-500/40 group-hover:opacity-100 dark:border-red-900/40 dark:bg-red-950/80 dark:text-red-300 dark:hover:bg-red-900/80 dark:hover:text-red-100"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setImageToDelete(image);
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                ) : null
              }
              description={
                <div className="flex items-center justify-between">
                  {badge.text ? (
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold flex items-center gap-1 border ${badge.className}`}
                    >
                      {badge.icon}
                      <span>{badge.text}</span>
                    </span>
                  ) : (
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold flex items-center gap-1 border ${statusBadge.className}`}
                    >
                      {statusBadge.icon}
                      <span>{statusBadge.text}</span>
                    </span>
                  )}
                </div>
              }
              content={
                image.ocrText ? (
                  <p
                    className="flex items-start gap-1.5 rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground"
                    title={image.ocrText}
                  >
                    <FileText className="h-3 w-3 text-muted-foreground mt-0.5 flex-shrink-0" />
                    <span className="line-clamp-2 w-full">
                      {image.ocrText.slice(0, 50)}
                      {image.ocrText.length > 50 ? '…' : ''}
                    </span>
                  </p>
                ) : (
                  <div className="line-clamp-3 rounded-lg border border-border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                    {image.caption ||
                      image.detailedCaption ||
                      'Mở chi tiết để xem metadata và phân tích hình ảnh.'}
                  </div>
                )
              }
              footer={
                <Button className="w-full" type="button">
                  Xem chi tiết
                </Button>
              }
            />
          );
        })}
      </div>

      {selectedImage && (
        <ImageDetail
          image={selectedImage}
          searchQuery={searchQuery}
          onClose={() => setSelectedImage(null)}
          onUpdate={(updated) => {
            setSelectedImage(updated);
            if (onUpdateImage) {
              onUpdateImage(updated);
            }
          }}
        />
      )}

      <Dialog
        open={Boolean(imageToDelete)}
        onOpenChange={(open) => !open && setImageToDelete(null)}
      >
        <DialogContent className="border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xóa ảnh khỏi thư viện?</DialogTitle>
            <DialogDescription>
              Ảnh <span className="font-medium text-foreground">{imageToDelete?.fileName}</span> sẽ
              bị xóa khỏi chỉ mục và storage cục bộ. Hành động này không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={isDeleting}>
                Hủy
              </Button>
            </DialogClose>
            <Button variant="destructive" onClick={handleConfirmDelete} disabled={isDeleting}>
              {isDeleting ? 'Đang xóa...' : 'Xóa ảnh'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
export default GalleryGrid;
