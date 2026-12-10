"use client";

// エラー画面。例外の内容（内部情報）は表示しない（ASVS V16）。
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main>
      <h1>エラーが発生しました</h1>
      <p>時間をおいて、もう一度お試しください。</p>
      <button type="button" onClick={() => reset()}>
        再読み込み
      </button>
    </main>
  );
}
