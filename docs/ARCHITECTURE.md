# The architecture

## The layers

```
            src/cli/main.ts          the only place where all is connected
             /           \
     src/cli/             src/adapters/
     reads the arguments  talks to the disk and the system
         |     \              |
         |   src/messages/    |  implements the ports
         |     |              |
         +--> src/core/ <-----+
              the logic, without I/O
```

An arrow goes from the one that knows to the one that is known. `core` knows nobody.

| Folder              | Holds                                                                  | Never imports                                                                          |
| ------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `src/core`          | the logic, the names of errors, and the ports: the interfaces it needs | the other folders, nor a package except `zod`, nor a module of Node except `node:path` |
| `src/adapters`      | one real implementation of each port                                   | `cli`, `messages`                                                                      |
| `src/messages`      | the texts for the user                                                 |                                                                                        |
| `src/cli`           | the arguments, the text or the JSON, the exit code                     | `adapters`, except `main.ts`                                                           |
| `src/editor/page`   | the pages of the editor: JavaScript that the browser runs as it is     | anything but types                                                                     |
| `src/testing`       | what several tests share. The program never imports it                 |                                                                                        |
| `themes/default`    | the theme that the tool brings. It holds no code                       |                                                                                        |
| `skills`            | what Claude Code reads to use the tool. It holds no code               |                                                                                        |
| `tools/guard`       | the guard that protects the repository. It is not part of the product  |                                                                                        |
| `tools/language`    | the check that keeps the repository in English                         |                                                                                        |
| `tools/messages.ts` | the texts of the tools                                                 |                                                                                        |

ESLint refuses the imports of the right column: see `eslint.config.js`.

## The errors

- An expected error is a value that `core` returns, by its name. `messages` makes a sentence of it.
- An unexpected error is an exception. Only `main.ts` catches it.

## Where to add what

- **A function of the product**: a folder in `src/core`, with its ports and its tests beside it.
- **An access to the disk, the network or a program**: a port in `src/core`, its adapter in `src/adapters`, then its connection
  in `src/cli/main.ts`.
- **A theme**: a folder like `themes/default`. The classes that its style sheet may use are listed in `src/core/cv/page.ts`, and what
  it may not hold in `src/core/theme`. It comes with the licenses of its fonts and of its icons.
- **A skill**: a folder in `skills`, whose `SKILL.md` runs the tool with `{{tool}}`. A test checks the commands and the errors it names. What
  has to be true whatever Claude does is enforced by the code, not by a skill.
- **Something in the editor**: what it does to a CV in `src/core/cv/edit`, and to an application in `src/core/jobs/edit`, where the tests need no
  browser. Both save their files with `src/core/cv/edit/file-session.ts`. A change of an application is one of its CV, made on the adapted
  sheet: only what differs is kept, by `src/core/jobs/adapt-cv.ts`. A page only shows what the program gives, and sends what the person
  asks. Its texts come from `src/messages`.
- **An error**: its name in `src/core/error-names.ts`. `tsc` and the tests then ask for its sentence, its scenario and its line in
  [CLI.md](CLI.md).

## The tests

They are beside the code, in `*.test.ts`. Those of `core` and `cli` invent a machine in memory. Those of the adapters and of
`main.ts` work in a temporary folder, and with the Google Chrome of the machine. People, companies and paths are invented.

## The decisions

They are in [docs/ccgh-bridge/app/decisions](ccgh-bridge/app/decisions), and their reasons in the brainstorm of each iteration.
