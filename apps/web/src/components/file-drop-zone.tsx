"use client";

// ファイルのアップロードエリア（ドラッグ&ドロップとクリックで選ぶ）。ライブラリは使わず、ブラウザ標準の機能で作る。
// エリアは <label> で、中のファイルの入力は見た目だけ隠す（キーボードの Enter・Space とスクリーンリーダーで使える）。
// 複数のファイルをドロップしたときは、最初の 1 つだけを使う。ファイルの形式はここでは確かめない（使う側で中身を確かめる）。
import { FileTextIcon, UploadIcon } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { cn } from "@/lib/utils";

/** ファイルの大きさの表示（KB。1 KB 未満はバイト） */
function formatSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} バイト` : `${(bytes / 1024).toFixed(1)} KB`;
}

export function FileDropZone({
  id,
  accept,
  file,
  onFileChange,
  disabled = false,
  prompt,
  description,
}: {
  id: string;
  accept?: string;
  file: File | undefined;
  onFileChange: (file: File | undefined) => void;
  disabled?: boolean;
  /** 何も選んでいないときの案内（例: 「CSV ファイルをここにドラッグ&ドロップ」） */
  prompt: string;
  /** 補足（例: 大きさの上限） */
  description?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (disabled) return;
    event.dataTransfer.dropEffect = "copy";
    setDragging(true);
  };

  const onDragLeave = (event: DragEvent<HTMLLabelElement>) => {
    // 中の要素に移ったときは、エリアから出ていない
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragging(false);
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = event.dataTransfer.files[0];
    if (!dropped) return;
    // クリックで選んだファイルが残らないよう、入力の値を消す
    if (inputRef.current) inputRef.current.value = "";
    onFileChange(dropped);
  };

  return (
    <label
      htmlFor={id}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors",
        "hover:bg-muted/50 has-[:focus-visible]:border-ring has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
        dragging ? "border-primary bg-primary/5" : "border-input",
        disabled && "pointer-events-none opacity-50",
      )}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => onFileChange(event.target.files?.[0])}
      />
      {file ? (
        <>
          <FileTextIcon className="size-8 text-muted-foreground" aria-hidden />
          <span className="text-sm font-medium break-all">{file.name}</span>
          <span className="text-xs text-muted-foreground">{formatSize(file.size)}</span>
          <span className="text-xs text-muted-foreground">
            ほかのファイルにするときは、ドラッグ&ドロップするか、クリックして選び直してください
          </span>
        </>
      ) : (
        <>
          <UploadIcon className="size-8 text-muted-foreground" aria-hidden />
          <span className="text-sm font-medium">{prompt}</span>
          <span className="text-sm text-muted-foreground">
            または{" "}
            <span className="text-primary underline-offset-4">クリックしてファイルを選ぶ</span>
          </span>
          {description && <span className="text-xs text-muted-foreground">{description}</span>}
        </>
      )}
    </label>
  );
}
