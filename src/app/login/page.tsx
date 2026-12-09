// Sign in: Apple, Google, an email code, or the password people already have.
// Same flow and look as /start; an account without a role finishes setup there.
import { StartFlow } from "@/components/auth/StartFlow";

export default function LoginPage() {
  return <StartFlow mode="login" />;
}
