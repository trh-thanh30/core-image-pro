import type { DuplicateGroup } from "../../lib/api";
import { DuplicateCard } from "./DuplicateCard";
import { Sparkles } from "lucide-react";

interface DuplicateGroupsProps {
  groups: DuplicateGroup[];
  onGroupResolved: (groupId: string, deletedImageIds: string[]) => void;
}

export function DuplicateGroups({ groups, onGroupResolved }: DuplicateGroupsProps) {
  if (groups.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-12 flex flex-col items-center justify-center text-center max-w-lg mx-auto mt-8">
        <div className="h-12 w-12 rounded-xl bg-muted border border-border flex items-center justify-center text-muted-foreground mb-4 shadow-sm">
          <Sparkles className="h-6 w-6" />
        </div>
        <h3 className="text-sm font-semibold text-foreground">Không có nhóm ảnh trùng lặp</h3>
        <p className="text-xs text-muted-foreground mt-2 max-w-[280px] leading-normal">
          Hãy thực hiện quét để gom nhóm các ảnh trùng lặp hoặc tương tự trong thư viện của bạn.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground uppercase">
            Đã phát hiện {groups.length} nhóm trùng lặp
          </h3>
          <p className="text-xs text-muted-foreground mt-1">Xem xét các ảnh trùng lặp bên dưới và chọn ảnh muốn giữ lại.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {groups.map((group) => (
          <DuplicateCard
            key={group.id}
            group={group}
            onResolved={(deletedImageIds) => onGroupResolved(group.id, deletedImageIds)}
          />
        ))}
      </div>
    </div>
  );
}
export default DuplicateGroups;
