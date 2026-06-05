import { useState, useEffect } from "react";
import type { ImageImportProgress } from "@private-ai-gallery/types";
import { Search, Sparkles, UploadCloud } from "lucide-react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";

import { GalleryGrid } from "./features/gallery/GalleryGrid";
import { DuplicatePanel } from "./features/duplicates/DuplicatePanel";
import { DuplicateGroups } from "./features/duplicates/DuplicateGroups";
import { OcrView } from "./features/gallery/OcrView";
import { CaptioningView } from "./features/gallery/CaptioningView";
import { BgRemovalView } from "./features/bg-removal/BgRemovalView";
import { ImageImporter } from "./features/gallery/ImageImporter";
import {
  clearImages,
  deleteImage,
  importImages,
  listDuplicates,
  listImages,
  searchImages,
  type ApiImage,
  type DuplicateGroup,
} from "./lib/api";

// shadcn components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/sonner";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/AppSidebar";
import { PageRefreshFrame } from "@/components/PageRefreshFrame";
import { toast } from "sonner";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function App() {
  const [images, setImages] = useState<ApiImage[]>([]);
  const [query, setQuery] = useState("");
  const [statusMessage, setStatusMessage] = useState("Sẵn sàng — tải ảnh lên để bắt đầu.");
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[]>([]);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isMainImporting, setIsMainImporting] = useState(false);
  const [mainImportProgress, setMainImportProgress] = useState<ImageImportProgress>({ total: 0, completed: 0 });

  const location = useLocation();
  const currentPath = location.pathname;

  let activeTitle = "Thư viện & Tìm kiếm";
  if (currentPath === "/duplicates") activeTitle = "Ảnh trùng lặp";
  else if (currentPath === "/ocr") activeTitle = "Trình đọc OCR";
  else if (currentPath === "/captioning") activeTitle = "Mô tả hình ảnh (AI)";
  else if (currentPath === "/bg-removal") activeTitle = "Tách nền AI";

  useEffect(() => {
    listImages()
      .then(setImages)
      .catch((error) => {
        setStatusMessage(`Không thể kết nối API: ${String(error)}`);
      });
  }, []);

  async function handleConfirmClear() {
    if (isClearing) return;

    setIsClearing(true);
    const toastId = toast.loading("Đang xóa thư viện...");
    try {
      await clearImages();
      setImages([]);
      setQuery("");
      setDuplicateGroups([]);
      setStatusMessage("Đã xóa sạch chỉ mục ảnh cục bộ.");
      setIsClearDialogOpen(false);
      toast.success("Đã xóa sạch thư viện.", { id: toastId });
    } catch (error) {
      toast.error(`Không thể xóa thư viện: ${String(error)}`, { id: toastId });
      setStatusMessage(`Xóa thư viện thất bại: ${String(error)}`);
    } finally {
      setIsClearing(false);
    }
  }

  async function handleSemanticSearch() {
    const normalizedQuery = query.trim();
    try {
      const results = normalizedQuery ? await searchImages(normalizedQuery) : await listImages();
      setImages(results);
      setStatusMessage(`Tìm thấy ${results.length} kết quả.`);
    } catch (error) {
      setStatusMessage(`Tìm kiếm thất bại: ${String(error)}`);
    }
  }

  async function refreshMainView() {
    const normalizedQuery = query.trim();
    const results = normalizedQuery ? await searchImages(normalizedQuery) : await listImages();
    setImages(results);
    setStatusMessage(`Đã tải lại thư viện với ${results.length} hình ảnh.`);
  }

  async function refreshImagesView(label: string) {
    const nextImages = await listImages();
    setImages(nextImages);
    setStatusMessage(`Đã tải lại ${label}.`);
  }

  async function refreshDuplicateView() {
    const [nextImages, nextGroups] = await Promise.all([listImages(), listDuplicates()]);
    setImages(nextImages);
    setDuplicateGroups(nextGroups);
    setStatusMessage(`Đã tải lại ảnh trùng lặp: ${nextGroups.length} nhóm.`);
  }

  function handleGroupResolved(groupId: string, deletedImageIds: string[] = []) {
    const deletedIds = new Set(deletedImageIds);
    if (deletedImageIds.length > 0) {
      setImages((prev) => prev.filter((img) => !deletedIds.has(img.id)));
    }
    setDuplicateGroups((prev) =>
      prev.filter((group) => group.id !== groupId && !group.images.some((img) => deletedIds.has(img.id)))
    );
    setStatusMessage(
      deletedImageIds.length > 0
        ? `Đã giải quyết nhóm và xóa ${deletedImageIds.length} ảnh bị loại bỏ.`
        : "Đã giải quyết và xóa nhóm trùng lặp."
    );
  }

  function handleUpdateImage(updatedImage: ApiImage) {
    setImages((prev) => prev.map((img) => img.id === updatedImage.id ? updatedImage : img));
  }

  function handleImagesImported(importedImages: ApiImage[]) {
    setImages((prev) => {
      const importedIds = new Set(importedImages.map((img) => img.id));
      return [...importedImages, ...prev.filter((img) => !importedIds.has(img.id))];
    });
  }

  async function handleMainImport(files: File[]) {
    if (isMainImporting) return;

    setIsMainImporting(true);
    setMainImportProgress({ total: files.length, completed: 0 });
    setStatusMessage("Đang upload ảnh vào thư viện...");
    const toastId = toast.loading(`Đang upload ${files.length} ảnh vào thư viện...`);

    try {
      const imported = await importImages(files);
      handleImagesImported(imported);
      setMainImportProgress({ total: imported.length, completed: imported.length });
      setStatusMessage(`Đã upload ${imported.length} ảnh vào thư viện. Chưa chạy OCR hoặc AI Captioning.`);
      toast.success(`Đã upload ${imported.length} ảnh.`, { id: toastId });
    } catch (error) {
      setStatusMessage(`Upload ảnh thất bại: ${String(error)}`);
      toast.error(`Không thể upload ảnh: ${String(error)}`, { id: toastId });
    } finally {
      setIsMainImporting(false);
    }
  }

  async function handleDeleteImage(image: ApiImage) {
    const toastId = toast.loading(`Đang xóa ${image.fileName}...`);
    try {
      await deleteImage(image.id);
      setImages((prev) => prev.filter((img) => img.id !== image.id));
      setDuplicateGroups((prev) => prev.filter((group) => !group.images.some((img) => img.id === image.id)));
      setStatusMessage(`Đã xóa ảnh ${image.fileName}.`);
      toast.success("Đã xóa ảnh khỏi thư viện.", { id: toastId });
    } catch (error) {
      toast.error(`Không thể xóa ảnh: ${String(error)}`, { id: toastId });
      setStatusMessage(`Xóa ảnh thất bại: ${String(error)}`);
    }
  }

  return (
    <SidebarProvider defaultOpen={true}>
      <AppSidebar
        images={images as any}
        duplicateGroups={duplicateGroups}
        statusMessage={statusMessage}
        onClear={() => setIsClearDialogOpen(true)}
      />

      <SidebarInset>
        {/* ── Top Header ──────────────────────────────── */}
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4 sticky top-0 z-10 bg-background/80 backdrop-blur-md">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="h-4 mx-1" />

          {/* Breadcrumb */}
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Sparkles className="size-3.5" />
            <span>Không gian làm việc</span>
            <span>/</span>
            <span className="text-foreground font-medium capitalize">
              {activeTitle}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {images.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {images.length} hình ảnh
              </Badge>
            )}
          </div>
        </header>

        {/* ── Main Content ──────────────────────────────── */}
        <main className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full space-y-6">
          <Routes>
            <Route path="/" element={
              <PageRefreshFrame onRefresh={refreshMainView} loadingLabel="Đang tải lại thư viện...">
              <div className="space-y-6">
                {/* Stats Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Card className="rounded-lg py-4">
                    <CardHeader className="px-4 pb-0">
                      <CardDescription>Tổng số ảnh</CardDescription>
                      <CardTitle className="text-3xl tabular-nums">{images.length}</CardTitle>
                    </CardHeader>
                  </Card>
                  <Card className="rounded-lg py-4">
                    <CardHeader className="px-4 pb-0">
                      <CardDescription>Vector CLIP</CardDescription>
                      <CardTitle className="text-3xl tabular-nums">
                        {images.filter((img) => img.embeddingReady).length}
                      </CardTitle>
                    </CardHeader>
                  </Card>
                  <Card className="rounded-lg py-4">
                    <CardHeader className="px-4 pb-0">
                      <CardDescription>Bản quét OCR</CardDescription>
                      <CardTitle className="text-3xl tabular-nums">
                        {images.filter((img) => img.ocrText).length}
                      </CardTitle>
                    </CardHeader>
                  </Card>
                </div>

                <ImageImporter
                  isImporting={isMainImporting}
                  progress={mainImportProgress}
                  onImport={handleMainImport}
                  title="Upload ảnh vào thư viện"
                  description="Ảnh tải lên tại đây chỉ được lưu vào thư viện và tạo thumbnail, không chạy OCR hoặc AI Captioning."
                  buttonLabel="Chọn ảnh"
                  processingLabel="Đang upload ảnh"
                  icon={UploadCloud}
                  accentClassName="text-primary"
                />

                {/* Workspace */}
                <div className="space-y-4">
                  <div className="space-y-4">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                        <Input
                          className="pl-9"
                          placeholder="Tìm kiếm thông minh (ví dụ: 'hoàng hôn trên biển', 'hóa đơn'...)"
                          type="search"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSemanticSearch();
                          }}
                        />
                      </div>
                      <Button onClick={handleSemanticSearch} className="shrink-0">
                        <Search className="size-4" />
                        Tìm kiếm
                      </Button>
                    </div>

                    <GalleryGrid
                      images={images}
                      searchQuery={query}
                      onDeleteImage={handleDeleteImage}
                      onUpdateImage={handleUpdateImage}
                    />
                  </div>
                </div>
              </div>
              </PageRefreshFrame>
            } />

            <Route path="/gallery" element={<Navigate to="/" replace />} />

            <Route path="/duplicates" element={
              <PageRefreshFrame onRefresh={refreshDuplicateView} loadingLabel="Đang tải lại ảnh trùng lặp...">
              <div className="space-y-6">
                <DuplicatePanel
                  onGroupsLoaded={setDuplicateGroups}
                  onStatusChange={setStatusMessage}
                  imageCount={images.length}
                />
                <DuplicateGroups groups={duplicateGroups} onGroupResolved={handleGroupResolved} />
              </div>
              </PageRefreshFrame>
            } />

            <Route path="/ocr" element={
              <PageRefreshFrame onRefresh={() => refreshImagesView("Trình đọc OCR")} loadingLabel="Đang tải lại OCR view...">
              <OcrView
                images={images}
                onImagesImported={handleImagesImported}
                onUpdateImage={handleUpdateImage}
                onStatusChange={setStatusMessage}
              />
              </PageRefreshFrame>
            } />

            <Route path="/captioning" element={
              <PageRefreshFrame onRefresh={() => refreshImagesView("Mô tả hình ảnh AI")} loadingLabel="Đang tải lại Captioning view...">
              <CaptioningView
                images={images}
                onImagesImported={handleImagesImported}
                onUpdateImage={handleUpdateImage}
                onStatusChange={setStatusMessage}
              />
              </PageRefreshFrame>
            } />

            <Route path="/bg-removal" element={
              <PageRefreshFrame onRefresh={() => refreshImagesView("Tách nền AI")} loadingLabel="Đang tải lại Tách nền AI...">
              <BgRemovalView
                onStatusChange={setStatusMessage}
                onRefreshGallery={async () => {
                  const nextImages = await listImages();
                  setImages(nextImages);
                }}
              />
              </PageRefreshFrame>
            } />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </SidebarInset>

      <Dialog open={isClearDialogOpen} onOpenChange={setIsClearDialogOpen}>
        <DialogContent className="border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xóa toàn bộ thư viện?</DialogTitle>
            <DialogDescription>
              Thao tác này sẽ xóa toàn bộ chỉ mục ảnh cục bộ và các nhóm trùng lặp đã quét.
              Hành động này không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={isClearing}>
                Hủy
              </Button>
            </DialogClose>
            <Button variant="destructive" onClick={handleConfirmClear} disabled={isClearing}>
              {isClearing ? "Đang xóa..." : "Xóa thư viện"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Toaster richColors position="top-right" />
    </SidebarProvider>
  );
}

export default App;
