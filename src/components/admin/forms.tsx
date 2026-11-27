"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
export interface Choice {
  id: string;
  name: string;
}
type Value = string | number | boolean | string[];
type Fields = Record<string, Value>;
async function mutate(path: string, payload: unknown, method = "POST") {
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
function useMutation() {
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
  const { register, handleSubmit } = useForm<Fields>({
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
            <input required {...register("firstName")} />
          </label>
          <label>
            Apellido
            <input required {...register("lastName")} />
          </label>
          <label>
            Nombre deportivo
            <input {...register("name")} />
          </label>
          <label>
            Biografía
            <textarea {...register("bio")} />
          </label>
          {!id && (
            <label>
              Rating inicial
              <input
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
                <input type="checkbox" {...register("active")} /> Jugador activo
              </span>
            </label>
          )}
        </>
      ) : (
        <>
          <label>
            Nombre de la temporada
            <input required {...register("name")} />
          </label>
          <label>
            Desde
            <input type="date" required {...register("startsAt")} />
          </label>
          <label>
            Hasta
            <input type="date" required {...register("endsAt")} />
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
      <input
        type={type}
        required={required}
        value={String(v[k] ?? "")}
        min={type === "number" ? min : undefined}
        max={type === "number" ? max : undefined}
        step={increment}
        onChange={(e) =>
          change(k, type === "number" ? Number(e.target.value) : e.target.value)
        }
      />
    </label>
  );
  const select = (k: string, label: string, choices: string[][]) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={String(v[k] ?? "")}
        onChange={(e) => change(k, e.target.value)}
      >
        {choices.map(([val, name]) => (
          <option key={val} value={val}>
            {name}
          </option>
        ))}
      </select>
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
        <input
          type="checkbox"
          checked={Boolean(v[k])}
          onChange={(e) => change(k, e.target.checked)}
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
                <input
                  type="checkbox"
                  checked={selected.includes(p.id)}
                  onChange={(e) =>
                    change(
                      "playerIds",
                      e.target.checked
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
                    <select
                      value={reason}
                      onChange={(e) =>
                        change(
                          "tieBreaks",
                          (v.tieBreaks as string[]).map((r, i) =>
                            i === index ? e.target.value : r,
                          ),
                        )
                      }
                    >
                      {Object.entries({
                        HEAD_TO_HEAD: "Enfrentamiento directo",
                        WINS: "Victorias",
                        SONNEBORN_BERGER: "Sonneborn-Berger",
                        RATING: "Rating",
                        MANUAL: "Resolución manual",
                      }).map(([value, label]) => (
                        <option
                          key={value}
                          value={value}
                          disabled={
                            (v.tieBreaks as string[]).includes(value) &&
                            value !== reason
                          }
                        >
                          {label}
                        </option>
                      ))}
                    </select>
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
            <input
              type="checkbox"
              checked={ids.includes(p.id)}
              onChange={(e) =>
                setIds(
                  e.target.checked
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
          <details>
            <summary>Ver rondas y colores</summary>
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
          </details>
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
export function ResultForm({ id, status }: { id: string; status: string }) {
  const op = useMutation();
  const { register, handleSubmit } = useForm<{
    result: string;
    reason: string;
    playedAt: string;
    pgn: string;
    fen: string;
  }>();
  if (["COMPLETED", "RESULT_CONFIRMED"].includes(status))
    return <span>Confirmada</span>;
  if (status === "RESULT_SUBMITTED")
    return (
      <div>
        <Button
          disabled={op.busy}
          onClick={() => op.run(() => mutate("games/" + id + "/confirm", {}))}
        >
          Confirmar resultado
        </Button>
        <p role="status">{op.status}</p>
      </div>
    );
  return (
    <details>
      <summary>Registrar resultado</summary>
      <form
        className="fields"
        onSubmit={handleSubmit((v) =>
          op.run(() =>
            mutate("games/" + id + "/results", {
              ...v,
              playedAt: new Date(v.playedAt + "-04:00").toISOString(),
            }),
          ),
        )}
      >
        <label>
          Resultado
          <select aria-label="Resultado" {...register("result")}>
            <option>1-0</option>
            <option>0-1</option>
            <option value="1/2-1/2">½-½</option>
          </select>
        </label>
        <label>
          Finalización
          <select {...register("reason")}>
            {Object.entries({
              CHECKMATE: "Jaque mate",
              RESIGNATION: "Rendición",
              TIME: "Tiempo",
              STALEMATE: "Ahogado",
              DRAW_AGREEMENT: "Acuerdo de tablas",
              THREEFOLD_REPETITION: "Triple repetición",
              FIFTY_MOVE_RULE: "Regla de 50 movimientos",
              INSUFFICIENT_MATERIAL: "Material insuficiente",
              FORFEIT: "Incomparecencia",
              ARBITER_DECISION: "Decisión arbitral",
              OTHER: "Otra",
            }).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fecha real (Santo Domingo)
          <input type="datetime-local" required {...register("playedAt")} />
        </label>
        <label>
          PGN opcional
          <textarea {...register("pgn")} maxLength={65536} />
        </label>
        <label>
          FEN opcional
          <input {...register("fen")} maxLength={120} />
        </label>
        <Button disabled={op.busy}>Enviar resultado</Button>
        <p role="status">{op.status}</p>
      </form>
    </details>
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
        <input required {...register("name")} />
      </label>
      <label>
        Zona horaria
        <input required {...register("timezone")} />
      </label>
      <label>
        Factor K para nuevas partidas
        <input
          type="number"
          min={1}
          required
          {...register("kFactor", { valueAsNumber: true })}
        />
      </label>
      <label>
        Rating inicial de nuevos jugadores
        <input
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
const roleNames: Record<string, string> = {
  CLUB_ADMIN: "Administrador del club",
  TOURNAMENT_MANAGER: "Director de torneo",
  ARBITER: "Árbitro",
  PLAYER: "Jugador",
  VIEWER: "Espectador",
  SUPER_ADMIN: "Superadministrador",
};
export function MemberEditor({
  userId,
  roles,
  locked,
}: {
  userId: string;
  roles: string[];
  locked: boolean;
}) {
  const op = useMutation();
  const [selected, set] = useState(roles);
  return (
    <details>
      <summary>{roles.map((r) => roleNames[r]).join(", ")}</summary>
      {!locked && (
        <div className="fields">
          {Object.entries(roleNames)
            .filter(([r]) => r !== "SUPER_ADMIN")
            .map(([key, label]) => (
              <label className="row" key={key}>
                <input
                  type="checkbox"
                  checked={selected.includes(key)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...selected, key]
                        : selected.filter((r) => r !== key),
                    )
                  }
                />
                {label}
              </label>
            ))}
          <Button
            disabled={op.busy || !selected.length}
            onClick={() =>
              op.run(() =>
                mutate("members", { userId, roles: selected }, "PATCH"),
              )
            }
          >
            Guardar roles
          </Button>
        </div>
      )}
      <p role="status">{op.status}</p>
    </details>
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
        <select
          aria-label="Cuenta asociada"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="">Sin cuenta</option>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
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
                ? { scheduledAt: new Date(at + "-04:00").toISOString() }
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
        <input
          type="datetime-local"
          value={at}
          onChange={(event) => set(event.target.value)}
        />
      </label>
      <label>
        Árbitro
        <select
          aria-label="Árbitro"
          value={arbiter}
          onChange={(event) => setArbiter(event.target.value)}
        >
          <option value="">Sin asignar</option>
          {arbiters.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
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
  published,
  description,
  status,
}: {
  id: string;
  published: boolean;
  description: string;
  status: string;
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
  const [state, setState] = useState(status),
    [pub, setPub] = useState(published),
    [desc, setDesc] = useState(description);
  const op = useMutation();
  return (
    <form
      className="fields panel"
      onSubmit={(e) => {
        e.preventDefault();
        void op.run(() =>
          mutate(
            "tournaments/" + id,
            {
              public: pub,
              description: desc,
              ...(state === status ? {} : { status: state }),
            },
            "PATCH",
          ),
        );
      }}
    >
      <label>
        Descripción
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} />
      </label>
      <label>
        Estado
        <select value={state} onChange={(e) => setState(e.target.value)}>
          {[status, ...(transitions[status] ?? [])].map((s) => (
            <option key={s} value={s}>
              {labels[s]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>
          <input
            type="checkbox"
            checked={pub}
            onChange={(e) => setPub(e.target.checked)}
          />{" "}
          Publicar torneo
        </span>
      </label>
      <Button disabled={op.busy}>Guardar cambios</Button>
      <p role="status">{op.status}</p>
    </form>
  );
}
