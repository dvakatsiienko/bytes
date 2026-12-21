export default function CoverPageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <main className = 'w-full max-w-7xl'>{ children }</main>;
}
