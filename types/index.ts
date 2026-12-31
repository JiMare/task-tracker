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

export type AuthUser = {
  id: string;
  username: string;
};
