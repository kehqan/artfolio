import type { Metadata } from "next";
import { AboutBody } from "./AboutBody";

// What Artomango is, in plain words, open to everyone without signing in.
// The home page is one quiet sign-up screen; this is where it says the rest.
// Google's sign-in review reads it too, so keep the purpose, the name and the
// privacy link plain and visible.
export const metadata: Metadata = {
  title: "About",
  description:
    "Artomango is a free platform for artists in Prague: a portfolio site, cafés and spaces looking for art, one-page agreements, and selling with your own payment link.",
};

export default function AboutPage() {
  return <AboutBody />;
}
