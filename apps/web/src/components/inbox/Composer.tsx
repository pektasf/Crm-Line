import { Icon } from "../ui/Icon";

export function Composer() {
  return (
    <form className="composer" onSubmit={(event) => event.preventDefault()}>
      <div className="composer__box">
        <label className="sr-only" htmlFor="reply">
          Yanıt alanı (bu sürümde kapalı)
        </label>
        <input
          id="reply"
          className="composer__input"
          type="text"
          disabled
          placeholder="Yanıt yaz…"
          autoComplete="off"
        />
        <div className="composer__bar">
          <button type="button" className="composer__tool" disabled title="Dosya ekle (yakında)" aria-label="Dosya ekle (yakında)">
            <Icon name="paperclip" />
          </button>
          <button type="button" className="composer__tool" disabled title="Emoji (yakında)" aria-label="Emoji (yakında)">
            <Icon name="smile" />
          </button>
          <button type="button" className="composer__tool" disabled title="İç not (yakında)" aria-label="İç not (yakında)">
            <Icon name="note" />
          </button>
          <span className="composer__hint">
            <Icon name="lock" />
            Gönderim bu sürümde kapalı
          </span>
          <button type="submit" className="btn btn--primary btn--sm" disabled>
            <Icon name="send" />
            Gönder
          </button>
        </div>
      </div>
    </form>
  );
}
