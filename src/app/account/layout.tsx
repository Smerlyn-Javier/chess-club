import { WorkspaceShell } from "@/components/site-shell";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceShell home="/" section="Cuenta" showAccount>
      {children}
    </WorkspaceShell>
  );
}
