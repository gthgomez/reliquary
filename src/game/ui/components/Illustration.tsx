import { createContext, useContext, type ComponentPropsWithoutRef, type ReactNode } from "react";

type Lookup = (key: string) => string | undefined;
const IllustrationContext = createContext<Lookup | undefined>(undefined);

export function IllustrationProvider({ lookup, children }: { lookup?: Lookup; children: ReactNode }) {
  return <IllustrationContext.Provider value={lookup}>{children}</IllustrationContext.Provider>;
}

export type Headpiece = "lantern" | "party" | "pack" | "chronicle" | "reliquary" | "shop";

/** A chapter illustration only occupies spare space beside its visible title.
 * Nothing in the collection depends on an undiscovered creature. */
export function ChapterPicture({ page }: { page: Headpiece }) {
  const lookup = useContext(IllustrationContext);
  const src = lookup?.("headpiece_" + page);
  if (!src) return null;
  return <span className="rq-headpiece" aria-hidden="true">
    <img alt="" draggable={false} src={src} width={240} height={60} />
  </span>;
}

/** Use a whole figure for a silhouette or a detailed record. In small crests,
 * favor a face, with the full image retained if the study has not decoded. */
export function CreaturePicture({
  speciesId, small, fallback, ...attributes
}: Omit<ComponentPropsWithoutRef<"img">, "src"> & {
  speciesId: string;
  small?: boolean;
  fallback?: string;
}) {
  const lookup = useContext(IllustrationContext);
  const face = small ? lookup?.("likeness_" + speciesId) : undefined;
  const url = face ?? lookup?.("sprite_" + speciesId) ?? fallback ?? `/game/sprites/${speciesId}.png`;
  return <img {...attributes} src={url} />;
}

/** Each mark decorates a visible label. A missing study keeps the original
 * glyph or plain text, with the same hit area and accessible name. */
export function ItemPicture({ id, detail, children }: {
  id: string;
  detail?: boolean;
  children?: React.ReactNode;
}) {
  const lookup = useContext(IllustrationContext);
  const url = (detail ? lookup?.("product_" + id) : undefined) ?? lookup?.("icon_" + id);
  if (!url) return children ?? null;
  const size = detail ? 52 : 24;
  return <img className={detail ? "rq-product" : "rq-icon"} width={size} height={size}
    alt="" aria-hidden="true" draggable={false} src={url} />;
}
