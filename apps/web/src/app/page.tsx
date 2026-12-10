// トップページはダッシュボードに移動する（ログインしていなければ proxy がログイン画面に移動する）。
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/dashboard");
}
