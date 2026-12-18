import StoreShell from "@/components/StoreShell";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StoreShell>{children}</StoreShell>;
}
