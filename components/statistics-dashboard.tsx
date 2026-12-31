"use client";

import { useEffect, useState } from "react";
import { Input, Spinner } from "@nextui-org/react";
import { FormSelect } from "@/components/form-select";
import { getStatistics } from "@/service/statistics";
import type { ProjectStatistics, Statistics, StatisticsPeriod } from "@/types";

const months = ["Leden", "Únor", "Březen", "Duben", "Květen", "Červen", "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec"];
const colors = ["#6ee7b7", "#c4b5fd", "#7dd3fc", "#fcd34d", "#f9a8d4", "#67e8f9", "#a5b4fc", "#bef264"];
const numberFormat = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 1 });

function colorFor(project: ProjectStatistics) {
  return project.id === null ? "#a1a1aa" : colors[(project.id - 1) % colors.length];
}

function duration(minutes: number) {
  return `${Math.floor(minutes / 60).toLocaleString("cs-CZ")} h ${minutes % 60} min`;
}

function ProjectCharts({ statistics }: { statistics: Statistics }) {
  const { projects, totalMinutes } = statistics;
  const largest = Math.max(...projects.map((project) => project.minutes));
  const segments: { project: ProjectStatistics; percent: number; start: number }[] = [];
  for (const project of projects) {
    const previous = segments[segments.length - 1];
    segments.push({
      project,
      percent: project.minutes / totalMinutes * 100,
      start: previous ? previous.start + previous.percent : 0,
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <figure aria-label="Čas podle projektů" className="rounded-2xl bg-content1 p-6 shadow-small sm:p-8">
        <figcaption className="mb-7 text-lg font-semibold">Čas podle projektů</figcaption>
        <ul className="max-h-[28rem] space-y-6 overflow-y-auto pr-1">
          {projects.map((project) => (
            <li key={project.id ?? "unassigned"}>
              <div className="mb-2 flex items-baseline justify-between gap-4 text-small">
                <span className="min-w-0 break-words">{project.name}</span>
                <span className="shrink-0 tabular-nums text-default-500">{duration(project.minutes)}</span>
              </div>
              <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-default-100">
                <div className="h-full rounded-full" style={{ width: `${project.minutes / largest * 100}%`, backgroundColor: colorFor(project) }} />
              </div>
            </li>
          ))}
        </ul>
      </figure>

      <figure aria-label="Podíl projektů na zaznamenaném čase" className="rounded-2xl bg-content1 p-6 shadow-small sm:p-8">
        <figcaption className="mb-5 text-lg font-semibold">Podíl projektů</figcaption>
        <svg role="img" aria-label="Kruhový graf podílů projektů" viewBox="0 0 220 220" className="mx-auto w-full max-w-[16rem]">
          <circle cx="110" cy="110" r="82" fill="none" stroke="currentColor" strokeWidth="26" className="text-default-100" />
          {segments.map(({ project, percent, start }) => (
              <circle key={project.id ?? "unassigned"} cx="110" cy="110" r="82" fill="none" stroke={colorFor(project)} strokeWidth="26" pathLength="100" strokeDasharray={`${percent} ${100 - percent}`} strokeDashoffset={-start} transform="rotate(-90 110 110)" />
          ))}
          <text x="110" y="108" textAnchor="middle" className="fill-foreground text-3xl font-semibold">
            {new Intl.NumberFormat("cs-CZ", { notation: "compact", maximumFractionDigits: 1 }).format(totalMinutes / 60)}
          </text>
          <text x="110" y="132" textAnchor="middle" className="fill-default-500 text-small">hodin celkem</text>
        </svg>
        <ul className="mt-5 max-h-52 space-y-3 overflow-y-auto pr-1 text-small">
          {projects.map((project) => (
            <li key={project.id ?? "unassigned"} className="flex items-center gap-3">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colorFor(project) }} />
              <span className="min-w-0 flex-1 break-words">{project.name}</span>
              <span className="shrink-0 tabular-nums text-default-500">{numberFormat.format(project.minutes / totalMinutes * 100)} %</span>
            </li>
          ))}
        </ul>
      </figure>
    </div>
  );
}

export function StatisticsDashboard({ initialYear, initialMonth }: { initialYear: number; initialMonth: number }) {
  const [period, setPeriod] = useState<StatisticsPeriod>("year");
  const [year, setYear] = useState(String(initialYear));
  const [month, setMonth] = useState(initialMonth);
  const [loaded, setLoaded] = useState<{ key: string; data?: Statistics; error?: string }>({ key: "" });
  const selectedYear = Number(year);
  const validYear = /^\d{1,4}$/.test(year) && selectedYear >= 1 && selectedYear <= 9999;
  const requestKey = `${period}:${selectedYear}:${month}`;

  useEffect(() => {
    if (!validYear) return;
    const controller = new AbortController();
    let active = true;
    getStatistics(period, selectedYear, month, controller.signal).then((data) => {
      if (active) setLoaded({ key: requestKey, data });
    }).catch((error: unknown) => {
      if (active) setLoaded({ key: requestKey, error: error instanceof Error ? error.message : "Statistiky se nepodařilo načíst." });
    });
    return () => { active = false; controller.abort(); };
  }, [period, selectedYear, month, requestKey, validYear]);

  const current = loaded.key === requestKey ? loaded : null;
  const data = validYear ? current?.data : undefined;
  const loading = validYear && !current;

  return (
    <div className="space-y-6 pb-12">
      <div className="grid gap-5 rounded-2xl bg-content1 p-6 shadow-small sm:grid-cols-3 sm:p-8">
        <FormSelect label="Období" value={period} onChange={(event) => setPeriod(event.target.value as StatisticsPeriod)}>
          <option value="year" className="bg-content1">Celý rok</option>
          <option value="month" className="bg-content1">Měsíc</option>
        </FormSelect>
        <Input
          type="number"
          label="Rok"
          labelPlacement="outside"
          placeholder=" "
          variant="flat"
          min={1}
          max={9999}
          step={1}
          value={year}
          onValueChange={setYear}
          classNames={{ inputWrapper: "group-data-[focus-visible=true]:ring-0 group-data-[focus-visible=true]:ring-offset-0" }}
        />
        {period === "month" && (
          <FormSelect label="Měsíc" value={month} onChange={(event) => setMonth(Number(event.target.value))}>
            {months.map((name, index) => <option key={name} value={index + 1} className="bg-content1">{name}</option>)}
          </FormSelect>
        )}
      </div>
      <p className="text-small text-default-500">Čas se počítá podle data úkolu a jeho aktuálního projektu.</p>
      {!validYear && <p role="alert" className="text-small text-danger">Zadejte platný rok od 1 do 9999.</p>}
      {validYear && current?.error && <p role="alert" className="text-small text-danger">{current.error}</p>}
      {loading && <div role="status" className="flex min-h-64 items-center justify-center gap-3 text-default-500"><Spinner color="default" size="sm" />Načítání statistik…</div>}
      {data && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl bg-content1 p-6 shadow-small sm:p-8">
            <div>
              <p className="mb-2 text-small text-default-500">{period === "year" ? `Celý rok ${selectedYear}` : `${months[month - 1]} ${selectedYear}`}</p>
              <h2 className="text-lg font-medium">Zaznamenaný čas</h2>
            </div>
            <p data-testid="statistics-total" className="text-3xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-300">{duration(data.totalMinutes)}</p>
          </div>
          {data.totalMinutes > 0 ? <ProjectCharts statistics={data} /> : <p role="status" className="rounded-2xl bg-content1 p-8 text-center text-default-500">Pro vybrané období zatím není zaznamenaný čas.</p>}
        </>
      )}
    </div>
  );
}
