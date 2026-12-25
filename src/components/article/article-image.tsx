import { HANDBOOK_THUMB_WIDTH, articleImageMaxWidth, articleImageThumb, parseArticleImage } from "@/lib/handbook-image";

/** Ảnh trong bài: chừa sẵn đúng chỗ trước khi tải, điện thoại tải bản nhỏ, chú thích nằm dưới ảnh. */
export function ArticleImage({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  const ref = parseArticleImage(src);
  const maxWidth = ref ? articleImageMaxWidth(ref) : null;
  const sized = ref?.id && ref.width && ref.height ? ref : null;
  return (
    <figure>
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh đã nén và có sẵn hai cỡ ở máy chủ */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        {...(sized
          ? {
              width: sized.width!,
              height: sized.height!,
              srcSet: `${articleImageThumb(src)} ${Math.min(HANDBOOK_THUMB_WIDTH, sized.width!)}w, ${src} ${sized.width}w`,
              sizes: `(min-width: 48rem) ${Math.min(768, maxWidth ?? 768)}px, 100vw`,
            }
          : {})}
        style={maxWidth ? { maxWidth: `min(100%, ${maxWidth}px)` } : undefined}
      />
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
