"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { DateField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormSelect } from "@/components/ui/form-select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { roleNames } from "@/modules/clubs/roles";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
export interface Choice {
  id: string;
  name: string;
}
type Value = string | number | boolean | string[];
type Fields = Record<string, Value>;
export async function mutate(path: string, payload: unknown, method = "POST") {
  const r = await fetch("/api/v1/" + path, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const response = await r.json();
  if (!r.ok)
    throw new Error(
      typeof response.error === "string"
        ? response.error
        : (response.error?.message ?? "No se pudo guardar el cambio."),
    );
  return response.data;
}
export function useMutation() {
  const router = useRouter();
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setStatus("");
    try {
      await action();
      setStatus("Operación completada.");
      router.refresh();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Error de conexión.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, status, run, router };
}
export function Editor({
  kind,
  id,
  defaults = {},
}: {
  kind: "players" | "seasons";
  id?: string;
  defaults?: Fields;
}) {
  const { register, handleSubmit, control } = useForm<Fields>({
    defaultValues: defaults,
  });
  const op = useMutation();
  return (
    <form
      className="fields panel"
      onSubmit={handleSubmit((v) =>
        op.run(async () => {
          const payload = Object.fromEntries(
            Object.entries(v).filter(([, x]) => x !== ""),
          );
          if (kind === "seasons") {
            payload.startsAt = String(v.startsAt) + "T00:00:00-04:00";
            payload.endsAt = String(v.endsAt) + "T23:59:59-04:00";
          }
          await mutate(
            kind + (id ? "/" + id : ""),
            payload,
            id ? "PATCH" : "POST",
          );
          op.router.push("/admin/" + kind);
        }),
      )}
    >
      {kind === "players" ? (
        <>
          <label>
            Nombre
            <Input required {...register("firstName")} />
          </label>
          <label>
            Apellido
            <Input required {...register("lastName")} />
          </label>
          <label>
            Nombre deportivo
            <Input {...register("name")} />
          </label>
          <label>
            Biografía
            <Textarea {...register("bio")} />
          </label>
          {!id && (
            <label>
              Rating inicial
              <Input
                type="number"
                min="0"
                max="4000"
                defaultValue={1000}
                {...register("initialRating", { valueAsNumber: true })}
              />
            </label>
          )}
          {id && (
            <label>
              <span>
                <Controller
                  control={control}
                  name="active"
                  render={({ field }) => (
                    <Checkbox
                      aria-label="Jugador activo"
                      checked={field.value !== false}
                      onCheckedChange={(value) =>
                        field.onChange(value === true)
                      }
                    />
                  )}
                />{" "}
                Jugador activo
              </span>
            </label>
          )}
        </>
      ) : (
        <>
          <label>
            Nombre de la temporada
            <Input required {...register("name")} />
          </label>
          <label>
            Desde
            <Controller
              control={control}
              name="startsAt"
              render={({ field }) => (
                <DateField
                  label="Desde"
                  required
                  value={String(field.value ?? "")}
                  onValueChange={field.onChange}
                />
              )}
            />
          </label>
          <label>
            Hasta
            <Controller
              control={control}
              name="endsAt"
              render={({ field }) => (
                <DateField
                  label="Hasta"
                  required
                  value={String(field.value ?? "")}
                  onValueChange={field.onChange}
                />
              )}
            />
          </label>
        </>
      )}
      <Button disabled={op.busy}>
        Guardar {kind === "players" ? "jugador" : "temporada"}
      </Button>
      <p role="status">{op.status}</p>
    </form>
  );
}
const steps = [
  "Información general",
  "Formato",
  "Participantes",
  "Reglamento",
  "Control de tiempo",
  "Calendario",
  "Clasificación y playoffs",
  "Vista previa",
  "Confirmación",
];
export function Wizard({
  players,
  seasons,
}: {
  players: Choice[];
  seasons: Choice[];
}) {
  const [step, setStep] = useState(0);
  const [v, set] = useState<Fields>({
    name: "",
    description: "",
    format: "ROUND_ROBIN",
    playerIds: [],
    legs: 1,
    rated: true,
    public: false,
    winPoints: 1,
    drawPoints: 0.5,
    lossPoints: 0,
    modality: "RAPID",
    qualifiers: 4,
    seriesGames: 1,
    timeMinutes: 10,
    incrementSeconds: 0,
    venue: "",
    forfeitPolicy: "",
    thirdPlace: false,
    tieBreaks: ["HEAD_TO_HEAD", "WINS", "SONNEBORN_BERGER"],
  });
  const op = useMutation();
  const change = (key: string, value: Value) =>
    set((prev) => ({ ...prev, [key]: value }));
  const selected = v.playerIds as string[];
  const input = (
    k: string,
    label: string,
    type = "text",
    required = false,
    min = 0,
    max = 4000,
    increment = 1,
  ) => (
    <label>
      {label}
      {type === "date" ? (
        <DateField
          label={label}
          required={required}
          value={String(v[k] ?? "")}
          onValueChange={(date) => change(k, date)}
        />
      ) : (
        <Input
          type={type}
          required={required}
          value={String(v[k] ?? "")}
          min={type === "number" ? min : undefined}
          max={type === "number" ? max : undefined}
          step={increment}
          onChange={(e) =>
            change(
              k,
              type === "number" ? Number(e.target.value) : e.target.value,
            )
          }
        />
      )}
    </label>
  );
  const select = (k: string, label: string, choices: string[][]) => (
    <label>
      {label}
      <FormSelect
        label={label}
        value={String(v[k] ?? "")}
        onValueChange={(value) => change(k, value)}
        choices={choices.map(([value, label]) => ({ value, label }))}
      />
    </label>
  );
  const n = selected.length;
  const legs = Number(v.legs);
  const knockout = v.format === "SINGLE_ELIMINATION";
  const summary = (
    <dl>
      {Object.entries({
        Nombre: v.name,
        Participantes: n,
        Partidas: knockout
          ? (n - 1) * Number(v.seriesGames)
          : (n * (n - 1) * legs) / 2,
        Rondas: knockout ? Math.log2(n) : (n % 2 ? n : n - 1) * legs,
        ...(!knockout
          ? {
              "Partidas por jugador": (n - 1) * legs,
              "Descansos por jugador": (n % 2) * legs,
            }
          : {}),
      }).map(([k, val]) => (
        <div className="row" key={k}>
          <dt>{k}</dt>
          <dd>{String(val)}</dd>
        </div>
      ))}
    </dl>
  );
  const toggle = (k: string, label: string) => (
    <label>
      <span>
        <Checkbox
          aria-label={label}
          checked={Boolean(v[k])}
          onCheckedChange={(checked) => change(k, checked === true)}
        />{" "}
        {label}
      </span>
    </label>
  );
  const [warning, setWarning] = useState("");
  return (
    <form
      className="fields panel"
      onSubmit={(e) => {
        e.preventDefault();
        setWarning("");
        if (step === 2 && (n < 2 || (knockout && ![2, 4, 8, 16].includes(n)))) {
          setWarning(
            knockout
              ? "Selecciona 2, 4, 8 o 16 jugadores."
              : "Selecciona al menos dos jugadores.",
          );
          return;
        }
        if (step === 5 && v.startsAt && v.endsAt && v.endsAt < v.startsAt) {
          setWarning("Revisa el intervalo de fechas.");
          return;
        }
        if (
          step === 6 &&
          v.format === "LEAGUE_PLAYOFFS" &&
          Number(v.qualifiers) > n
        ) {
          setWarning("La cantidad de clasificados supera las inscripciones.");
          return;
        }
        if (step < 8) {
          setStep(step + 1);
          return;
        }
        void op.run(async () => {
          const {
            winPoints,
            drawPoints,
            lossPoints,
            qualifiers,
            seriesGames,
            timeMinutes,
            incrementSeconds,
            venue,
            forfeitPolicy,
            thirdPlace,
            tieBreaks,
            ...body
          } = v;
          const payload = Object.fromEntries(
            Object.entries(body).filter(([, x]) => x !== ""),
          );
          for (const k of ["startsAt", "endsAt"])
            if (payload[k])
              payload[k] =
                String(payload[k]) +
                "T" +
                (k === "startsAt" ? "00:00:00" : "23:59:59") +
                "-04:00";
          const t = await mutate("tournaments", {
            ...payload,
            rules: {
              winPoints,
              drawPoints,
              lossPoints,
              qualifiers: Number(qualifiers),
              seriesGames,
              timeMinutes,
              incrementSeconds,
              venue,
              forfeitPolicy,
              thirdPlace,
              tieBreaks,
            },
          });
          op.router.push("/admin/tournaments/" + t.id);
        });
      }}
    >
      <small>
        Paso {step + 1} de {steps.length}
      </small>
      <h2>{steps[step]}</h2>
      {step === 0 && (
        <>
          {input("name", "Nombre del torneo", "text", true)}
          {input("description", "Descripción")}
          {select("seasonId", "Temporada", [
            ["", "Sin temporada"],
            ...seasons.map((s) => [s.id, s.name]),
          ])}
        </>
      )}
      {step === 1 && (
        <>
          {select("format", "Sistema", [
            ["ROUND_ROBIN", "Todos contra todos"],
            ["LEAGUE_PLAYOFFS", "Liga con playoffs"],
            ["SINGLE_ELIMINATION", "Eliminación directa"],
          ])}
          {!knockout && input("legs", "Vueltas", "number", true, 1, 8)}
        </>
      )}
      {step === 2 && (
        <fieldset>
          <legend>Jugadores inscritos</legend>
          {players.length ? (
            players.map((p) => (
              <label className="row" key={p.id}>
                <Checkbox
                  aria-label={p.name}
                  checked={selected.includes(p.id)}
                  onCheckedChange={(checked) =>
                    change(
                      "playerIds",
                      checked === true
                        ? [...selected, p.id]
                        : selected.filter((id) => id !== p.id),
                    )
                  }
                />
                {p.name}
              </label>
            ))
          ) : (
            <p>Registra jugadores antes de crear un torneo.</p>
          )}
        </fieldset>
      )}
      {step === 3 && (
        <>
          {input(
            "winPoints",
            "Puntos por victoria",
            "number",
            true,
            0,
            20,
            0.5,
          )}
          {input("drawPoints", "Puntos por tablas", "number", true, 0, 20, 0.5)}
          {input(
            "lossPoints",
            "Puntos por derrota",
            "number",
            true,
            0,
            20,
            0.5,
          )}
          {input("forfeitPolicy", "Regla de incomparecencia")}
          {!knockout && (
            <fieldset>
              <legend>Criterios de desempate en orden</legend>
              {(v.tieBreaks as string[]).map((reason, index) => (
                <div key={index} className="row">
                  <label>
                    Criterio {index + 1}
                    <FormSelect
                      label={"Criterio " + (index + 1)}
                      value={reason}
                      onValueChange={(value) =>
                        change(
                          "tieBreaks",
                          (v.tieBreaks as string[]).map((r, i) =>
                            i === index ? value : r,
                          ),
                        )
                      }
                      choices={Object.entries({
                        HEAD_TO_HEAD: "Enfrentamiento directo",
                        WINS: "Victorias",
                        SONNEBORN_BERGER: "Sonneborn-Berger",
                        RATING: "Rating",
                        MANUAL: "Resolución manual",
                      }).map(([value, label]) => ({
                        value,
                        label,
                        disabled:
                          (v.tieBreaks as string[]).includes(value) &&
                          value !== reason,
                      }))}
                    />
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      change(
                        "tieBreaks",
                        (v.tieBreaks as string[]).filter((_, i) => i !== index),
                      )
                    }
                  >
                    Quitar criterio {index + 1}
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                disabled={(v.tieBreaks as string[]).length === 5}
                onClick={() => {
                  const ordered = v.tieBreaks as string[];
                  const option = [
                    "HEAD_TO_HEAD",
                    "WINS",
                    "SONNEBORN_BERGER",
                    "RATING",
                    "MANUAL",
                  ].find((x) => !ordered.includes(x));
                  if (option) change("tieBreaks", [...ordered, option]);
                }}
              >
                Añadir criterio
              </Button>
            </fieldset>
          )}
          {toggle("rated", "Afecta al rating interno")}
        </>
      )}
      {step === 4 && (
        <>
          {select("modality", "Modalidad", [
            ["BULLET", "Bala"],
            ["BLITZ", "Blitz"],
            ["RAPID", "Rápido"],
            ["CLASSICAL", "Clásico"],
          ])}
          {input("timeMinutes", "Minutos por jugador", "number", true, 1, 720)}
          {input(
            "incrementSeconds",
            "Incremento por movimiento (segundos)",
            "number",
            true,
            0,
            3600,
          )}
        </>
      )}
      {step === 5 && (
        <>
          {input("startsAt", "Fecha de inicio", "date")}
          {input("endsAt", "Fecha de finalización", "date")}
          {input("venue", "Ubicación")}
        </>
      )}
      {step === 6 &&
        (v.format === "ROUND_ROBIN" ? (
          <p>La clasificación se decide por puntos y criterios de desempate.</p>
        ) : (
          <>
            {!knockout &&
              select(
                "qualifiers",
                "Clasificados",
                ["2", "4", "8", "16"].map((x) => [x, x]),
              )}
            {input("seriesGames", "Partidas por serie", "number", true, 1, 15)}
            {(knockout ? n : Number(v.qualifiers)) >= 4 &&
              toggle("thirdPlace", "Disputar el tercer lugar")}
          </>
        ))}
      {step === 7 && summary}
      {step === 8 && (
        <>
          {summary}
          {toggle("public", "Visible en el portal público")}
        </>
      )}
      <div className="between">
        {step > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setStep(step - 1);
              setWarning("");
            }}
          >
            Atrás
          </Button>
        )}
        <Button disabled={op.busy}>
          {step === 8 ? "Crear torneo" : "Continuar"}
        </Button>
      </div>
      <p role="status">{warning || op.status}</p>
    </form>
  );
}
export function TournamentActions({
  id,
  section,
  players,
  entries,
}: {
  id: string;
  section: string;
  players: Choice[];
  entries: string[];
}) {
  const op = useMutation();
  const [preview, setPreview] = useState<
    | {
        round: number;
        bye: string | null;
        games: { whiteId: string; blackId: string }[];
      }[]
    | null
  >(null);
  const [ids, setIds] = useState(entries);
  const path = "tournaments/" + id + "/";
  const names = new Map(players.map((p) => [p.id, p.name]));
  if (section === "entries")
    return (
      <section className="panel fields">
        <h2>Inscripción</h2>
        {players.map((p) => (
          <label className="row" key={p.id}>
            <Checkbox
              aria-label={p.name}
              checked={ids.includes(p.id)}
              onCheckedChange={(checked) =>
                setIds(
                  checked === true
                    ? [...ids, p.id]
                    : ids.filter((x) => x !== p.id),
                )
              }
            />
            {p.name}
          </label>
        ))}
        <Button
          disabled={op.busy}
          onClick={() =>
            op.run(() => mutate(path + "entries", { playerIds: ids }))
          }
        >
          Guardar participantes
        </Button>
        <p role="status">{op.status}</p>
      </section>
    );
  return (
    <section className="panel fields">
      <Button
        disabled={op.busy}
        onClick={() =>
          op.run(async () => {
            if (section === "playoffs") {
              await mutate(path + "playoffs", {});
            } else
              setPreview(await mutate(path + "pairings", { preview: true }));
          })
        }
      >
        {section === "playoffs"
          ? "Resolver siguiente fase"
          : "Ver emparejamientos previstos"}
      </Button>
      {preview && (
        <>
          <p>
            {preview.length} rondas ·{" "}
            {preview.reduce((sum, r) => sum + r.games.length, 0)} partidas
          </p>
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="outline">
                Ver rondas y colores
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              {preview.map((r) => (
                <div key={r.round}>
                  <h3>Ronda {r.round}</h3>
                  {r.games.map((g) => (
                    <p key={g.whiteId}>
                      {names.get(g.whiteId)} — {names.get(g.blackId)}
                    </p>
                  ))}
                  {r.bye && <small>Descansa {names.get(r.bye)}</small>}
                </div>
              ))}
            </CollapsibleContent>
          </Collapsible>
          <Button
            disabled={op.busy}
            onClick={() =>
              op.run(async () => {
                await mutate(path + "pairings", { preview: false });
                setPreview(null);
              })
            }
          >
            Confirmar generación
          </Button>
        </>
      )}
      <p role="status">{op.status}</p>
    </section>
  );
}
export function Settings({
  name,
  timezone,
  kFactor,
  initialRating,
}: {
  name: string;
  timezone: string;
  kFactor: number;
  initialRating: number;
}) {
  const op = useMutation();
  const { register, handleSubmit } = useForm({
    defaultValues: { name, timezone, kFactor, initialRating },
  });
  return (
    <form
      className="fields panel"
      onSubmit={handleSubmit((v) =>
        op.run(() => mutate("settings", v, "PATCH")),
      )}
    >
      <label>
        Nombre del club
        <Input required {...register("name")} />
      </label>
      <label>
        Zona horaria
        <Input required {...register("timezone")} />
      </label>
      <label>
        Factor K para nuevas partidas
        <Input
          type="number"
          min={1}
          required
          {...register("kFactor", { valueAsNumber: true })}
        />
      </label>
      <label>
        Rating inicial de nuevos jugadores
        <Input
          type="number"
          min={0}
          required
          {...register("initialRating", { valueAsNumber: true })}
        />
      </label>
      <Button disabled={op.busy}>Guardar configuración</Button>
      <p role="status">{op.status}</p>
    </form>
  );
}
export function MemberEditor({
  userId,
  roles,
  label,
}: {
  userId: string;
  roles: string[];
  label: string;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Editar roles de ${label}`}
        >
          Editar roles
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar roles</DialogTitle>
          <DialogDescription className="wrap-anywhere">{label}</DialogDescription>
        </DialogHeader>
        <MemberRoleForm userId={userId} roles={roles} />
      </DialogContent>
    </Dialog>
  );
}

function MemberRoleForm({ userId, roles }: { userId: string; roles: string[] }) {
  const op = useMutation();
  const [selected, setSelected] = useState(roles);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void op.run(() => mutate("members", { userId, roles: selected }, "PATCH"));
      }}
    >
      <fieldset className="grid gap-3">
        <legend className="sr-only">Roles del miembro</legend>
        {Object.entries(roleNames)
          .filter(([role]) => role !== "SUPER_ADMIN")
          .map(([role, label]) => (
            <div className="flex items-center gap-2" key={role}>
              <Checkbox
                id={`${userId}-${role}`}
                checked={selected.includes(role)}
                onCheckedChange={(checked) =>
                  setSelected((current) =>
                    checked === true
                      ? [...current, role]
                      : current.filter((r) => r !== role),
                  )
                }
              />
              <label htmlFor={`${userId}-${role}`}>{label}</label>
            </div>
          ))}
      </fieldset>
      {op.status && <p className="text-sm" role="status">{op.status}</p>}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">Cerrar</Button>
        </DialogClose>
        <Button type="submit" disabled={op.busy || !selected.length}>
          Guardar roles
        </Button>
      </DialogFooter>
    </form>
  );
}
export function AccountLink({
  id,
  userId,
  accounts,
}: {
  id: string;
  userId: string;
  accounts: Choice[];
}) {
  const op = useMutation();
  const [selected, setSelected] = useState(userId);
  return (
    <form
      className="fields panel"
      onSubmit={(event) => {
        event.preventDefault();
        void op.run(() =>
          mutate("players/" + id, { userId: selected || null }, "PATCH"),
        );
      }}
    >
      <label>
        Cuenta asociada
        <FormSelect
          label="Cuenta asociada"
          value={selected}
          onValueChange={setSelected}
          choices={[
            { value: "", label: "Sin cuenta" },
            ...accounts.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
      </label>
      <Button disabled={op.busy}>Guardar asociación</Button>
      <p role="status">{op.status}</p>
    </form>
  );
}

export function ScheduleForm({
  id,
  arbiters,
  currentArbiter,
}: {
  id: string;
  arbiters: Choice[];
  currentArbiter: string;
}) {
  const op = useMutation();
  const [at, set] = useState(""),
    [arbiter, setArbiter] = useState(currentArbiter);
  return (
    <form
      className="fields"
      onSubmit={(event) => {
        event.preventDefault();
        void op.run(() =>
          mutate(
            "games/" + id,
            {
              ...(at
                ? {
                    scheduledAt: new Date(
                      at.replace(" ", "T") + "-04:00",
                    ).toISOString(),
                  }
                : {}),
              ...(arbiter === currentArbiter
                ? {}
                : { arbiterId: arbiter || null }),
            },
            "PATCH",
          ),
        );
      }}
    >
      <label>
        Horario (Santo Domingo)
        <DateField
          label="Horario (Santo Domingo)"
          withTime
          value={at}
          onValueChange={set}
        />
      </label>
      <label>
        Árbitro
        <FormSelect
          label="Árbitro"
          value={arbiter}
          onValueChange={setArbiter}
          choices={[
            { value: "", label: "Sin asignar" },
            ...arbiters.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
      </label>
      <Button disabled={op.busy || (!at && arbiter === currentArbiter)}>
        Guardar programación
      </Button>
      <p role="status">{op.status}</p>
    </form>
  );
}
export function TournamentEditor({
  id,
  name,
  published,
  description,
  status,
  seasons,
  seasonId,
  startsAt,
  endsAt,
  format,
  modality,
  legs,
  rated,
  canEditCompetition,
  canArchive,
}: {
  id: string;
  name: string;
  published: boolean;
  description: string;
  status: string;
  seasons: Choice[];
  seasonId: string;
  startsAt: string;
  endsAt: string;
  format: string;
  modality: string;
  legs: number;
  rated: boolean;
  canEditCompetition: boolean;
  canArchive: boolean;
}) {
  const transitions: Record<string, string[]> = {
    DRAFT: ["REGISTRATION_OPEN", "CANCELLED"],
    REGISTRATION_OPEN: ["REGISTRATION_CLOSED", "CANCELLED"],
    REGISTRATION_CLOSED: ["REGISTRATION_OPEN", "SCHEDULED", "CANCELLED"],
    SCHEDULED: ["IN_PROGRESS", "CANCELLED"],
    IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  };
  const labels: Record<string, string> = {
    DRAFT: "Borrador",
    REGISTRATION_OPEN: "Inscripción abierta",
    REGISTRATION_CLOSED: "Inscripción cerrada",
    SCHEDULED: "Programado",
    IN_PROGRESS: "En curso",
    COMPLETED: "Completado",
    CANCELLED: "Cancelado",
  };
  const op = useMutation();
  const archive = useMutation();
  const dateOnly = (value: string) =>
    value
      ? new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Santo_Domingo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date(value))
      : "";
  const dateFields = [
    {
      key: "startsAt",
      label: "Fecha de inicio",
      original: dateOnly(startsAt),
      time: "00:00:00",
    },
    {
      key: "endsAt",
      label: "Fecha de cierre",
      original: dateOnly(endsAt),
      time: "23:59:59",
    },
  ];
  return (
    <div className="stack">
      <form
        className="fields panel"
        onSubmit={(e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          const state = fields.get("status");
          const dates = Object.fromEntries(
            dateFields.flatMap(({ key, original, time }) => {
              const value = String(fields.get(key) ?? "");
              return value === original
                ? []
                : [[key, value ? value + "T" + time + "-04:00" : null]];
            }),
          );
          void op.run(() =>
            mutate(
              "tournaments/" + id,
              {
                name: fields.get("name"),
                public: fields.has("public"),
                description: fields.get("description"),
                seasonId: fields.get("seasonId") || null,
                ...dates,
                ...(canEditCompetition
                  ? {
                      format: fields.get("format"),
                      modality: fields.get("modality"),
                      legs: Number(fields.get("legs")),
                      rated: fields.has("rated"),
                    }
                  : {}),
                ...(state === status ? {} : { status: state }),
              },
              "PATCH",
            ),
          );
        }}
      >
        <label>
          Nombre
          <Input name="name" required maxLength={160} defaultValue={name} />
        </label>
        <label>
          Descripción
          <Textarea
            name="description"
            maxLength={4000}
            defaultValue={description}
          />
        </label>
        <label>
          Temporada
          <FormSelect
            name="seasonId"
            label="Temporada"
            defaultValue={seasonId}
            choices={[
              { value: "", label: "Sin temporada" },
              ...seasons.map((season) => ({ value: season.id, label: season.name })),
            ]}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {dateFields.map(({ key, label, original }) => (
            <label key={key}>
              {label}
              <DateField name={key} label={label} defaultValue={original} />
            </label>
          ))}
        </div>
        {!canEditCompetition && (
          <p>La configuración de juego queda fijada al generar las rondas.</p>
        )}
        <fieldset disabled={!canEditCompetition} className="fields">
          <legend>Configuración de juego</legend>
          <label>
            Formato
            <FormSelect
              name="format"
              label="Formato"
              defaultValue={format}
              disabled={!canEditCompetition}
              choices={[
                { value: "ROUND_ROBIN", label: "Todos contra todos" },
                { value: "LEAGUE_PLAYOFFS", label: "Liga con playoffs" },
                { value: "SINGLE_ELIMINATION", label: "Eliminación directa" },
              ]}
            />
          </label>
          <label>
            Modalidad
            <FormSelect
              name="modality"
              label="Modalidad"
              defaultValue={modality}
              disabled={!canEditCompetition}
              choices={[
                { value: "BULLET", label: "Bala" },
                { value: "BLITZ", label: "Blitz" },
                { value: "RAPID", label: "Rápido" },
                { value: "CLASSICAL", label: "Clásico" },
                { value: "GENERAL", label: "General" },
              ]}
            />
          </label>
          <label>
            Vueltas
            <Input
              name="legs"
              type="number"
              min={1}
              max={8}
              required
              defaultValue={legs}
            />
          </label>
          <label className="row justify-start">
            <Checkbox name="rated" defaultChecked={rated} />
            Afecta el rating
          </label>
        </fieldset>
        <label>
          Estado
          <FormSelect
            name="status"
            label="Estado"
            defaultValue={status}
            choices={[status, ...(transitions[status] ?? [])].map((value) => ({
              value,
              label: labels[value],
            }))}
          />
        </label>
        <label>
          <span>
            <Checkbox
              name="public"
              aria-label="Publicar torneo"
              defaultChecked={published}
            />{" "}
            Publicar torneo
          </span>
        </label>
        <Button disabled={op.busy}>Guardar cambios</Button>
        <p role="status">{op.status}</p>
      </form>
      {canArchive && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive">Eliminar torneo</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Eliminar {name}</AlertDialogTitle>
              <AlertDialogDescription>
                El torneo se retirará de la administración activa y del portal. Sus partidas, resultados e historial se conservarán.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <p role="status">{archive.status}</p>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={archive.busy}>Volver</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={archive.busy}
                onClick={(event) => {
                  event.preventDefault();
                  void archive.run(async () => {
                    await mutate("tournaments/" + id, {}, "DELETE");
                    archive.router.replace("/admin/tournaments");
                  });
                }}
              >
                Eliminar torneo
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
