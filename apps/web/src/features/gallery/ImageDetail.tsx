import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  Bot,
  Check,
  Copy,
  FileText,
  HelpCircle,
  Layers,
  RefreshCw,
  Sparkles,
  Tag,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { type ApiImage, reprocessImageAnalysis, reprocessImageOcr } from '../../lib/api';
import { NgrokImage } from '@/components/ui/NgrokImage';

interface ImageDetailProps {
  image: ApiImage;
  searchQuery?: string;
  mode?: 'full' | 'ocr' | 'captioning';
  onClose: () => void;
  onUpdate?: (updatedImage: ApiImage) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function highlightText(text: string, query: string): string {
  if (!query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(
    new RegExp(`(${escaped})`, 'gi'),
    '<mark class="bg-yellow-500/20 text-yellow-300 px-0.5 rounded">$1</mark>'
  );
}

function _normalize_text(text: string): string {
  return text.toLowerCase().trim();
}

function getImageTypeLabel(type?: string | null): string {
  if (!type) return 'Chưa phân loại';
  switch (type.toLowerCase()) {
    case 'photo':
      return 'Hình chụp';
    case 'screenshot':
      return 'Ảnh chụp màn hình';
    case 'diagram':
      return 'Sơ đồ';
    case 'illustration':
      return 'Hình minh họa';
    case 'document':
      return 'Tài liệu / Văn bản';
    default:
      return type;
  }
}

function getReasonInfo(reason?: string | null): { icon: ReactNode; label: string } {
  switch (reason) {
    case 'visual':
      return { icon: <Sparkles className="h-4 w-4 text-purple-400" />, label: 'Khớp hình ảnh' };
    case 'ocr':
      return { icon: <FileText className="h-4 w-4 text-blue-400" />, label: 'Khớp chữ OCR' };
    case 'caption':
      return { icon: <Bot className="h-4 w-4 text-pink-400" />, label: 'Khớp mô tả AI' };
    case 'tag':
      return { icon: <Tag className="h-4 w-4 text-emerald-400" />, label: 'Khớp nhãn đối tượng' };
    case 'image_type':
      return { icon: <Layers className="h-4 w-4 text-indigo-400" />, label: 'Khớp định dạng ảnh' };
    case 'metadata':
      return { icon: <Tag className="h-4 w-4 text-amber-400" />, label: 'Khớp thuộc tính' };
    default:
      return {
        icon: <HelpCircle className="h-4 w-4 text-muted-foreground" />,
        label: 'Khớp thông minh',
      };
  }
}

export function ImageDetail({
  image,
  searchQuery,
  mode = 'full',
  onClose,
  onUpdate,
}: ImageDetailProps) {
  const [localImage, setLocalImage] = useState<ApiImage>(image);
  const [showOcrOverlay, setShowOcrOverlay] = useState(true);
  const [hoveredBlockIndex, setHoveredBlockIndex] = useState<number | null>(null);
  const [copiedBlockIndex, setCopiedBlockIndex] = useState<number | null>(null);
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [isReprocessingAi, setIsReprocessingAi] = useState(false);
  const [activeOcrTab, setActiveOcrTab] = useState<'text' | 'blocks'>('text');

  useEffect(() => {
    setLocalImage(image);
  }, [image]);

  const matchInfo = getReasonInfo(localImage.reason);
  const showOcrSection = mode === 'full' || mode === 'ocr';
  const showAiSection = mode === 'full' || mode === 'captioning';
  const showFileMetadata = mode === 'full';
  const showAnalysisMetadata = mode === 'full' || mode === 'captioning';
  const detailLabel =
    mode === 'ocr'
      ? 'Trình đọc OCR'
      : mode === 'captioning'
        ? 'Phân tích hình ảnh AI'
        : 'Thuộc tính hình ảnh';

  const handleReprocessOcr = async () => {
    if (isReprocessing) return;
    setIsReprocessing(true);
    const toastId = toast.loading('Đang quét lại OCR...');
    try {
      const updated = await reprocessImageOcr(localImage.id);
      setLocalImage(updated);
      if (onUpdate) {
        onUpdate(updated);
      }
      toast.success('Đã quét lại OCR.', { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error(`Không thể quét lại OCR: ${String(err)}`, { id: toastId });
    } finally {
      setIsReprocessing(false);
    }
  };

  const handleReprocessAi = async () => {
    if (isReprocessingAi) return;
    setIsReprocessingAi(true);
    const toastId = toast.loading('Đang phân tích hình ảnh bằng AI...');
    try {
      const updated = await reprocessImageAnalysis(localImage.id);
      setLocalImage(updated);
      if (onUpdate) {
        onUpdate(updated);
      }
      toast.success('Đã phân tích lại AI.', { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error(`Không thể phân tích lại AI: ${String(err)}`, { id: toastId });
    } finally {
      setIsReprocessingAi(false);
    }
  };

  const handleCopyBlockText = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    toast.success('Đã sao chép đoạn văn bản.');
    setCopiedBlockIndex(idx);
    setTimeout(() => {
      setCopiedBlockIndex(null);
    }, 1000);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-6xl gap-0 overflow-hidden border-border bg-card p-0 shadow-2xl sm:max-w-5xl">
        <DialogTitle className="sr-only">{localImage.fileName}</DialogTitle>
        <div className="max-h-[90vh] overflow-y-auto flex flex-col md:flex-row">
          {/* Image Preview Left Column */}
          <div className="md:w-1/2 bg-muted/30 p-6 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-border min-h-[40vh] md:min-h-[60vh]">
            <div
              className="relative rounded-lg overflow-hidden border border-border shadow-md select-none group flex items-center justify-center bg-muted/50"
              style={{
                aspectRatio: `${localImage.width} / ${localImage.height}`,
                maxWidth: '100%',
                maxHeight: '60vh',
              }}
            >
              <NgrokImage
                alt={localImage.fileName}
                src={localImage.thumbnailUrl}
                className="w-full h-full object-cover"
              />
              {/* The OCR Boxes Overlay */}
              {showOcrSection &&
                showOcrOverlay &&
                localImage.ocrBlocks &&
                localImage.ocrBlocks.length > 0 && (
                  <div className="absolute inset-0 pointer-events-auto">
                    {localImage.ocrBlocks.map((block, idx) => {
                      const xs = block.box.map((p) => p[0]);
                      const ys = block.box.map((p) => p[1]);
                      const minX = Math.min(...xs);
                      const maxX = Math.max(...xs);
                      const minY = Math.min(...ys);
                      const maxY = Math.max(...ys);

                      const left = (minX / localImage.width) * 100;
                      const top = (minY / localImage.height) * 100;
                      const width = ((maxX - minX) / localImage.width) * 100;
                      const height = ((maxY - minY) / localImage.height) * 100;

                      const isHovered = hoveredBlockIndex === idx;

                      return (
                        <div
                          key={idx}
                          className={`absolute border transition-all rounded-[2px] cursor-pointer group/box ${
                            isHovered
                              ? 'border-emerald-400 bg-emerald-500/25 ring-2 ring-emerald-500/20 z-20 scale-[1.02] shadow-lg'
                              : 'border-blue-500/25 bg-blue-500/5 hover:border-blue-400 hover:bg-blue-400/15 hover:z-10'
                          }`}
                          style={{
                            left: `${left}%`,
                            top: `${top}%`,
                            width: `${width}%`,
                            height: `${height}%`,
                          }}
                          onMouseEnter={() => setHoveredBlockIndex(idx)}
                          onMouseLeave={() => setHoveredBlockIndex(null)}
                          onClick={() => handleCopyBlockText(block.text, idx)}
                          title={`Nhấp để sao chép: "${block.text}" (${Math.round(block.confidence)}% tin cậy)`}
                        >
                          {/* Floating Tooltip */}
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover/box:flex flex-col items-center z-30">
                            <div className="bg-popover border border-border px-2.5 py-1 rounded shadow-xl whitespace-nowrap text-xs text-popover-foreground flex items-center gap-1.5">
                              <span className="font-semibold max-w-[150px] truncate">
                                {block.text}
                              </span>
                              <span className="border-l border-border pl-1.5 font-mono text-xs text-emerald-600 dark:text-emerald-400">
                                {Math.round(block.confidence)}%
                              </span>
                            </div>
                            <div className="w-1.5 h-1.5 bg-popover border-r border-b border-border rotate-45 -mt-[4px]"></div>
                          </div>

                          {/* Copy indicator */}
                          {copiedBlockIndex === idx && (
                            <div className="absolute inset-0 bg-emerald-500/40 flex items-center justify-center pointer-events-none rounded-[2px] transition-opacity duration-300">
                              <Check className="h-3.5 w-3.5 text-emerald-200 stroke-[3]" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
            </div>

            {/* Overlay Toggle Controls */}
            {showOcrSection && localImage.ocrBlocks && localImage.ocrBlocks.length > 0 && (
              <div className="flex items-center gap-2 mt-4 bg-card border border-border px-3 py-1.5 rounded-lg shadow-sm">
                <span className="text-xs text-muted-foreground uppercase font-semibold">
                  Lớp hiển thị:
                </span>
                <button
                  className={`px-3 py-1 rounded-md text-xs font-semibold border transition-all cursor-pointer ${
                    showOcrOverlay
                      ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100 dark:bg-blue-600/10 dark:border-blue-500/30 dark:text-blue-400 dark:hover:bg-blue-600/20'
                      : 'bg-muted border-border text-muted-foreground hover:bg-muted/80 hover:text-foreground'
                  }`}
                  onClick={() => setShowOcrOverlay(!showOcrOverlay)}
                >
                  {showOcrOverlay ? 'Ẩn khung văn bản' : 'Hiện khung văn bản'}
                </button>
              </div>
            )}
          </div>

          {/* Metadata & Actions Right Column */}
          <div className="md:w-1/2 p-6 flex flex-col space-y-5 justify-between max-h-[90vh] overflow-y-auto">
            <div className="space-y-5">
              {/* Header info */}
              <div>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3
                    className="text-sm font-semibold text-foreground pr-8 line-clamp-2 leading-snug"
                    title={localImage.fileName}
                  >
                    {localImage.fileName}
                  </h3>
                  {showAnalysisMetadata && localImage.imageType && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-600/10 dark:text-blue-400">
                      {getImageTypeLabel(localImage.imageType)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1 uppercase font-semibold">
                  {detailLabel}
                </p>
              </div>

              {/* Info Grid */}
              {showFileMetadata && (
                <div className="grid grid-cols-2 gap-4 border-t border-b border-border py-4">
                  <div>
                    <span className="text-xs text-muted-foreground font-semibold uppercase block">
                      Độ phân giải
                    </span>
                    <span className="text-xs text-foreground font-medium block mt-0.5">
                      {localImage.width}×{localImage.height}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground font-semibold uppercase block">
                      Kích thước
                    </span>
                    <span className="text-xs text-foreground font-medium block mt-0.5">
                      {formatFileSize(localImage.fileSize)}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground font-semibold uppercase block">
                      Định dạng
                    </span>
                    <span className="text-xs text-foreground font-medium block mt-0.5">
                      {localImage.fileType.split('/')[1]?.toUpperCase() ?? localImage.fileType}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground font-semibold uppercase block">
                      Trạng thái chỉ mục
                    </span>
                    <span className="text-xs text-foreground font-medium  mt-0.5 flex items-center gap-1.5">
                      {localImage.embeddingReady ? (
                        <>
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                          <span className="text-emerald-400 font-semibold">Đã chỉ mục</span>
                        </>
                      ) : (
                        <>
                          <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground"></span>
                          <span className="text-muted-foreground font-semibold">
                            Chưa tạo vector
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              )}

              {/* Color Palette */}
              {showAnalysisMetadata &&
                localImage.dominantColors &&
                localImage.dominantColors.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs text-muted-foreground font-semibold uppercase block">
                      Bảng màu chủ đạo (Color Palette)
                    </span>
                    <div className="flex items-center gap-2">
                      {localImage.dominantColors.map((color, idx) => (
                        <div
                          key={idx}
                          className="group/color relative h-8 w-8 rounded-full border border-border shadow-sm cursor-pointer transition-transform hover:scale-110 active:scale-95"
                          style={{ backgroundColor: color }}
                          onClick={() => {
                            navigator.clipboard.writeText(color);
                            toast.success(`Đã sao chép mã màu ${color}`);
                          }}
                          title={`Nhấp để sao chép: ${color}`}
                        >
                          <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover/color:block bg-popover border border-border text-xs text-popover-foreground px-1.5 py-0.5 rounded font-mono shadow-md whitespace-nowrap">
                            {color}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Tags Badges */}
              {showAnalysisMetadata && localImage.tags && localImage.tags.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs text-muted-foreground font-semibold uppercase block">
                    Nhãn nhận diện (AI Tags)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {localImage.tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border transition-colors ${
                          searchQuery && _normalize_text(searchQuery) === _normalize_text(tag)
                            ? 'border-emerald-300 text-emerald-700 bg-emerald-50 dark:border-emerald-500/50 dark:text-emerald-400 dark:bg-emerald-950/20'
                            : 'border-border text-muted-foreground bg-muted/40 hover:text-foreground hover:border-foreground/20'
                        }`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Match Score Display */}
              {showFileMetadata && localImage.score != null && localImage.score > 0 && (
                <div className="p-3.5 bg-muted/40 border border-border rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {matchInfo.icon}
                    <span className="text-sm font-medium text-foreground">{matchInfo.label}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-foreground">
                      {Math.round(localImage.score * 100)}%
                    </span>
                    <span className="text-xs text-muted-foreground block uppercase">
                      Độ tương thích
                    </span>
                  </div>
                </div>
              )}

              {/* AI Image Caption Box */}
              {showAiSection && (
                <div className="space-y-3 border border-border rounded-lg p-4 bg-muted/20">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground font-semibold uppercase flex items-center gap-1.5">
                      <Bot className="h-3.5 w-3.5 text-purple-400" />
                      Phân tích hình ảnh AI
                    </span>
                    <button
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 transition-all cursor-pointer dark:bg-purple-600/10 dark:hover:bg-purple-600/20 dark:text-purple-400 dark:border-purple-500/30 ${
                        isReprocessingAi ? 'animate-pulse pointer-events-none opacity-50' : ''
                      }`}
                      onClick={handleReprocessAi}
                      title="Phân tích lại hình ảnh bằng AI (Florence-2 / Gemini)"
                      type="button"
                    >
                      <RefreshCw
                        className={`h-2.5 w-2.5 ${isReprocessingAi ? 'animate-spin' : ''}`}
                      />
                      Phân tích nội dung hình ảnh
                    </button>
                  </div>

                  {localImage.caption && (
                    <div className="space-y-1">
                      <span className="text-xs text-muted-foreground font-semibold uppercase block">
                        Mô tả tóm tắt
                      </span>
                      <div className="bg-purple-50 border border-purple-200 rounded-md p-3 text-sm text-purple-900 font-medium italic leading-6 dark:bg-purple-950/10 dark:border-purple-900/20 dark:text-purple-200/90">
                        "
                        {searchQuery ? (
                          <span
                            dangerouslySetInnerHTML={{
                              __html: highlightText(localImage.caption, searchQuery),
                            }}
                          />
                        ) : (
                          localImage.caption
                        )}
                        "
                      </div>
                    </div>
                  )}

                  {localImage.detailedCaption && (
                    <div className="space-y-1">
                      <span className="text-xs text-muted-foreground font-semibold uppercase block">
                        Mô tả chi tiết
                      </span>
                      <div className="bg-card border border-border rounded-md p-3 text-sm text-foreground leading-6">
                        {searchQuery ? (
                          <span
                            dangerouslySetInnerHTML={{
                              __html: highlightText(localImage.detailedCaption, searchQuery),
                            }}
                          />
                        ) : (
                          localImage.detailedCaption
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* OCR Extracted Text Section */}
              {showOcrSection && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground font-semibold uppercase flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                      Văn bản OCR trích xuất (EasyOCR)
                    </span>
                    <div className="flex items-center gap-2">
                      {localImage.ocrConfidence != null && localImage.ocrConfidence > 0 && (
                        <span className="bg-muted border border-border text-muted-foreground px-1.5 py-0.5 rounded text-xs font-semibold">
                          Tin cậy: {localImage.ocrConfidence.toFixed(0)}%
                        </span>
                      )}
                      <button
                        className={`p-1 rounded bg-muted text-xs hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-colors border border-border flex items-center justify-center cursor-pointer `}
                        onClick={handleReprocessOcr}
                        title="Quét lại OCR bằng EasyOCR"
                        type="button"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isReprocessing ? 'animate-spin pointer-events-none opacity-50' : ''}`}
                        />
                        Chạy OCR
                      </button>
                    </div>
                  </div>

                  {localImage.ocrText ? (
                    <div className="border border-border rounded-lg bg-card overflow-hidden">
                      {/* Tab Headers */}
                      <div className="flex border-b border-border bg-muted/40 px-2 py-1">
                        <button
                          className={`px-3 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${activeOcrTab === 'text' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                          onClick={() => setActiveOcrTab('text')}
                          type="button"
                        >
                          Dạng văn bản
                        </button>
                        {localImage.ocrBlocks && localImage.ocrBlocks.length > 0 && (
                          <button
                            className={`px-3 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${activeOcrTab === 'blocks' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                            onClick={() => setActiveOcrTab('blocks')}
                            type="button"
                          >
                            Khung chi tiết ({localImage.ocrBlocks.length})
                          </button>
                        )}
                      </div>

                      {/* Tab Body */}
                      <div className="p-3">
                        {activeOcrTab === 'text' ? (
                          <div
                            className="text-sm text-foreground font-normal max-h-full overflow-y-auto leading-6 whitespace-pre-wrap select-text"
                            dangerouslySetInnerHTML={{
                              __html: searchQuery
                                ? highlightText(localImage.ocrText, searchQuery)
                                : localImage.ocrText,
                            }}
                          />
                        ) : (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {localImage.ocrBlocks?.map((block, idx) => (
                              <div
                                key={idx}
                                className={`flex items-center justify-between p-2 rounded-md border text-sm transition-all cursor-pointer ${
                                  hoveredBlockIndex === idx
                                    ? 'bg-muted border-border text-foreground shadow-sm'
                                    : 'bg-card border-border text-muted-foreground hover:bg-muted/60 hover:border-foreground/20'
                                }`}
                                onMouseEnter={() => setHoveredBlockIndex(idx)}
                                onMouseLeave={() => setHoveredBlockIndex(null)}
                                onClick={() => handleCopyBlockText(block.text, idx)}
                                title="Nhấp để sao chép"
                              >
                                <span className="font-medium truncate max-w-[75%] select-text">
                                  {block.text}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-xs font-semibold px-1 py-0.5 rounded-sm ${
                                      block.confidence >= 80
                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400'
                                        : block.confidence >= 50
                                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400'
                                          : 'bg-red-50 text-red-700 dark:bg-red-950/80 dark:text-red-400'
                                    }`}
                                  >
                                    {Math.round(block.confidence)}%
                                  </span>
                                  {copiedBlockIndex === idx ? (
                                    <Check className="h-3 w-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-muted/40 border border-border rounded-lg p-4 text-center">
                      <span className="text-xs text-muted-foreground">
                        Không phát hiện thấy chữ in hoặc chữ viết tay.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export default ImageDetail;
