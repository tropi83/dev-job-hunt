import type { Cv } from "./format.ts";

/** The CV of an invented person. `cv new` starts from it, so it shows each kind of section. */
export const exampleCv: Cv = {
  $schema: "../schemas/cv-1.json",
  version: 1,
  language: "en",
  theme: "default",
  scale: 1,
  basics: {
    firstName: "Camille",
    lastName: "EXEMPLE",
    label: "Web developer",
    contacts: [
      { type: "location", text: "Example City" },
      { type: "email", text: "camille@example.com" },
      { type: "url", text: "camille.example.com" },
    ],
    summary: {
      title: "Profile",
      text: "Six years on web applications, from the first sketch to production. At ease in a team, careful about tests, accessibility and security.",
    },
  },
  sections: [
    {
      type: "skills",
      title: "Skills",
      items: [
        { name: "Languages", keywords: ["TypeScript", "SQL", "HTML and CSS"] },
        { name: "Tools", keywords: ["Node.js", "PostgreSQL", "Git"] },
      ],
    },
    {
      type: "work",
      title: "Experience",
      items: [
        {
          dates: "2023 - 2026",
          startDate: "2023-04",
          endDate: "2026-09",
          position: "Full stack developer",
          name: "Fictional Workshop",
          location: "Example City",
          highlights: [
            [
              "Cut the build from ",
              { bold: "12 to 3 minutes" },
              { break: true },
              "on every branch",
            ],
            "Wrote the end-to-end tests of the customer area",
          ],
        },
        {
          dates: "2020 - 2023",
          startDate: "2020-09",
          endDate: "2023-03",
          position: "Web developer",
          name: "Imaginary Company",
          highlights: ["Fixed the accessibility of the public site"],
        },
      ],
    },
    {
      type: "projects",
      title: "Projects",
      items: [
        {
          dates: "2025",
          name: "Invented Atlas",
          url: "https://atlas.example.com/",
          description: "A map of places that do not exist",
          highlights: ["Read by three imaginary schools"],
        },
      ],
    },
    {
      type: "education",
      title: "Education",
      items: [
        {
          dates: "2020",
          studyType: "Bachelor's degree, web development",
          institution: "Invented University",
          lines: ["A final project on accessible forms"],
          column: 1,
        },
        {
          dates: "2017",
          studyType: "Secondary school diploma",
          institution: "Example High School",
          column: 2,
        },
      ],
    },
    {
      type: "certificates",
      title: "Certificates",
      items: [
        {
          dates: "2024",
          name: "Accessible web",
          issuer: "Example Institute",
          url: "https://institute.example.com/accessible-web",
        },
      ],
    },
    {
      type: "languages",
      title: "Languages",
      items: [
        { language: "French", fluency: "Native" },
        { language: "English", fluency: "Fluent" },
      ],
    },
    {
      type: "interests",
      title: "Interests",
      items: [{ name: "Hiking" }, { name: "Chess" }],
    },
    {
      type: "other",
      title: "Other",
      lines: ["Available within a month", "Driving licence"],
    },
  ],
};
