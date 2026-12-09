export interface NetSession {
  room: string;
  pid: string;
  seed: number;
  age: number;
  host: boolean;
  log: Record<string, unknown>[];
  name: string;
}

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/mp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: "Lỗi mạng" }));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Lỗi mạng");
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
