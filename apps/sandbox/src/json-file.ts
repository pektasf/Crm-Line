/* Yeniden başlatmada unutulmaması gereken küçük durum. Numara veya mesaj yazılmaz. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface JsonFile<T> {
  load(): T;
  save(value: T): void;
}

/** Dosya bozuksa hata verir: sınır veya başlangıç zamanı sessizce sıfırlanmaz. */
export function jsonFile<T>(path: string, empty: T): JsonFile<T> {
  return {
    load: () => (existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : empty),
    save(value) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(`${path}.tmp`, JSON.stringify(value));
      renameSync(`${path}.tmp`, path);
    },
  };
}
