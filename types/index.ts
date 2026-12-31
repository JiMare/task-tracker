import {SVGProps} from "react";

export type IconSvgProps = SVGProps<SVGSVGElement> & {
  size?: number | string;
};

export type Task = {
  id: number;
  name: string;
  created: string;
  time: string;
  project_id: number | null;
};

export type Project = {
  id: number;
  name: string;
};

export type StatisticsPeriod = "year" | "month";

export type ProjectStatistics = {
  id: number | null;
  name: string;
  minutes: number;
};

export type Statistics = {
  period: StatisticsPeriod;
  year: number;
  month: number | null;
  totalMinutes: number;
  projects: ProjectStatistics[];
};

export type AuthUser = {
  id: string;
  username: string;
};
