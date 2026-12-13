import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

// Next 16 reads this file's exports statically and does not see a name bound by destructuring, so
// the same function is exported through a plain specifier.
export { auth as middleware };

export const config = {
  matcher: ["/app/:path*", "/admin/:path*", "/onboarding/:path*"],
};
