
import type { ReactNode } from "react";

export const metadata = {
  title: "Admin Dashboard | Kanviont Chess",
  description: "Kanviont Chess administration and tournament management.",
};

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <section className="min-h-screen bg-[#080f1c] text-white">
      {children}
    </section>
  );
}
