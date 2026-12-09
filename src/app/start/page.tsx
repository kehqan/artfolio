// First 60 seconds: sign up (and in) with Apple, Google or an email code.
import { StartFlow } from "@/components/auth/StartFlow";

export default function StartPage() {
  return <StartFlow mode="start" />;
}
