import { useState } from "react";
import type { DuplicateGroup, DuplicateGroupImage } from "../../lib/api";
import { deleteDuplicateGroup, deleteImage, imageOriginalUrl } from "../../lib/api";
import { NgrokImage } from "@/components/ui/NgrokImage";
import { Star, Check, X, Download, CheckSquare, Eye } from "lucide-react";
import {
  DialogClose,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface DuplicateCardProps {
  group: DuplicateGroup;
  onResolved: (deletedImageIds: string[]) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function typeLabel(type: string): { text: string; className: string } {
  switch (type) {
    case "duplicate":
      return { 
        text: "Trùng lặp hoàn toàn", 
        className: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-900/30" 
      };
    case "very_similar":
      return { 
        text: "Rất giống nhau", 
        className: "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900/30" 
      };
    default:
      return { 
        text: "Giống nhau", 
        className: "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-900/30" 
      };
  }
}

export function DuplicateCard({ group, onResolved }: DuplicateCardProps) {
  const [selectedKeep, setSelectedKeep] = useState<Set<string>>(
    new Set(group.images.filter((img) => img.isBestPick).map((img) => img.id))
  );
  const [isResolving, setIsResolving] = useState(false);
  const [previewImage, setPreviewImage] = useState<DuplicateGroupImage | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const label = typeLabel(group.type);

  function toggleKeep(imageId: string) {
    setSelectedKeep((prev) => {
      const next = new Set(prev);
      if (next.has(imageId)) {
        next.delete(imageId);
      } else {
        next.add(imageId);
      }
      return next;
    });
  }

  async function handleResolve() {
    const toDelete = group.images.filter((img) => !selectedKeep.has(img.id));

    setIsResolving(true);
    const toastId = toast.loading(
      toDelete.length > 0
        ? `Đang xóa ${toDelete.length} ảnh không được chọn...`
        : "Đang đánh dấu nhóm đã giải quyết..."
    );
    try {
      for (const image of toDelete) {
        await deleteImage(image.id);
      }
      await deleteDuplicateGroup(group.id);
      onResolved(toDelete.map((img) => img.id));
      setIsConfirmOpen(false);
      toast.success(
        toDelete.length > 0
          ? `Đã xóa ${toDelete.length} ảnh và giải quyết nhóm.`
          : "Đã giải quyết nhóm trùng lặp.",
        { id: toastId }
      );
    } catch (error) {
      toast.error(`Không thể giải quyết nhóm: ${String(error)}`, { id: toastId });
    } finally {
      setIsResolving(false);
    }
  }

  function handleExportList() {
    const toRemove = group.images.filter((img) => !selectedKeep.has(img.id));
    if (toRemove.length === 0) return;

    const csv = ["fileName,fileSize,resolution,action"]
      .concat(toRemove.map((img) => `${img.fileName},${img.fileSize},${img.width}x${img.height},DELETE`))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `duplicates_group_${group.id.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
    <article className="bg-card border border-border rounded-xl p-5 space-y-4 hover:border-foreground/20 transition-colors">
      {/* Card Header Info */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${label.className}`}>
            {label.text}
          </span>
          <span className="bg-muted border border-border text-foreground px-2 py-0.5 rounded-md text-xs font-semibold">
            Khớp {(group.maxScore * 100).toFixed(0)}%
          </span>
          <span className="text-muted-foreground text-xs font-medium">{group.count} tệp</span>
        </div>

        {/* Action Buttons Row */}
        <div className="flex items-center gap-2">
          <button 
            className="p-1.5 bg-muted hover:bg-muted/80 border border-border text-foreground rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1" 
            type="button" 
            onClick={handleExportList}
            title="Xuất danh sách dọn dẹp dưới dạng CSV"
          >
            <Download className="h-3 w-3" />
            <span>Xuất danh sách</span>
          </button>
          
          <button
            className="p-1.5 bg-primary text-primary-foreground hover:bg-primary/90 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-60"
            type="button"
            disabled={isResolving}
            onClick={() => setIsConfirmOpen(true)}
          >
            <CheckSquare className="h-3 w-3" />
            <span>{isResolving ? "Đang xử lý..." : "Giải quyết"}</span>
          </button>
        </div>
      </div>

      {/* Images Grid list */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {group.images.map((img: DuplicateGroupImage) => {
          const keep = selectedKeep.has(img.id);
          return (
            <div
              key={img.id}
              className={`border rounded-lg overflow-hidden bg-muted/30 hover:bg-muted/60 transition-all flex flex-col cursor-pointer relative group/item ${keep ? "border-emerald-500/60 shadow-[0_0_12px_rgba(16,185,129,0.12)]" : "border-border hover:border-foreground/20"}`}
              onClick={() => toggleKeep(img.id)}
            >
              {/* Thumbnail */}
              <div className="w-full h-36 relative overflow-hidden bg-muted border-b border-border">
                <NgrokImage 
                  alt={img.fileName} 
                  src={img.thumbnailUrl} 
                  className="w-full h-full object-cover" 
                  imageClassName="group-hover/item:scale-102 transition-transform duration-300"
                />

                <button
                  aria-label={`Xem ảnh ${img.fileName}`}
                  className="absolute inset-0 z-10 m-auto flex size-10 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white opacity-0 shadow-lg backdrop-blur-sm transition-all hover:bg-black/70 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-white/50 group-hover/item:opacity-100"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setPreviewImage(img);
                  }}
                >
                  <Eye className="size-5" />
                </button>
                
                {/* Keep / Remove Label overlays */}
                <span className={`absolute top-2 right-2 z-20 px-2 py-0.5 rounded text-xs font-semibold flex items-center gap-1 shadow-md border ${keep ? "bg-emerald-50/95 text-emerald-700 border-emerald-200 dark:bg-emerald-950/90 dark:text-emerald-400 dark:border-emerald-800/60" : "bg-red-50/95 text-red-700 border-red-200 dark:bg-red-950/90 dark:text-red-400 dark:border-red-900/60"}`}>
                  {keep ? <Check className="h-2.5 w-2.5" /> : <X className="h-2.5 w-2.5" />}
                  {keep ? "Giữ lại" : "Loại bỏ"}
                </span>

                {/* Best Pick label */}
                {img.isBestPick && (
                  <span className="absolute top-2 left-2 z-20 bg-yellow-500/10 text-yellow-500 border border-yellow-500/20 px-2 py-0.5 rounded text-xs font-semibold flex items-center gap-1 shadow-md">
                    <Star className="h-2.5 w-2.5 fill-yellow-500/20" />
                    Tốt nhất
                  </span>
                )}
              </div>

              {/* Meta information */}
              <div className="p-3 space-y-1 bg-card flex-1 flex flex-col justify-between">
                <strong className="text-sm font-medium text-foreground truncate block w-full" title={img.fileName}>
                  {img.fileName}
                </strong>
                <span className="text-xs text-muted-foreground block">
                  {img.width}×{img.height} · {formatFileSize(img.fileSize)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </article>
    <Dialog open={Boolean(previewImage)} onOpenChange={(open) => !open && setPreviewImage(null)}>
      <DialogContent className="max-w-5xl gap-0 overflow-hidden border-border bg-card p-0 sm:max-w-5xl">
        <DialogHeader className="border-b border-border px-5 py-4">
          <DialogTitle className="truncate pr-8 text-base" title={previewImage?.fileName}>
            {previewImage?.fileName}
          </DialogTitle>
          <DialogDescription>
            {previewImage
              ? `${previewImage.width}×${previewImage.height} · ${formatFileSize(previewImage.fileSize)}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {previewImage && (
          <div className="flex max-h-[78vh] items-center justify-center bg-muted/30 p-4">
            <NgrokImage
              alt={previewImage.fileName}
              src={imageOriginalUrl(previewImage.id)}
              className="max-h-[74vh] max-w-full rounded-md object-contain shadow-sm"
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
    <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
      <DialogContent className="border-border bg-card sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Giải quyết nhóm trùng lặp?</DialogTitle>
          <DialogDescription>
            Những ảnh đang ở trạng thái <span className="font-medium text-red-600 dark:text-red-400">Loại bỏ</span> sẽ bị xóa khỏi thư viện và storage cục bộ.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border border-border bg-muted/35 p-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Giữ lại</span>
            <span className="font-semibold text-foreground">{selectedKeep.size} ảnh</span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-muted-foreground">Sẽ xóa</span>
            <span className="font-semibold text-red-600 dark:text-red-400">
              {group.images.filter((img) => !selectedKeep.has(img.id)).length} ảnh
            </span>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={isResolving}>
              Hủy
            </Button>
          </DialogClose>
          <Button onClick={handleResolve} disabled={isResolving} variant="destructive">
            {isResolving ? "Đang xử lý..." : "Xóa ảnh loại bỏ"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
export default DuplicateCard;
