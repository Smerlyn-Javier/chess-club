"use client";
import {
  Table as UITab,
  TableHeader,
  TableBody,
  TableRow as UIRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type SortingState,
} from "@tanstack/react-table";
export interface TableRow {
  href?: string;
  values: string[];
}
export function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: TableRow[];
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const columns = useMemo(
    () =>
      headers.map((header, i) => ({
        id: String(i),
        header,
        accessorFn: (row: TableRow) => row.values[i],
        cell: (info: { row: { original: TableRow } }) =>
          i === 0 && info.row.original.href ? (
            <Link className="text-link" href={info.row.original.href}>
              {info.row.original.values[i]}
            </Link>
          ) : (
            info.row.original.values[i]
          ),
      })),
    [headers],
  );
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  return (
    <div className="data-table">
      <UITab>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <UIRow key={group.id}>
              {group.headers.map((h) => (
                <TableHead
                  key={h.id}
                  aria-sort={
                    h.column.getIsSorted() === "asc"
                      ? "ascending"
                      : h.column.getIsSorted() === "desc"
                        ? "descending"
                        : "none"
                  }
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-3 h-8 px-3 text-xs font-semibold text-muted-foreground hover:text-foreground"
                    onClick={h.column.getToggleSortingHandler()}
                  >
                    {String(h.column.columnDef.header)}
                    {h.column.getIsSorted() === "asc" ? (
                      <ArrowUp aria-hidden="true" />
                    ) : h.column.getIsSorted() === "desc" ? (
                      <ArrowDown aria-hidden="true" />
                    ) : (
                      <ArrowUpDown aria-hidden="true" className="opacity-50" />
                    )}
                  </Button>
                </TableHead>
              ))}
            </UIRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((r) => (
            <UIRow key={r.id}>
              {r.getVisibleCells().map((c) => (
                <TableCell key={c.id}>
                  {flexRender(c.column.columnDef.cell, c.getContext())}
                </TableCell>
              ))}
            </UIRow>
          ))}
        </TableBody>
      </UITab>
      {!rows.length && (
        <p className="empty">Aún no hay registros para esta selección.</p>
      )}
    </div>
  );
}
