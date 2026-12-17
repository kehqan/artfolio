"use client";
// src/components/MessageModal.tsx
//
// Airbnb-style contextual messaging modal.
// Shows WHAT triggered the conversation (artwork, collab request) at the top.
// Works for logged-in users AND guests.
// In the dashboard inbox, conversations show their context card.
//
// Usage:
//   <MessageModal
//     isOpen={open}
//     onClose={() => setOpen(false)}
//     recipientId="uuid"
//     recipientName="Jane Artist"
//     recipientAvatar="https://..."
//     contextType="collab"                  // "direct" | "collab" | "artwork_inquiry"
//     contextTitle="Re: Looking to Showcase"
//     contextId="pool-request-uuid"
//     contextMeta={{ emoji: "🎨", label: "Artist seeking showcase", image: "..." }}
//   />

import { useState, useEffect, useRef } from "react";
import { X, Send, MessageSquareText, Check, MessageSquare, ArrowRight, User } from "lucide-react";
import { focusOnDesktop } from "@/lib/focus";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";

// ── Template sets per context ──────────────────────────────────────
const TEMPLATES: Record<string, { label: MessageKey; body: MessageKey }[]> = {
  collab: [0, 1, 2, 3, 4].map(i => ({ label: `msg.collab_${i}` as MessageKey, body: `msg.collab_${i}_b` as MessageKey })),
  artwork_inquiry: [0, 1, 2, 3, 4].map(i => ({ label: `msg.art_${i}` as MessageKey, body: `msg.art_${i}_b` as MessageKey })),
  direct: [0, 1, 2, 3].map(i => ({ label: `msg.direct_${i}` as MessageKey, body: `msg.direct_${i}_b` as MessageKey })),
};

type ContextMeta = {
  emoji?: string;
  label?: string;
  image?: string;
  subtitle?: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  recipientId: string;
  recipientName: string;
  recipientAvatar?: string;
  recipientRole?: string;
  contextType?: "direct" | "collab" | "artwork_inquiry";
  contextTitle?: string;
  contextId?: string;
  contextMeta?: ContextMeta;
};

export default function MessageModal({
  isOpen, onClose,
  recipientId, recipientName, recipientAvatar, recipientRole,
  contextType = "direct", contextTitle, contextId, contextMeta,
}: Props) {
  const [body, setBody]             = useState("");
  const [guestName, setGuestName]   = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [sending, setSending]       = useState(false);
  const [sent, setSent]             = useState(false);
  const [error, setError]           = useState("");
  const textRef = useRef<HTMLTextAreaElement>(null);
  const { t } = useT();

  const templates = TEMPLATES[contextType] || TEMPLATES.direct;

  useEffect(() => {
    if (!isOpen) return;
    setBody(""); setError(""); setSent(false); setGuestName(""); setGuestEmail("");
    // Check login
    import("@/lib/supabase/client").then(({ createClient }) => {
      createClient().auth.getUser().then(({ data: { user } }) => setIsLoggedIn(!!user));
    }).catch(() => setIsLoggedIn(false));
    setTimeout(() => focusOnDesktop(textRef.current), 80);
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSend() {
    if (!body.trim()) { setError(t("msg.need_body")); return; }
    if (!isLoggedIn && (!guestName.trim() || !guestEmail.trim())) {
      setError(t("msg.need_guest")); return;
    }
    setSending(true); setError("");

    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient_id: recipientId,
          context_type: contextType,
          context_id: contextId || null,
          context_title: contextTitle || t("msg.to", { name: recipientName }),
          context_meta: contextMeta || null,
          initial_message: body.trim(),
          guest_name: !isLoggedIn ? guestName.trim() : undefined,
          guest_email: !isLoggedIn ? guestEmail.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (data.error) { setError(data.error); setSending(false); return; }
      setSent(true); setSending(false);
      setTimeout(() => { onClose(); setSent(false); }, 2200);
    } catch {
      setError(t("msg.failed"));
      setSending(false);
    }
  }

  const initials = (recipientName || "?").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();

  const contextLabel = contextType === "collab"
    ? t("msg.ctx_collab") : contextType === "artwork_inquiry"
    ? t("msg.ctx_artwork") : t("msg.ctx_direct");

  return (
    <>
      {/* Backdrop */}
      <div
        style={{ position: "fixed", inset: 0, zIndex: 9000, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(6px)" }}
        onClick={onClose}
      />

      {/* Modal */}
      <div style={{
        position: "fixed", inset: 0, zIndex: 9001,
        display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
        pointerEvents: "none",
      }}>
        <div style={{
          background: "#FFFBEA", border: "2.5px solid #111110", borderRadius: 22,
          boxShadow: "8px 8px 0 #111110", width: "100%", maxWidth: 500,
          fontFamily: "var(--font-darker-grotesque), system-ui, sans-serif",
          pointerEvents: "auto", overflow: "hidden",
        }}>

          {/* Header */}
          <div style={{ background: "#111110", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12, position: "relative" }}>
            {/* Recipient avatar */}
            <div style={{
              width: 42, height: 42, borderRadius: 12, overflow: "hidden",
              border: "2px solid #FFD400", background: "#FFD400", flexShrink: 0,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 16, fontWeight: 900, color: "#111110",
            }}>
              {recipientAvatar
                ? <img loading="lazy" decoding="async" src={recipientAvatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : initials
              }
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 900, color: "#fff", marginBottom: 2 }}>{recipientName}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <div style={{
                  display: "inline-flex", alignItems: "center", gap: 4,
                  fontSize: 10, fontWeight: 800, color: "rgba(255,212,0,0.7)",
                  textTransform: "uppercase", letterSpacing: ".15em",
                }}>
                  <MessageSquare size={9} /> {contextLabel}
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.15)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#fff", flexShrink: 0 }}
            >
              <X size={14} />
            </button>
          </div>

          {/* Context card — Airbnb style "what you're replying about" */}
          {(contextTitle || contextMeta) && (
            <div style={{ margin: "14px 16px 0", background: "#fff", border: "2px solid #E8E0D0", borderRadius: 14, overflow: "hidden", display: "flex", alignItems: "stretch" }}>
              {contextMeta?.image && (
                <div style={{ width: 72, flexShrink: 0, background: "#F5F0E8", overflow: "hidden" }}>
                  <img loading="lazy" decoding="async" src={contextMeta.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
              )}
              <div style={{ padding: "10px 14px", flex: 1, minWidth: 0 }}>
                {contextMeta?.emoji && (
                  <div style={{ fontSize: 10, fontWeight: 800, color: "#9B8F7A", textTransform: "uppercase", letterSpacing: ".14em", marginBottom: 3, display: "flex", alignItems: "center", gap: 4 }}>
                    <span>{contextMeta.emoji}</span> {contextMeta.label || contextLabel}
                  </div>
                )}
                <div style={{ fontSize: 13, fontWeight: 800, color: "#111110", lineHeight: 1.3 }}>{contextTitle}</div>
                {contextMeta?.subtitle && (
                  <div style={{ fontSize: 11, color: "#9B8F7A", fontWeight: 600, marginTop: 2 }}>{contextMeta.subtitle}</div>
                )}
              </div>
            </div>
          )}

          {sent ? (
            /* Success state */
            <div style={{ padding: "40px 24px", textAlign: "center" }}>
              <div style={{ width: 60, height: 60, borderRadius: "50%", background: "#DCFCE7", border: "2.5px solid #16A34A", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                <Check size={26} color="#16A34A" strokeWidth={3} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 900, color: "#111110", marginBottom: 6 }}>{t("msg.sent")}</div>
              <div style={{ fontSize: 13, color: "#9B8F7A", fontWeight: 600, lineHeight: 1.6 }}>
                {t("msg.sent_body", { name: recipientName })}
                {!isLoggedIn && ` ${t("msg.sent_email")}`}
              </div>
            </div>
          ) : (
            <div style={{ padding: "14px 16px 18px" }}>

              {/* Guest fields */}
              {isLoggedIn === false && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
                  <div>
                    <div style={LABEL_S}>{t("msg.your_name")}</div>
                    <input
                      style={INPUT_S}
                      value={guestName}
                      onChange={e => setGuestName(e.target.value)}
                      placeholder={t("msg.name_ph")}
                    />
                  </div>
                  <div>
                    <div style={LABEL_S}>{t("msg.email")}</div>
                    <input
                      style={INPUT_S}
                      type="email"
                      value={guestEmail}
                      onChange={e => setGuestEmail(e.target.value)}
                      placeholder={t("msg.email_ph")}
                    />
                  </div>
                  <div style={{ gridColumn: "1/-1", fontSize: 10, color: "#C0B8A8", fontWeight: 600 }}>
                    {t("msg.shared_only", { name: recipientName })}
                  </div>
                </div>
              )}

              {/* Quick reply templates */}
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 9, fontWeight: 800, color: "#9B8F7A", textTransform: "uppercase", letterSpacing: ".18em", display: "flex", alignItems: "center", gap: 4, marginBottom: 7 }}>
                  <MessageSquareText size={9} /> {t("msg.quick")}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                  {templates.map(tp => (
                    <button
                      key={tp.label}
                      onClick={() => { setBody(t(tp.body)); setTimeout(() => textRef.current?.focus(), 50); }}
                      style={{
                        padding: "4px 11px", background: body === t(tp.body) ? "#FFD400" : "#F5F0E8",
                        border: `1.5px solid ${body === t(tp.body) ? "#111110" : "#E8E0D0"}`,
                        borderRadius: 99, fontSize: 11, fontWeight: 700, color: "#111110",
                        cursor: "pointer", fontFamily: "inherit", transition: "all .12s",
                      }}
                    >
                      {t(tp.label)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Message textarea */}
              <div style={{ marginBottom: 10 }}>
                <div style={LABEL_S}>{t("msg.your_msg")}</div>
                <textarea
                  ref={textRef}
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSend(); }}
                  placeholder={t("msg.write_to", { name: recipientName })}
                  rows={4}
                  style={{ ...INPUT_S, resize: "vertical", minHeight: 90 }}
                />
              </div>

              {error && (
                <div style={{ fontSize: 12, fontWeight: 700, color: "#EF4444", marginBottom: 10 }}>{error}</div>
              )}

              {/* Send button */}
              <button
                onClick={handleSend}
                disabled={sending || !body.trim()}
                style={{
                  width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  padding: "12px 20px", background: "#FFD400", border: "2.5px solid #111110",
                  borderRadius: 13, fontSize: 14, fontWeight: 900, cursor: sending ? "not-allowed" : "pointer",
                  fontFamily: "inherit", color: "#111110", boxShadow: sending ? "none" : "3px 3px 0 #111110",
                  opacity: (!body.trim() && !sending) ? 0.5 : 1, transition: "all .15s",
                }}
              >
                {sending
                  ? <><div style={SPINNER} /> {t("common.sending")}</>
                  : <><Send size={15} /> {t("msg.send")}</>
                }
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

const LABEL_S: React.CSSProperties = {
  fontSize: 9, fontWeight: 800, color: "#9B8F7A",
  textTransform: "uppercase", letterSpacing: ".16em", marginBottom: 5,
};
const INPUT_S: React.CSSProperties = {
  width: "100%", padding: "9px 12px",
  border: "2px solid #E8E0D0", borderRadius: 10, outline: "none",
  fontSize: 13, fontWeight: 600, color: "#111110",
  fontFamily: "var(--font-darker-grotesque), system-ui, sans-serif",
  background: "#fff", transition: "border-color .15s",
  boxSizing: "border-box",
};
const SPINNER: React.CSSProperties = {
  width: 14, height: 14, borderRadius: "50%",
  border: "2px solid rgba(0,0,0,.15)", borderTopColor: "#111110",
  animation: "spin .6s linear infinite",
};
