import type { InputHTMLAttributes, ReactNode } from "react";

/**
 * Form alanı (tasarım dili v2): etiket üstte, alan, altta yardım metni; `error` verilirse
 * tarayıcı alanı geçersiz saydığında (`:user-invalid`, kullanıcı dokunduktan sonra) yardım
 * metninin yerine, aynı ayrılmış yerde gösterilir (düzen kaymaz). Doğrulama kuralı alanın kendi
 * özniteliklerindedir (required, minLength, maxLength); burada mantık yoktur.
 */
export function Field({
  label,
  hint,
  error,
  count,
  full = false,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  /** Sağ üstte karakter sayacı ("12 / 60"). */
  count?: string;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={full ? "field field--full" : "field"}>
      <span className="field__label">
        {label}
        {count && (
          <span className="field__count" aria-hidden="true">
            {count}
          </span>
        )}
      </span>
      {children}
      {(hint || error) && (
        // Yardım ve hata aynı hücrede üst üste durur; yer en uzununa göre hep ayrılıdır, hata
        // görününce alan ve altındaki satırlar kaymaz (görünürlük CSS'te, `visibility`).
        <span className="field__msg">
          {hint && <span className="field__hint">{hint}</span>}
          {error && <span className="field__error">{error}</span>}
        </span>
      )}
    </label>
  );
}

/** Onay kutusu öğesi: kutu + etiket + isteğe bağlı açıklama, tek blok. */
export function Check({
  label,
  hint,
  ...input
}: {
  label: string;
  hint?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className="check">
      <input type="checkbox" {...input} />
      <span>{label}</span>
      {hint && <span className="check__hint">{hint}</span>}
    </label>
  );
}
