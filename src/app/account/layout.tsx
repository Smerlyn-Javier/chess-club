import { WorkspaceShell } from "@/components/site-shell";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceShell home="/account" section="Mi cuenta">
      {children}
    </WorkspaceShell>
  );
}
