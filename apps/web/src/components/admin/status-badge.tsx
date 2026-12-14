// 状態・結果の Badge。色だけで区別しないよう、必ず文字も表示する。
import { Badge } from "@/components/ui/badge";
import {
  EVENT_STATUS_LABELS,
  labelOf,
  RESULT_LABELS,
  USER_STATUS_LABELS,
} from "@/lib/admin/labels";

type Variant = "default" | "secondary" | "destructive" | "outline";

const USER_STATUS_VARIANTS: Record<string, Variant> = {
  invited: "outline",
  active: "default",
  disabled: "secondary",
};
const RESULT_VARIANTS: Record<string, Variant> = { success: "outline", failure: "destructive" };
const EVENT_STATUS_VARIANTS: Record<string, Variant> = {
  started: "outline",
  succeeded: "default",
  failed: "destructive",
};

export function UserStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={USER_STATUS_VARIANTS[status] ?? "outline"}>
      {labelOf(USER_STATUS_LABELS, status)}
    </Badge>
  );
}

export function ResultBadge({ result }: { result: string }) {
  return (
    <Badge variant={RESULT_VARIANTS[result] ?? "outline"}>{labelOf(RESULT_LABELS, result)}</Badge>
  );
}

export function EventStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={EVENT_STATUS_VARIANTS[status] ?? "outline"}>
      {labelOf(EVENT_STATUS_LABELS, status)}
    </Badge>
  );
}
