import { waited } from "../../domain/follow";
import { Icon } from "./Icon";

export function Wait({ since }: { since: string }) {
  const { text, level } = waited(since);
  return (
    <span className={`wait wait--${level}`} title="Yanıt bekleme süresi">
      <Icon name="clock" />
      {text}
    </span>
  );
}
