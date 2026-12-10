// Server Action の戻り値。成功のときは画面を移動する（redirect）ことが多く、その場合は戻らない。
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; message: string; code?: string; fieldErrors?: Record<string, string> };
