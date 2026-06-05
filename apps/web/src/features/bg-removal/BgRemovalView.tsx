import { useState, useRef } from "react";
import { Upload, Sparkles, Download, Save, RefreshCw, AlertCircle } from "lucide-react";
import { removeBackground, importImages } from "@/lib/api";
import { Button } from "@/components/ui/button";

interface BgRemovalViewProps {
  onStatusChange: (message: string) => void;
  onRefreshGallery: () => void;
}

export function BgRemovalView({ onStatusChange, onRefreshGallery }: BgRemovalViewProps) {
  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(selectedFile: File) {
    if (!selectedFile.type.startsWith("image/")) {
      setError("Định dạng file không hợp lệ. Vui lòng chọn tệp hình ảnh.");
      return;
    }
    setError(null);
    setFile(selectedFile);
    setOriginalUrl(URL.createObjectURL(selectedFile));
    setResultBlob(null);
    setResultUrl(null);
  }

  async function processImage() {
    if (!file) return;
    setIsProcessing(true);
    setError(null);
    onStatusChange("Đang gửi ảnh tách nền...");

    try {
      const blob = await removeBackground(file);
      setResultBlob(blob);
      setResultUrl(URL.createObjectURL(blob));
      onStatusChange("Tách nền hình ảnh thành công!");
    } catch (err: any) {
      setError(err.message || "Tách nền thất bại.");
      onStatusChange("Lỗi khi tách nền hình ảnh.");
    } finally {
      setIsProcessing(false);
    }
  }

  function downloadResult() {
    if (!resultUrl || !file) return;
    const link = document.createElement("a");
    const originalNameWithoutExt = file.name.substring(0, file.name.lastIndexOf(".")) || file.name;
    link.href = resultUrl;
    link.download = `${originalNameWithoutExt}_no_bg.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async function saveToGallery() {
    if (!resultBlob || !file) return;
    setIsSaving(true);
    setError(null);
    onStatusChange("Đang lưu ảnh đã tách nền vào thư viện...");

    try {
      const originalNameWithoutExt = file.name.substring(0, file.name.lastIndexOf(".")) || file.name;
      const noBgFile = new File([resultBlob], `${originalNameWithoutExt}_no_bg.png`, {
        type: "image/png",
      });
      await importImages([noBgFile]);
      onStatusChange("Đã lưu ảnh đã tách nền vào thư viện thành công!");
      onRefreshGallery();
    } catch (err: any) {
      setError(err.message || "Không thể lưu vào thư viện.");
      onStatusChange("Lỗi khi lưu ảnh vào thư viện.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-muted-foreground animate-pulse" />
          Tách nền thông minh (AI Remove Background)
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Tách nền hình ảnh tự động và xuất ra hình ảnh định dạng PNG trong suốt chất lượng cao.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload & Config Area */}
        <div className="lg:col-span-4 space-y-6">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-border hover:border-foreground/25 rounded-xl p-8 text-center cursor-pointer bg-card hover:bg-muted/40 transition-all flex flex-col items-center justify-center min-h-64"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleFileChange(e.target.files[0]);
              }}
            />
            <Upload className="h-10 w-10 text-muted-foreground mb-4" />
            <span className="text-xs font-semibold text-foreground">
              Kéo thả hình ảnh vào đây hoặc nhấp để duyệt
            </span>
            <span className="text-xs text-muted-foreground mt-2">
              Hỗ trợ PNG, JPG, WEBP (Lên đến 10MB)
            </span>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-start gap-2.5 text-red-700 text-xs dark:bg-red-950/20 dark:border-red-900/50 dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {file && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <div>
                <span className="text-xs text-muted-foreground font-semibold uppercase block">Tệp đang chọn</span>
                <span className="text-xs font-semibold text-foreground truncate block mt-1">{file.name}</span>
                <span className="text-xs text-muted-foreground block">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
              </div>

              <Button
                onClick={processImage}
                disabled={isProcessing}
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Đang tách nền...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                    Bắt đầu tách nền
                  </>
                )}
              </Button>
            </div>
          )}
        </div>

        {/* Preview Area */}
        <div className="lg:col-span-8 bg-card border border-border rounded-xl p-6 flex flex-col justify-between min-h-[400px]">
          {isProcessing ? (
            <div className="flex flex-col items-center justify-center flex-1 py-12 space-y-4">
              <div className="h-10 w-10 border-4 border-muted border-t-foreground rounded-full animate-spin" />
              <div className="text-center space-y-1">
                <p className="text-xs font-semibold text-foreground">Đang tách nền bằng trí tuệ nhân tạo</p>
                <p className="text-xs text-muted-foreground">Vui lòng chờ trong giây lát...</p>
              </div>
            </div>
          ) : resultUrl && originalUrl ? (
            <div className="space-y-6 flex-1 flex flex-col justify-between">
              {/* Double View Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                <div className="space-y-2">
                  <span className="text-xs text-muted-foreground font-semibold uppercase block">Ảnh gốc</span>
                  <div className="bg-muted/40 border border-border rounded-lg p-3 flex items-center justify-center h-72">
                    <img src={originalUrl} alt="Original" className="max-h-full max-w-full rounded-md object-contain" />
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs text-muted-foreground font-semibold uppercase block">Đã tách nền</span>
                  <div className="border border-border rounded-lg p-3 flex items-center justify-center h-72 bg-[linear-gradient(45deg,hsl(var(--muted))_25%,transparent_25%),linear-gradient(-45deg,hsl(var(--muted))_25%,transparent_25%),linear-gradient(45deg,transparent_75%,hsl(var(--muted))_75%),linear-gradient(-45deg,transparent_75%,hsl(var(--muted))_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0]">
                    <img src={resultUrl} alt="Transparent Result" className="max-h-full max-w-full rounded-md object-contain" />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <Button
                  onClick={downloadResult}
                  className="bg-muted hover:bg-muted/80 text-foreground text-xs border border-border"
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Tải ảnh xuống (.png)
                </Button>
                <Button
                  onClick={saveToGallery}
                  disabled={isSaving}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" />
                      Đang lưu...
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5 mr-1.5" />
                      Lưu vào thư viện
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : originalUrl ? (
            <div className="flex flex-col justify-center items-center flex-1 py-12">
              <span className="text-xs text-muted-foreground font-semibold uppercase block mb-2">Xem trước ảnh gốc</span>
              <div className="bg-muted/40 border border-border rounded-lg p-4 flex items-center justify-center max-w-md w-full h-72">
                <img src={originalUrl} alt="Preview Original" className="max-h-full max-w-full rounded-md object-contain" />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center flex-1 py-12 text-center text-muted-foreground space-y-2">
              <Upload className="h-8 w-8 text-muted-foreground" />
              <p className="text-xs font-medium text-foreground">Chưa có hình ảnh được chọn</p>
              <p className="text-xs text-muted-foreground">Vui lòng tải lên một bức ảnh ở bảng bên trái để bắt đầu tách nền.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export default BgRemovalView;
