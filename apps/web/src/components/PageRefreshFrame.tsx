import { type ReactNode, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface PageRefreshFrameProps {
  children: ReactNode;
  label?: string;
  loadingLabel?: string;
  className?: string;
  onRefresh: () => Promise<void> | void;
}

export function PageRefreshFrame({
  children,
  label = "Tải lại",
  loadingLabel = "Đang tải lại view...",
  className,
  onRefresh,
}: PageRefreshFrameProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function handleRefresh() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefresh();
    } catch (error) {
      toast.error(`Không thể tải lại view: ${String(error)}`);
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <section className={cn("relative space-y-4", className)}>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isRefreshing}
        >
          <RefreshCw className={cn("size-4", isRefreshing && "animate-spin")} />
          {label}
        </Button>
      </div>

      <div className="relative">
        {children}
        {isRefreshing && (
          <div className="absolute inset-0 z-40 flex min-h-64 items-center justify-center rounded-xl border border-border bg-background/70 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-5 py-4 shadow-lg">
              <RefreshCw className="size-5 animate-spin text-primary" />
              <span className="text-sm font-medium text-foreground">{loadingLabel}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default PageRefreshFrame;
