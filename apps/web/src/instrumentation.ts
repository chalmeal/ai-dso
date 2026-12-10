// サーバーの起動時に設定を検証する（fail fast）。不正ならプロセスを終了し、起動させない。
// Next.js は instrumentation の例外を受け取っても終了しないため、ここで終了する。
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getConfig, ConfigError } = await import("./config");
  try {
    getConfig();
  } catch (error) {
    // 値は出さず、項目名と理由だけを出す
    console.error(
      JSON.stringify({
        time: new Date().toISOString(),
        level: "error",
        message: "invalid configuration",
        issues: error instanceof ConfigError ? error.issues : [],
      }),
    );
    process.exit(1);
  }
}
