/** Export library metadata for the server-rendered program pages. */
import { writeFileSync } from "node:fs";
import { library as romanian } from "../static/library-data.mjs";
export function build(library = romanian) {
  return (
    JSON.stringify(
      library.map((program) => ({
        id: program.id,
        title: program.title,
        category: program.category,
        file: program.file,
        input: program.input,
        turbo: Boolean(program.turbo),
        description: program.description,
        domain: program.domain,
        explanation: program.explanation,
        memory: program.memory,
        // Binary and self-referential outputs are described, not printed.
        cases: program.cases
          .filter((sample) => typeof sample.expected === "string")
          .map(({ input, expected }) => ({ input, expected })),
      })),
      null,
      1,
    ) + "\n"
  );
}
if (process.argv[1] === new URL(import.meta.url).pathname)
  writeFileSync(new URL("../data/programs.json", import.meta.url), build());
