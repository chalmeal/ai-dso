// フォームの上に出す完了・エラーのメッセージ。
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function FormMessage({ type, text }: { type: "success" | "error"; text: string }) {
  return (
    <Alert
      variant={type === "error" ? "destructive" : "default"}
      role={type === "error" ? "alert" : "status"}
    >
      {type === "error" ? <CircleAlertIcon /> : <CircleCheckIcon />}
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  );
}
