export type Difficulty = "easy" | "medium" | "hard";
export type Scale = "linear" | "log";

export interface Question {
  id: string;
  text: string;
  unit: string;
  value: number;
  source: string;
  checked: string;
  difficulty: Difficulty;
  context: string;
  note: string;
  title?: string;
  scale: Scale;
  min: number;
  max: number;
  verified: boolean;
}

export interface Interval {
  lower: number;
  upper: number;
}
