import { statusLabel } from "../../domain/inbox";
import { lineStatusTone } from "../../domain/shell";
import { Badge } from "./Badge";

/** Hat durumu hapı: ton + ikon + etiket (domain/shell.ts lineStatusTone, aşama 1 §3.7). */
export function LineStatus({ status }: { status: string }) {
  const { tone, icon } = lineStatusTone(status);
  return (
    <Badge tone={tone} icon={icon} className="linestatus">
      {statusLabel(status)}
    </Badge>
  );
}
