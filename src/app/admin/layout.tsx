import { WorkspaceShell } from "@/components/site-shell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceShell home="/admin" section="Administración" showAccount>
      {children}
    </WorkspaceShell>
  );
}
