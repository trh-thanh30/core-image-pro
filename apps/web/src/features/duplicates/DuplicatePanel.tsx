import { useState } from "react";
import type { DuplicateGroup } from "../../lib/api";
import { scanDuplicates, listDuplicates } from "../../lib/api";
import { SlidersHorizontal, RefreshCw, Info, Layers } from "lucide-react";

interface DuplicatePanelProps {
  onGroupsLoaded: (groups: DuplicateGroup[]) => void;
  onStatusChange: (message: string) => void;
  imageCount: number;
}

export function DuplicatePanel({ onGroupsLoaded, onStatusChange, imageCount }: DuplicatePanelProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [threshold, setThreshold] = useState(0.85);

  const thresholdLabels: Record<string, string> = {
    "0.95": "Chỉ ảnh trùng lặp hoàn toàn",
    "0.90": "Rất giống nhau",
    "0.85": "Giống nhau (khuyên dùng)",
    "0.80": "Tương tự",
  };

  async function handleScan() {
    setIsScanning(true);
    onStatusChange("Đang vector hóa ảnh thiếu dữ liệu và quét ảnh trùng lặp…");

    try {
      const groups = await scanDuplicates(threshold);
      onGroupsLoaded(groups);
      onStatusChange(
        groups.length > 0
          ? `Tìm thấy ${groups.length} nhóm ảnh trùng/tương tự nhau.`
          : "Không tìm thấy ảnh trùng lặp nào ở ngưỡng này."
      );
    } catch (error) {
      onStatusChange(`Quét thất bại: ${String(error)}`);
    } finally {
      setIsScanning(false);
    }
  }

  async function handleLoadCached() {
    try {
      const groups = await listDuplicates();
      onGroupsLoaded(groups);
      onStatusChange(`Đã tải ${groups.length} nhóm đã lưu từ trước.`);
    } catch (error) {
      onStatusChange(`Không thể tải các nhóm trùng lặp đã lưu: ${String(error)}`);
    }
  }

  const closestLabel = Object.keys(thresholdLabels).reduce((prev, curr) =>
    Math.abs(Number(curr) - threshold) < Math.abs(Number(prev) - threshold) ? curr : prev
  );

  return (
    <div className="bg-card border border-border rounded-xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
            <Layers className="h-5 w-5 text-muted-foreground" />
            Tìm ảnh trùng lặp
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Phát hiện ảnh trùng lặp bằng vector CLIP; ảnh chưa vector hóa sẽ được xử lý tự động khi quét.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            className="px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
            type="button"
            disabled={isScanning || imageCount < 2}
            onClick={handleScan}
          >
            {isScanning ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Đang quét...
              </>
            ) : (
              <>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Quét ảnh trùng
              </>
            )}
          </button>

          <button 
            className="px-4 py-2 bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold rounded-lg border border-border transition-colors cursor-pointer" 
            type="button" 
            onClick={handleLoadCached}
          >
            Tải quét cũ
          </button>
        </div>
      </div>

      <div className="border-t border-border pt-5 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
        {/* Slider Controls */}
        <div className="md:col-span-2 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <label htmlFor="threshold-slider" className="font-semibold text-foreground">
              Ngưỡng tương đồng
            </label>
            <span className="bg-muted border border-border text-foreground px-2 py-0.5 rounded text-xs font-semibold">
              Khớp {(threshold * 100).toFixed(0)}%
            </span>
          </div>
          
          <input
            id="threshold-slider"
            className="w-full h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-foreground"
            type="range"
            min="0.80"
            max="0.99"
            step="0.01"
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
        </div>

        {/* Informative Label */}
        <div className="bg-muted/40 border border-border rounded-lg p-3 flex items-start gap-2 text-muted-foreground">
          <Info className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-foreground block uppercase">Độ nhạy quét</span>
            <span className="text-xs text-muted-foreground leading-relaxed">{thresholdLabels[closestLabel] ?? ""}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
export default DuplicatePanel;
