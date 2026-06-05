import type { ChangeEvent } from "react";
import type { ImageImportProgress } from "@private-ai-gallery/types";
import { UploadCloud, RefreshCw, CheckCircle2, type LucideIcon } from "lucide-react";

interface ImageImporterProps {
  isImporting: boolean;
  progress: ImageImportProgress;
  onImport: (files: File[]) => Promise<void>;
  title?: string;
  description?: string;
  buttonLabel?: string;
  processingLabel?: string;
  icon?: LucideIcon;
  accentClassName?: string;
}

export function ImageImporter({
  isImporting,
  progress,
  onImport,
  title = "Tải ảnh lên",
  description = "Thêm ảnh cục bộ để xử lý bằng AI.",
  buttonLabel = "Chọn hình ảnh",
  processingLabel = "Đang xử lý",
  icon: Icon = UploadCloud,
  accentClassName = "text-primary",
}: ImageImporterProps) {
  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/"));
    if (files.length > 0) {
      await onImport(files);
    }
    event.target.value = "";
  }

  const progressPercentage =
    progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  return (
    <div className="bg-card/80 border border-border rounded-lg p-4 space-y-4 shadow-sm">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>
      </div>

      <div className="import-zone">
        <label className="border border-dashed border-border hover:border-foreground/25 bg-background/40 hover:bg-muted/40 rounded-lg p-5 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all duration-200">
          <input 
            accept="image/*" 
            multiple 
            type="file" 
            onChange={handleFileChange} 
            disabled={isImporting} 
            className="hidden"
          />
          <Icon className={`h-6 w-6 transition-colors ${isImporting ? `animate-pulse ${accentClassName}` : "text-muted-foreground"}`} />
          <span className="text-sm font-medium text-foreground text-center">
            {isImporting ? processingLabel : buttonLabel}
          </span>
          <span className="text-xs text-muted-foreground text-center">PNG, JPG, WebP</span>
        </label>
      </div>

      {isImporting && (
        <div className="space-y-2 pt-2 border-t border-border">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              {processingLabel}
            </span>
            <span className="text-foreground">{progressPercentage}%</span>
          </div>
          <div className="h-1.5 w-full bg-background border border-border rounded-full overflow-hidden">
            <div 
              className="h-full bg-primary transition-all duration-300 rounded-full" 
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{progress.completed} / {progress.total} tệp</span>
            {progress.currentFileName && (
              <span className="truncate max-w-[120px]" title={progress.currentFileName}>
                {progress.currentFileName}
              </span>
            )}
          </div>
        </div>
      )}

      {!isImporting && progress.total > 0 && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg dark:text-emerald-400 dark:bg-emerald-950/20 dark:border-emerald-900/30">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-500 flex-shrink-0" />
          <span>Quá trình tải lên gần nhất đã hoàn tất ({progress.total} ảnh).</span>
        </div>
      )}
    </div>
  );
}
export default ImageImporter;
