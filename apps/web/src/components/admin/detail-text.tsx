// ログの補足（detail）の表示。JSON を HTML として扱わず、項目名と値をテキストとして表示する
// （React の自動エスケープを使う。dangerouslySetInnerHTML は使わない）。

function valueText(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (Array.isArray(value)) return value.map(valueText).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function DetailText({ detail }: { detail: Record<string, unknown> | null }) {
  const entries = detail ? Object.entries(detail) : [];
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">なし</p>;
  return (
    <dl className="grid gap-2 text-sm">
      {entries.map(([key, value]) => (
        <div key={key} className="grid gap-0.5">
          <dt className="font-mono text-xs text-muted-foreground">{key}</dt>
          <dd className="break-all">
            {value !== null && typeof value === "object" && !Array.isArray(value) ? (
              <div className="border-l pl-3">
                <DetailText detail={value as Record<string, unknown>} />
              </div>
            ) : (
              valueText(value)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
