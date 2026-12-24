/** Export library and game metadata for the server-rendered pages. */
import { writeFileSync } from "node:fs";
import { library as romanian } from "../static/library-data.mjs";
import { games as romanianGames } from "../static/arcade-data.mjs";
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
export function buildGames(games = romanianGames) {
  return (
    JSON.stringify(
      games.map(({ id, name, title, file, description, help, how }) => ({
        id,
        name,
        title,
        file,
        description,
        help,
        how,
      })),
      null,
      1,
    ) + "\n"
  );
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  writeFileSync(new URL("../data/programs.json", import.meta.url), build());
  writeFileSync(new URL("../data/games.json", import.meta.url), buildGames());
}
