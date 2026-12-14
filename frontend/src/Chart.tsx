import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts'
import { labels, priorities, type Datum } from './api'
import { State } from './ui'
const colors = ['#487b65', '#9d90c5', '#df9c72', '#79acc7', '#92bba2', '#c0848d', '#b7ae79', '#6d83ad']
export default function Chart({
  title,
  rows,
  type = 'bars',
}: {
  title: string
  rows: Datum[]
  type?: 'pie' | 'bars' | 'line'
}) {
  const names: Record<string, string> = { ...labels, ...priorities }
  const data = rows.map((r) => ({
    ...r,
    name:
      names[r.name] ||
      (type === 'line'
        ? new Date(r.name + '-01').toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' })
        : r.name),
  }))
  return (
    <section className="panel chart">
      <h3>{title}</h3>
      <ul className="sr-only">
        {data.map((d) => (
          <li key={d.name}>
            {d.name} · {d.value}
          </li>
        ))}
      </ul>
      {!data.length ? (
        <State empty />
      ) : (
        <>
          <ResponsiveContainer
            width="100%"
            height={type === 'bars' ? Math.max(220, rows.length * 35) : 220}
          >
            {type === 'pie' ? (
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  nameKey="name"
                  dataKey="value"
                  innerRadius={53}
                  outerRadius={86}
                  paddingAngle={2}
                  data={data}
                >
                  {data.map((d, i) => (
                    <Cell key={d.name} fill={colors[i % 8]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
              </PieChart>
            ) : type === 'line' ? (
              <AreaChart data={data} margin={{ left: -25, right: 18, top: 20 }}>
                <CartesianGrid vertical={false} stroke="#e4e9e2" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Area
                  isAnimationActive={false}
                  name="Bildirim"
                  type="monotone"
                  dataKey="value"
                  stroke="#315c4c"
                  strokeWidth={3}
                  fill="#ddebe1"
                />
              </AreaChart>
            ) : (
              <BarChart layout="vertical" data={data} margin={{ right: 25 }}>
                <XAxis type="number" hide />
                <YAxis dataKey="name" width={124} type="category" tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar
                  isAnimationActive={false}
                  name="Adet"
                  dataKey="value"
                  radius={[0, 6, 6, 0]}
                  barSize={16}
                  label={{ position: 'right', fontSize: 12 }}
                  fill="#76a78c"
                />
              </BarChart>
            )}
          </ResponsiveContainer>
          {type === 'pie' && (
            <div className="row wrap justify-center">
              {data.map((d, i) => (
                <small key={d.name}>
                  <i style={{ background: colors[i % 8] }} />
                  {d.name} · {d.value}
                </small>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
