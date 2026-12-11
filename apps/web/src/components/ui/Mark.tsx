/**
 * İZGİ işareti: içinden noktalı "İ" oyulmuş mesaj balonu. Tek renk (currentColor, kutuda beyaz; kutu: mavi→indigo marka geçişi, tokens.css --brand-gradient),
 * satır içi SVG (CSP: data: ve dış dosya yok). Boyut CSS'ten gelir (.mark, en az 24px).
 * Taslak çizimdir; son çizim ürün sahibine sorulur (tasarım planı, "Mark").
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={className ? `mark ${className}` : "mark"}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M9 3h6a6 6 0 0 1 6 6v2.5a6 6 0 0 1-6 6h-5l-4.4 3.6c-.4.3-.9 0-.9-.4V16A6 6 0 0 1 3 11.5V9a6 6 0 0 1 6-6ZM12 5.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3Zm-1.25 5.65a1.25 1.25 0 0 1 2.5 0v2.6a1.25 1.25 0 0 1-2.5 0Z"
      />
    </svg>
  );
}
