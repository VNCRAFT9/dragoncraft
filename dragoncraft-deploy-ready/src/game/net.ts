export interface NetSession {
  room: string;
  pid: string;
  seed: number;
  age: number;
  host: boolean;
  log: Record<string, unknown>[];
  name: string;
}

export const MP_URL = (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/api/mp";

const OFFLINE_HINT =
  "Máy chủ multiplayer chưa sẵn sàng (bản demo này chỉ chơi được 1 người). Muốn chơi cùng bạn bè, hãy deploy lên Render miễn phí theo hướng dẫn trong README.";

async function post(body: Record<string, unknown>) {
  let res: Response;
  try {
    res = await fetch(MP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Không kết nối được máy chủ. " + OFFLINE_HINT);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const serverErr = data && typeof data === "object" ? (data as { error?: string }).error : undefined;
    throw new Error(serverErr || OFFLINE_HINT);
  }
  return data as Record<string, unknown>;
}

export async function netCreate(seed: number, name: string): Promise<NetSession> {
  const d = await post({ a: "create", seed, name });
  return { room: d.room as string, pid: d.pid as string, seed: d.seed as number, age: (d.age as number) ?? 0, host: true, log: [], name };
}

export async function netJoin(room: string, name: string): Promise<NetSession> {
  const d = await post({ a: "join", room, name });
  return {
    room: d.room as string,
    pid: d.pid as string,
    seed: d.seed as number,
    age: d.age as number,
    host: !!d.host,
    log: (d.log as Record<string, unknown>[]) ?? [],
    name,
  };
}

export const netSync = post;
