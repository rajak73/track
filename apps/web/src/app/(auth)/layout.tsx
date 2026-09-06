import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="bg-primary text-primary-foreground hidden flex-col justify-between p-10 lg:flex">
        <Link href="/" className="font-semibold">
          GrowthOS
        </Link>
        <div>
          <blockquote className="max-w-md text-2xl font-medium leading-snug">
            “5 trends are rising for salons in Hyderabad today. I prepared 4 content ideas.”
          </blockquote>
          <p className="text-primary-foreground/80 mt-4 text-sm">
            The morning message every Indian business owner should receive.
          </p>
        </div>
        <p className="text-primary-foreground/70 text-xs">
          Discover → Recommend → Approve → Generate → Localize → Publish → Track → Attribute → Learn
        </p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
