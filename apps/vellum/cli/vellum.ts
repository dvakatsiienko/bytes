import { resolve } from 'node:path';

import { decisionsFilesOf, InputError } from '../server/store/index.ts';
import { argsInOurs, OLD_VERB } from '../wire/index.ts';
import { blueprint, BLUEPRINT, blueprintUsage } from './blueprint.ts';
import { clear } from './clear.ts';
import { comments } from './comments.ts';
import { origin, sayPlace } from './ensure-server.ts';
import { mark } from './mark.ts';
import { replies } from './replies.ts';
import { round } from './round.ts';
import { wait } from './wait.ts';

const usage = `vellum <verb> <design dir> — the agents' side of vellum

  round <design>                   check decisions.json, announce the round, print one line with one link: write it
                                   to dima in your chat. it goes out with comments alone too; a second call for
                                   the same round tells of your comments no link told of yet, or exits 1
  wait <design>                    one block each time dima wakes you, with all he ticked since the last one,
                                   until stopped; run it under Monitor. a tick alone wakes nobody: at a pause of
                                   yours read those by replies --new. a wake made while no wait ran is
                                   printed first
  replies <design> [filters]       what dima answered in this round, one short block a decision, every version,
                                   newest first; a filter looks through every round:
                                     --all           the whole history
                                     --new           what nobody read yet, and marks it read
                                     --round <n>     said in that round
                                     --decision <decision-id>  one decision, or several, each with its --decision
                                     --search <text> in the questions, picks and notes
                                     --handover <id> one handover as wait printed it, its comments too;
                                                     the last line of a long print is this call
  clear <design>                   move the finished rounds' files to the Trash; a round with a reply not sent
                                   or not printed by a wait, a decision still open, or a line that cannot be
                                   read is kept and named, exit 1
  mark <design> <decision>… seen        the designer read these answers, any number in one call; <decision> is decision-1,
                                   or decision-1@2 as wait prints it: the version you were given. wait and
                                   replies --new do it by themselves
  mark <design> <decision>… applied <v> they landed in screen version <v> (e.g. v1.20); a decision that cannot be
                                   marked is named, the others are marked, exit 1

  comments <design> --as <name>    the comments on the screens, for any agent, by your own name; every open one, each
                                   time, whole, with its element and whose word it waits for
  comments <design> --as <name> 5 7   these, resolved ones too
                                   «picture: <path>» under his words is a picture he added: open it
  comments <design> claim --as <name>
                                   «process comments»: take on every one that waits for an agent, for ten
                                   minutes; one another agent is on, or that waits for dima, is left out
  comments <design> answer --as <name>
                                   many answers in one call, lines on the standard input:
                                     #5 resolve <what you did>
                                     #7 reply <your question>, and it waits for dima
                                     #7 pick <what you would take>, the next round of one opened with --ask
                                     #8 reopen
                                   the same call again adds nothing; a refused one is named, exit 1
  comments <design> open --as <name> <screen> <element> <words>
                                   a comment of your own; <element> is its data-vellum number, its id or
                                   words on it, and one that fits several lists them. begin with your
                                   question: dima sees the first words, large, before anything else
      … --ask                      it asks him: he can tick it or press «replay», another round. --pick "<yours>"
                                   says what you would take, and a tick is a yes to that. a list prints where
                                   it stands: open, ticked, answered or replay. resolve one once you did what he ticked

${ blueprintUsage }

  the page and every write go through vellum's server at ${ origin }, started when it is down.
  VELLUM_URL names another server, VELLUM_DESIGNS another folder of designs,
  VELLUM_REPOS other repos with drawings, VELLUM_DATA another place for their edits.`;

const verbs: Record<
  string,
  (designDir: string, args: string[]) => Promise<void>
> = { clear, comments, mark, replies, round, wait };

// what he pasted or a screen holds must not steer the terminal or the session that reads it, whichever line prints it
for (const out of [ process.stdout, process.stderr ]) {
  const write = out.write.bind(out) as (
    text: unknown,
    ...how: never[]
  ) => boolean;
  out.write = (text: unknown, ...how: never[]) =>
    write(
      typeof text === 'string' ? text.replaceAll(/[^\P{Cc}\n\t]/gu, '') : text,
      ...how,
    );
}

const fail = (message: string, code = 2): never => {
  console.error(`vellum: ${ message }`);
  process.exit(code);
};

const [ name, designArg, ...rest ] = process.argv.slice(2);
if (!name || name === '--help' || name === '-h') {
  console.log(usage);
  process.exit(name ? 0 : 2);
}
const runVerb = async (name: string) => {
  const verb =
    (Object.hasOwn(verbs, name) ? verbs[ name ] : undefined) ??
    fail(`no verb ${ name } — vellum --help`);
  if (!designArg) fail(`${ name } needs a design dir — vellum --help`);
  const designDir = resolve(designArg ?? '');
  await sayPlace();
  if (decisionsFilesOf(designDir).length === 0)
    fail(`no decisions.json or decisions.json in ${ designDir }`);
  await verb(designDir, rest);
};

try {
  if (name === BLUEPRINT || name === OLD_VERB) {
    await sayPlace();
    const args = process.argv.slice(3);
    if (name === OLD_VERB)
      console.error(
        `vellum: «${ OLD_VERB }» is «${ BLUEPRINT }» now, and «board» is «screen»: bun run vellum ${ BLUEPRINT } …`,
      );
    await blueprint(name === OLD_VERB ? argsInOurs(args) : args);
  } else await runVerb(name);
} catch (error) {
  // no exit by hand: a reader at a pipe would get the first 64 kB of a long list and no word of the rest
  console.error(
    `vellum: ${ error instanceof Error ? error.message : String(error) }`,
  );
  process.exitCode = error instanceof InputError ? 1 : 2;
}
