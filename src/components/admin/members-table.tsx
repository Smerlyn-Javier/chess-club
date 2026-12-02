import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { MemberEditor } from "@/components/admin/forms";
import { date } from "@/components/portal/data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listClubMembers } from "@/modules/clubs/administration";
import { roleNames } from "@/modules/clubs/roles";

export async function MembersTable({
  actor,
  page: pageParam,
}: {
  actor: User;
  page?: string;
}) {
  const requestedPage = Number(pageParam);
  const page =
    Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 1_000_000
      ? requestedPage
      : 1;
  const { members, hasNext } = await listClubMembers(actor, page);

  return (
    <div className="grid gap-4">
      <div className="min-w-0 rounded-lg border bg-card">
        <Table>
          <TableCaption className="sr-only">Miembros del club</TableCaption>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead scope="col">Cuenta</TableHead>
              <TableHead scope="col">Roles</TableHead>
              <TableHead scope="col" className="hidden md:table-cell">Estado</TableHead>
              <TableHead scope="col" className="hidden lg:table-cell">Alta en el club</TableHead>
              <TableHead scope="col" className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  No hay miembros en esta página.
                </TableCell>
              </TableRow>
            )}
            {members.map((member) => {
              const self = member.userId === actor.id;
              const protectedRole = member.roles.includes("SUPER_ADMIN");
              const label = member.name ?? member.email ?? member.userId;
              const status = (
                <Badge variant={member.active ? "default" : "outline"}>
                  {member.active ? "Activo" : "Inactivo"}
                </Badge>
              );
              return (
                <TableRow key={member.userId}>
                  <TableCell className="min-w-0 whitespace-normal">
                    <div className="grid gap-1 wrap-anywhere">
                      <span className="font-medium">
                        {member.name ?? member.email ?? "Cuenta sin identificar"}
                      </span>
                      {member.name && member.email && (
                        <span className="text-xs text-muted-foreground">{member.email}</span>
                      )}
                      {!member.email && (
                        <span className="text-xs text-muted-foreground">
                          Correo no disponible · {member.userId}
                        </span>
                      )}
                      {self && <span className="text-xs text-muted-foreground">Tu cuenta</span>}
                      <div className="md:hidden">{status}</div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {member.roles.length === 0 && <span className="text-muted-foreground">Sin roles</span>}
                      {member.roles.map((role) => (
                        <Badge key={role} variant="secondary" className="whitespace-normal">
                          {roleNames[role] ?? role}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{status}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <time dateTime={member.createdAt.toISOString()}>{date(member.createdAt)}</time>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {member.playerId && (
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/admin/players/${member.playerId}`}>Ver jugador</Link>
                        </Button>
                      )}
                      {self || protectedRole || !member.active ? (
                        <span className="text-xs text-muted-foreground">
                          {protectedRole ? "Rol protegido" : "Edición restringida"}
                        </span>
                      ) : (
                        <MemberEditor userId={member.userId} roles={member.roles} label={label} />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {(page > 1 || hasNext) && (
        <nav aria-label="Paginación de miembros" className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-sm text-muted-foreground">Página {page}</span>
          {page > 1 && (
            <Button asChild size="sm" variant="outline">
              <Link href={`?page=${page - 1}`}>Anterior</Link>
            </Button>
          )}
          {hasNext && (
            <Button asChild size="sm" variant="outline">
              <Link href={`?page=${page + 1}`}>Siguiente</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
