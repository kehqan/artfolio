// The home page: one quiet screen. On a computer it never scrolls; on a phone
// it is three pages side by side (welcome, what you get, sign up) you swipe
// through. Signed-in people go straight to their dashboard.
import { StartFlow } from "@/components/auth/StartFlow";

export default function HomePage() {
  return <StartFlow mode="home" />;
}
