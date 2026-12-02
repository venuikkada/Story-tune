import { useRef } from "react";
import { LIMITS } from "../lib/media";
import { useT } from "../lib/i18n";
import { useMedia } from "./MediaContext";

/** Add up to `max` photos (with captions) for one memory / person / moment. */
export function PhotoPicker({ section, max = LIMITS.photosPerSection, label }: { section: string; max?: number; label?: string }) {
  const t = useT();
  const media = useMedia();
  const input = useRef<HTMLInputElement>(null);
  const photos = media.bySection(section).filter((m) => m.kind === "photo");
  const uploading = media.pending[section] ?? 0;
  const canAdd = photos.length + uploading < max && media.photoCount < LIMITS.photosTotal;

  return (
    <div className="field">
      <div className="label">
        {label ?? t("Photos")} <span className="optional-tag">({photos.length}/{max})</span>
      </div>
      <div className="thumbs">
        {photos.map((p) => (
          <div className="photo-cell" key={p.id}>
            <div className="thumb">
              <img src={p.thumbUrl} alt={p.caption ?? ""} loading="lazy" />
              <button type="button" className="thumb-remove" onClick={() => media.remove(p)} aria-label={t("Remove photo")}>
                ×
              </button>
            </div>
            <input
              className="thumb-caption"
              placeholder={t("Caption (optional)")}
              value={p.caption ?? ""}
              maxLength={300}
              onChange={(e) => media.setCaption(p.id, e.target.value)}
            />
          </div>
        ))}
        {Array.from({ length: uploading }).map((_, i) => (
          <div className="thumb uploading" key={`up-${i}`}>
            {t("Uploading…")}
          </div>
        ))}
        {canAdd && (
          <button
            type="button"
            className="add-tile"
            onClick={() => {
              if (media.requireAccount()) input.current?.click();
            }}
          >
            <span className="plus">+</span>
            {t("Add photo")}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) media.addPhotos(files, section, max);
        }}
      />
    </div>
  );
}
