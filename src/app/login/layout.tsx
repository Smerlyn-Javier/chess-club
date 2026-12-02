import { WorkspaceShell } from "@/components/site-shell";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceShell home="/" section="Acceso al club">
      {children}
    </WorkspaceShell>
  );
}
