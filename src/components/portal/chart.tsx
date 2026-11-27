"use client";
import {
  BarChart,
  Bar,
  CartesianGrid,
  LineChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export function Chart({
  data,
  line = false,
}: {
  data: { name: string; value: number }[];
  line?: boolean;
}) {
  const shared = (
    <>
      <CartesianGrid strokeDasharray="3 4" />
      <XAxis dataKey="name" fontSize={11} />
      <YAxis fontSize={11} width={42} />
      <Tooltip />
    </>
  );
  return (
    <div
      role="img"
      aria-label={data.map((d) => d.name + " " + d.value).join(", ")}
      style={{ height: 230, minWidth: 0 }}
    >
      <ResponsiveContainer>
        {line ? (
          <LineChart data={data}>
            {shared}
            <Line
              dataKey="value"
              name="Rating"
              stroke="#43816a"
              strokeWidth={3}
            />
          </LineChart>
        ) : (
          <BarChart data={data}>
            {shared}
            <Bar
              dataKey="value"
              name="Cantidad"
              fill="#43816a"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
