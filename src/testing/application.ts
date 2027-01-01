import type { Application } from "../core/jobs/application.ts";

/** An application of the invented person of `exampleCv`, whose CV is named "web". */
export const exampleApplication: Application = {
  version: 1,
  cv: "web",
  offer: {
    company: "Fictional Workshop",
    title: "Full stack developer",
    url: "https://jobs.example.com/42",
  },
  steps: [{ on: "2027-01-04", state: "prepared" }],
  changes: {
    label: "Full stack developer",
    summary: { title: "About me", text: "At ease with accessible forms." },
    skills: [{ name: "Tools", keywords: ["Git", "Node.js"] }],
  },
};
