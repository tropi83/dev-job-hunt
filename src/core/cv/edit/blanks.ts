import type { Section } from "../format.ts";

type SectionOf<T extends Section["type"]> = Extract<Section, { type: T }>;

/** A new part, with one item to fill. Its empty texts are shown, and never written in the file. */
export const blankSections: {
  readonly [T in Section["type"]]: SectionOf<T>;
} = {
  skills: {
    type: "skills",
    title: "",
    items: [{ name: "", keywords: [""] }],
  },
  work: {
    type: "work",
    title: "",
    items: [
      { dates: "", position: "", name: "", location: "", highlights: [""] },
    ],
  },
  projects: {
    type: "projects",
    title: "",
    items: [{ dates: "", name: "", description: "", highlights: [""] }],
  },
  education: {
    type: "education",
    title: "",
    items: [{ dates: "", studyType: "", institution: "", lines: [""] }],
  },
  certificates: {
    type: "certificates",
    title: "",
    items: [{ dates: "", name: "", issuer: "" }],
  },
  languages: {
    type: "languages",
    title: "",
    items: [{ language: "", fluency: "" }],
  },
  interests: { type: "interests", title: "", items: [{ name: "" }] },
  other: { type: "other", title: "", lines: [""] },
};

export const sectionTypes = Object.keys(blankSections) as Section["type"][];
