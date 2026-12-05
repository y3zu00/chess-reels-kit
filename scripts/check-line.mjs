// Checks an opening script's chess before anything is rendered: every move is legal, and Stockfish's view of each one.
// usage: node scripts/check-line.mjs "e4 e5 Nf3 ..." [depth] [--fen "<FEN>"]   (--fen: a puzzle that starts from that position)
import { Chess } from "chess.js";
import { spawn } from "node:child_process";

const engine = spawn("stockfish");
let buffer = "";
const waiters = [];
engine.stdout.on("data", (d) => {
  buffer += d;
  let i;
  while ((i = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, i).trim();
    buffer = buffer.slice(i + 1);
    for (const w of [...waiters]) w(line);
  }
});
const send = (s) => engine.stdin.write(s + "\n");

export const evaluate = (fen, depth = 22, multipv = 2) =>
  new Promise((resolve) => {
    const lines = {};
    const w = (line) => {
      const m = line.match(/^info depth (\d+) .*multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)$/);
      if (m) lines[m[2]] = { depth: +m[1], kind: m[3], value: +m[4], pv: m[5].split(" ") };
      if (line.startsWith("bestmove")) {
        waiters.splice(waiters.indexOf(w), 1);
        resolve(lines);
      }
    };
    waiters.push(w);
    send(`setoption name MultiPV value ${multipv}`);
    send(`position fen ${fen}`);
    send(`go depth ${depth}`);
  });

const fmt = (l, turn) => {
  if (!l) return "-";
  const v = turn === "w" ? l.value : -l.value;
  return l.kind === "mate" ? `#${v}` : (v / 100).toFixed(2);
};

const args = process.argv.slice(2), f = args.indexOf("--fen"), fen = f >= 0 ? args.splice(f, 2)[1] : undefined;
if (!args[0]) throw new Error('usage: node scripts/check-line.mjs "e4 e5 Nf3 ..." [depth] [--fen "<FEN>"]');
const line = args[0].trim().split(/\s+/);
const depth = Number(args[1] ?? 20);
send("uci");
const game = new Chess(fen);
let before = await evaluate(game.fen(), depth);
for (const san of line) {
  const turn = game.turn(), n = game.moveNumber();
  const best = before["1"]?.pv[0];
  const legal = game.moves().length;
  const m = game.move(san); // throws on an illegal move
  const over = game.isGameOver();
  const after = over ? {} : await evaluate(game.fen(), depth);
  console.log(
    `${n}${turn === "w" ? "." : "..."}${m.san}`.padEnd(10),
    `legal=${legal}`.padEnd(10),
    `engine best=${best}`.padEnd(20),
    `played=${m.from}${m.to}`.padEnd(14),
    over ? (game.isCheckmate() ? "CHECKMATE" : "game over") : `eval after (white)=${fmt(after["1"], game.turn())}`,
  );
  before = after;
}
console.log("final fen", game.fen());
engine.kill();
