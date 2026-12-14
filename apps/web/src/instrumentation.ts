// サーバーの起動時の処理。Node.js 専用の処理は instrumentation-node.ts に分ける。
// NEXT_RUNTIME の条件の中で import すると、Edge Runtime 向けのビルドから除かれる
// （早期 return の書き方では除かれず、process.exit などの Node.js API の警告が出る）。
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
