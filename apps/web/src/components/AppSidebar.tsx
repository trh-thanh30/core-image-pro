import { useTheme } from '@/components/ThemeProvider';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from '@/components/ui/sidebar';
import type { DuplicateGroup } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  Bot,
  Database,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Moon,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

interface AppSidebarProps {
  images: { length: number; filter: (...args: any[]) => any[] };
  duplicateGroups: DuplicateGroup[];
  statusMessage: string;
  onClear: () => void;
}

export function AppSidebar({ images, duplicateGroups, statusMessage, onClear }: AppSidebarProps) {
  const { theme, setTheme } = useTheme();
  const location = useLocation();
  const currentPath = location.pathname;
  const embCount = images.filter((img: any) => img.embeddingReady).length;
  const ocrCount = images.filter((img: any) => img.ocrText).length;

  return (
    <Sidebar collapsible="icon">
      {/* ── Brand Header ─────────────────────────────── */}
      <SidebarHeader>
        <SidebarMenu className=" overflow-x-hidden">
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Thư viện AI Cá nhân" asChild>
              <div className="flex items-center gap-2.5 cursor-default">
                <div className="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground shadow-sm shrink-0">
                  <Sparkles className="size-4 animate-float" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-tight text-sidebar-foreground truncate">
                    Thư viện AI Cá nhân
                  </p>
                  <p className="text-xs text-muted-foreground truncate">v1.2.0 · Cục bộ</p>
                </div>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarSeparator />

      {/* ── Navigation ────────────────────────────────── */}
      <SidebarContent className="overflow-x-hidden">
        <SidebarGroup>
          <SidebarGroupLabel>Không gian làm việc</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={currentPath === '/' || currentPath === '/gallery'}
                  tooltip="Thư viện & Tìm kiếm"
                  asChild
                >
                  <Link to="/">
                    <ImageIcon />
                    <span>Thư viện & Tìm kiếm</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={currentPath === '/duplicates'}
                  tooltip="Phát hiện ảnh trùng"
                  asChild
                >
                  <Link to="/duplicates">
                    <Layers />
                    <span>Ảnh trùng lặp</span>
                    {duplicateGroups.length > 0 && (
                      <SidebarMenuBadge>{duplicateGroups.length}</SidebarMenuBadge>
                    )}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={currentPath === '/ocr'}
                  tooltip="Trình đọc OCR"
                  asChild
                >
                  <Link to="/ocr">
                    <FileText />
                    <span>Trình đọc OCR</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={currentPath === '/captioning'}
                  tooltip="Mô tả hình ảnh (AI)"
                  asChild
                >
                  <Link to="/captioning">
                    <Bot />
                    <span>Mô tả hình ảnh (AI)</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={currentPath === '/bg-removal'}
                  tooltip="Tách nền AI"
                  asChild
                >
                  <Link to="/bg-removal">
                    <Sparkles />
                    <span>Tách nền AI</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />

        {/* ── Stats Group ─────────────────────────────── */}
        <SidebarGroup>
          <SidebarGroupLabel>Thống kê thư viện</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground/70">
                  <ImageIcon className="size-4 shrink-0" />
                  <span className="flex-1 truncate">Tổng số ảnh</span>
                  <span className="text-xs font-medium tabular-nums text-sidebar-foreground">
                    {images.length}
                  </span>
                </div>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground/70">
                  <Database className="size-4 shrink-0" />
                  <span className="flex-1 truncate">Đã vector hóa</span>
                  <span className="text-xs font-medium tabular-nums text-sidebar-foreground">
                    {embCount}
                  </span>
                </div>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground/70">
                  <FileText className="size-4 shrink-0" />
                  <span className="flex-1 truncate">Đã quét OCR</span>
                  <span className="text-xs font-medium tabular-nums text-sidebar-foreground">
                    {ocrCount}
                  </span>
                </div>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarSeparator />

      {/* ── Footer ────────────────────────────────────── */}
      <SidebarFooter>
        {/* Status Monitor */}
        <div className="mx-2 rounded-lg border bg-sidebar-accent/40 p-3 space-y-1.5 group-data-[collapsible=icon]:hidden">
          <div className="flex items-center gap-2">
            <span className="relative flex size-2 shrink-0">
              <span className="absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500 animate-pulse-dot" />
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              Trạng thái AI Core
            </span>
          </div>
          <p
            className="text-xs text-muted-foreground line-clamp-2 leading-relaxed"
            title={statusMessage}
          >
            {statusMessage}
          </p>
        </div>

        {/* Storage Path */}
        <div className="mx-2 flex items-center gap-1.5 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          <FolderOpen className="size-3 shrink-0" />
          <span className="truncate">~/.cache/private-gallery</span>
        </div>

        <SidebarSeparator />

        {/* Actions */}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={theme === 'dark' ? 'Chuyển sang Chế độ sáng' : 'Chuyển sang Chế độ tối'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun /> : <Moon />}
              <span>{theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Xóa toàn bộ thư viện"
              className={cn(
                'text-destructive hover:text-destructive hover:bg-destructive/10',
                images.length === 0 && 'opacity-40 pointer-events-none'
              )}
              onClick={onClear}
            >
              <Trash2 />
              <span>Xóa thư viện</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
