export type NatureWorldId =
  | "mist-forest"
  | "morning-meadow"
  | "clouded-sea"
  | "mountain-wind"
  | "rain-garden"
  | "river-valley"
  | "desert-stars"
  | "tropical-rainforest"
  | "frozen-lake"
  | "twilight-valley"
  | "volcanic-island"
  | "deep-cave";

export type AnswerChoice = {
  id: string;
  text: string;
  reply: string;
  weights: Partial<Record<NatureWorldId, number>>;
};

export type JourneyQuestion = {
  id: string;
  chapter: string;
  title: string;
  prompt: string;
  choices: AnswerChoice[];
};

export type NatureResult = {
  id: NatureWorldId;
  worldName: string;
  quote: string;
  comfort: string;
  seen: string;
  strengths: string[];
  untold: string;
  smallStep: string;
};
