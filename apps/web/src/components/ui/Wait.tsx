import { waited, waitedShort } from "../../domain/follow";
import { Badge, type BadgeTone } from "./Badge";

const TONE = { fresh: "neutral", late: "caution", overdue: "danger" } as const satisfies Record<
  string,
  BadgeTone
>;

/**
 * Yanıt bekleme rozeti. Eşikler wait-levels.ts'den (15 dk dikkat, 60 dk kritik).
 * Kritikte ikon uyarıya döner; compact liste satırı için kısa metin ("1 sa+") verir.
 */
export function Wait({
  since,
  compact = false,
  now,
}: {
  since: string;
  compact?: boolean;
  /** Verilirse süre bu ana göre hesaplanır (bellekli satırın tazelenmesi için). */
  now?: number;
}) {
  const full = waited(since, now);
  const text = compact ? waitedShort(since, now).short : full.text;
  return (
    <Badge
      tone={TONE[full.level]}
      icon={full.level === "overdue" ? "alert" : "clock"}
      className={`wait wait--${full.level}`}
      title={`Yanıt bekleme süresi: ${full.text}`}
    >
      {text}
    </Badge>
  );
}
