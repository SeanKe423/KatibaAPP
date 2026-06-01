export type QuickTopic = {
  icon: string;
  label: string;
  summary: string;
  chap: number;
  art: number;
  /** Sent to Ask AI only when the user taps "Ask AI". */
  askPrompt: string;
};

export const QUICK_TOPICS: QuickTopic[] = [
  {
    icon: "shield",
    label: "My rights",
    summary:
      "Chapter 4 lists your Bill of Rights — life, dignity, equality, privacy, fair trial, and more. Some rights (like freedom from torture) can never be limited; others may be limited only in ways allowed by Article 24.",
    chap: 4,
    art: 19,
    askPrompt: "What are my fundamental rights under the Constitution?",
  },
  {
    icon: "building-community",
    label: "Government",
    summary:
      "Sovereign power belongs to the people. National government has three arms — Parliament (laws), the Executive (President and Cabinet), and the Judiciary (courts) — each with separate roles under the Constitution.",
    chap: 9,
    art: 132,
    askPrompt: "How is the national government structured under the Constitution?",
  },
  {
    icon: "map-pin",
    label: "Devolution",
    summary:
      "Kenya has 47 counties. Devolution transfers power, resources, and representation closer to citizens. County governments have assemblies and executives; the Senate protects county interests at national level.",
    chap: 11,
    art: 176,
    askPrompt: "What is devolution and how do counties work?",
  },
  {
    icon: "users",
    label: "Participation",
    summary:
      "Citizens exercise sovereign power directly (e.g. voting, referenda) and through elected representatives. You have political rights to vote, stand for office, join parties, and take part in public affairs.",
    chap: 4,
    art: 38,
    askPrompt: "How can citizens participate in governance?",
  },
  {
    icon: "briefcase",
    label: "Labour rights",
    summary:
      "Every worker has fair labour practices — reasonable pay, rest, leave, safe conditions, and union membership. Employers must register with labour regulators; disputes can go to employment courts.",
    chap: 4,
    art: 41,
    askPrompt: "What are my labour rights under the Constitution?",
  },
  {
    icon: "leaf",
    label: "Environment",
    summary:
      "Everyone has a right to a clean and healthy environment. The State must protect biodiversity, manage natural resources sustainably, and ensure sustainable development, including for future generations.",
    chap: 4,
    art: 42,
    askPrompt: "What does the Constitution say about the environment?",
  },
];
