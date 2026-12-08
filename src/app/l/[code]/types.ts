// Data behind a QR guest page, from the label_page database function.
export type Page = {
  label: { code: string; sales: "price" | "ask" | "off"; sold: boolean; place_name: string | null; place_city: string | null; starts_on: string | null; ends_on: string | null; note: string | null; place: { username: string | null; avatar_url: string | null; name: string | null } | null };
  work: { id: string; title: string; year: number | null; medium: string | null; width_cm: number | null; height_cm: number | null; depth_cm: number | null; images: string[]; description: string | null; editions: number | null; certificate_id: string | null; authentication_status: string | null; price: number | null; currency: string | null };
  artist: { id: string; full_name: string | null; username: string | null; avatar_url: string | null; location: string | null; bio: string | null } | null;
  followers: number;
  passport: { event_type: string; date: string | null; location: string | null; owner_name: string | null }[];
  passport_count: number;
  more: { id: string; title: string; image: string | null }[];
  neighbours: { code: string; title: string; image: string | null; artist: string | null }[];
  /** The artist's own shop for this work, when they added a Buy link (lib/buy). */
  buyHost?: string | null;
};
