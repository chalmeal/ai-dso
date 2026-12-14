"use client";

// ユーザー登録の「CSV」タブ（ファイルの選択 → 確認 → 結果）。設計書: docs/spec/screen/user-import.md
import { DownloadIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { FileDropZone } from "@/components/file-drop-zone";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FILE_MESSAGES, USER_CSV_MAX_BYTES, type ImportRow } from "@/lib/admin/user-import";
import { cn } from "@/lib/utils";
import { checkUserCsv, importUsers, type ImportActionResult } from "./import-actions";

type State =
  | { phase: "select"; error?: string }
  | { phase: "confirm"; rows: ImportRow[]; issues: Record<number, string[]>; error?: string }
  | { phase: "done"; result: Extract<ImportActionResult, { ok: true }>["data"] };

const FAILED = "処理できませんでした。時間をおいて、もう一度お試しください。";

export function UserImportForm() {
  const [state, setState] = useState<State>({ phase: "select" });
  const [file, setFile] = useState<File>();
  const [pending, startTransition] = useTransition();

  const onRead = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) return;
    if (file.size > USER_CSV_MAX_BYTES) {
      setState({ phase: "select", error: FILE_MESSAGES.tooLarge });
      return;
    }
    const formData = new FormData();
    formData.set("file", file);
    startTransition(async () => {
      try {
        const result = await checkUserCsv(formData);
        setState(
          result.ok
            ? { phase: "confirm", rows: result.rows, issues: result.issues }
            : { phase: "select", error: result.message },
        );
      } catch {
        setState({ phase: "select", error: FAILED });
      }
    });
  };

  const onImport = (rows: ImportRow[]) => {
    startTransition(async () => {
      try {
        const result = await importUsers(rows);
        if (result.ok) {
          setState({ phase: "done", result: result.data });
        } else {
          setState({
            phase: "confirm",
            rows,
            issues: result.issues ?? {},
            error: result.message,
          });
        }
      } catch {
        setState({ phase: "confirm", rows, issues: {}, error: FAILED });
      }
    });
  };

  const reset = () => {
    setFile(undefined);
    setState({ phase: "select" });
  };

  if (state.phase === "done") return <ImportDone result={state.result} />;

  if (state.phase === "confirm") {
    const errorCount = Object.keys(state.issues).length;
    return (
      <div className="flex flex-col gap-5">
        {state.error && <FormMessage type="error" text={state.error} />}
        <p className={cn("text-sm", errorCount > 0 && "font-medium text-destructive")}>
          {errorCount > 0
            ? `${errorCount} 件の誤りがあります。CSV を直して、もう一度読み込んでください。`
            : `${state.rows.length} 件を登録できます。登録すると、それぞれに招待メールを送ります。`}
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">行</TableHead>
              <TableHead>ユーザー名</TableHead>
              <TableHead>メールアドレス</TableHead>
              <TableHead>ロール</TableHead>
              <TableHead>確認</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.rows.map((row) => {
              const messages = state.issues[row.line];
              return (
                <TableRow key={row.line} className={cn(messages && "bg-destructive/5")}>
                  <TableCell className="tabular-nums">{row.line}</TableCell>
                  <TableCell className="break-all whitespace-normal">{row.name}</TableCell>
                  <TableCell className="break-all whitespace-normal">{row.email}</TableCell>
                  <TableCell className="break-all whitespace-normal">{row.roleLabel}</TableCell>
                  <TableCell className="whitespace-normal">
                    {messages ? (
                      <ul className="text-destructive">
                        {messages.map((message) => (
                          <li key={message}>{message}</li>
                        ))}
                      </ul>
                    ) : (
                      "OK"
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <div className="flex gap-3">
          <Button
            type="button"
            disabled={pending || errorCount > 0}
            onClick={() => onImport(state.rows)}
          >
            {state.rows.length} 件を登録
          </Button>
          <Button type="button" variant="outline" disabled={pending} onClick={reset}>
            ファイルを選び直す
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onRead} noValidate className="flex max-w-xl flex-col gap-5">
      {state.error && <FormMessage type="error" text={state.error} />}
      <p className="text-sm text-muted-foreground">
        1 行目に見出し（ユーザー名,メールアドレス,ロール）を書き、2 行目から 1 行に 1
        人を書いてください。ロールは「管理者」か「一般」です。100 件まで登録できます。
      </p>
      <div>
        <Button variant="outline" asChild>
          <a href="/templates/users.csv" download="users.csv">
            <DownloadIcon />
            ひな形をダウンロード
          </a>
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">CSV ファイル</p>
        <FileDropZone
          id="file"
          accept=".csv,text/csv"
          file={file}
          onFileChange={setFile}
          disabled={pending}
          prompt="CSV ファイルをここにドラッグ&ドロップ"
          description="UTF-8 か Shift_JIS、256KB まで"
        />
      </div>
      <div className="flex gap-3">
        <Button type="submit" disabled={pending || !file}>
          読み込む
        </Button>
        <Button variant="outline" asChild>
          <Link href="/admin/users">キャンセル</Link>
        </Button>
      </div>
    </form>
  );
}

function ImportDone({ result }: { result: Extract<State, { phase: "done" }>["result"] }) {
  const failures = result.invitationFailures;
  return (
    <div className="flex flex-col gap-5">
      <FormMessage
        type="success"
        text={
          failures.length === 0
            ? `${result.count} 件のユーザーを登録し、招待メールを送りました。`
            : `${result.count} 件のユーザーを登録しました。`
        }
      />
      {failures.length > 0 && (
        <div className="flex flex-col gap-3">
          <FormMessage
            type="error"
            text="次のユーザーには招待メールを送れませんでした。ユーザーの編集から「招待を再送」を押してください。"
          />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">行</TableHead>
                <TableHead>メールアドレス</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {failures.map((failure) => (
                <TableRow key={failure.id}>
                  <TableCell className="tabular-nums">{failure.line}</TableCell>
                  <TableCell className="break-all whitespace-normal">{failure.email}</TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/admin/users/${encodeURIComponent(failure.id)}/edit`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      ユーザーの編集
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div>
        <Button variant="outline" asChild>
          <Link href="/admin/users">一覧に戻る</Link>
        </Button>
      </div>
    </div>
  );
}
