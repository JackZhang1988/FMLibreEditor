// Healing an injured player, giving a player an injury and keeping a player from retiring, each undone.
import { findPlayer, retiringPlayers } from "../lib/witness.mjs";

export const name = "medical";
export const writes = true;

/** The current injuries of the player `uid` as the probe's `heal UID` reads them: how many, and their names. */
function probedInjuries(probe, uid) {
  const lines = probe.run(["heal", uid]).split(/\r?\n/);
  const count = Number(lines[0]?.match(/now: (\d+) current injur/)?.[1] ?? NaN);
  const names = lines.slice(1).map((line) => line.match(/^  (.*): since /)?.[1]).filter((name) => name != null);
  return { count, names };
}

export async function run({ app, report, probe }) {
  const injured = await findPlayer(app, (details) => details.injuries.length > 0);
  if (!injured) {
    report.skip("heals an injured player", "no injured player among the best players of the best known clubs");
  } else {
    const { player } = injured;
    const count = player.injuries.length;
    const healed = await app.must("heal_player", { uid: player.uid });
    const after = await app.must("player_details", { uid: player.uid });
    report.check("heals an injured player", after.injuries.length === 0, `${player.name}: ${count} injuries`);
    const undone = await app.must("undo_change", { id: healed.id });
    const again = await app.must("player_details", { uid: player.uid });
    report.check("the undo injures him again", undone.undoneAt != null && again.injuries.length === count);
  }

  const kinds = await app.must("injury_kinds");
  const kind = kinds.find((each) => each.name != null) ?? kinds[0];
  const healthy = kind && (await findPlayer(app, (details) => details.injuries.length === 0));
  if (!kind) {
    report.skip("gives an injury", "no kind of injury to give: the build gives none, or nobody in the game is injured");
  } else if (!healthy) {
    report.skip("gives an injury", "no player without an injury among the best players of the best known clubs");
  } else {
    const { player } = healthy;
    const given = await app.must("give_injury", { uid: player.uid, kind: kind.index, days: 9 });
    const after = await app.must("player_details", { uid: player.uid });
    const shown = after.injuries.map((injury) => injury.name);
    report.check(
      "gives an injury",
      shown.length === 1 && shown[0] === kind.name && given.injury?.days === 9,
      `${player.name}: ${kind.name} (kind ${kind.index}) for 9 days; the app reads ${JSON.stringify(shown)}`,
    );
    const probed = probedInjuries(probe, player.uid);
    report.check(
      "the probe reads the injury given",
      probed.count === 1 && probed.names[0] === kind.name,
      `${probed.count}: ${JSON.stringify(probed.names)}`,
    );
    const undone = await app.must("undo_change", { id: given.id });
    const again = await app.must("player_details", { uid: player.uid });
    const probedAgain = probedInjuries(probe, player.uid);
    report.check(
      "the undo takes the injury back",
      undone.undoneAt != null && again.injuries.length === 0 && probedAgain.count === 0,
      `the app reads ${again.injuries.length}, the probe ${probedAgain.count}`,
    );
  }

  const players = retiringPlayers(probe);
  let retiring = null;
  for (const uid of players.slice(0, 20)) {
    const details = await app.must("player_details", { uid });
    if (details.retires != null) {
      retiring = details;
      break;
    }
  }
  if (!retiring) {
    report.skip("keeps a player from retiring", "the game plans no player's retirement on this save");
    return;
  }
  const kept = await app.must("keep_playing", { uid: retiring.uid });
  const after = await app.must("player_details", { uid: retiring.uid });
  report.check("keeps a player from retiring", after.retires == null, `${retiring.name} was to retire on ${JSON.stringify(retiring.retires)}`);
  const undone = await app.must("undo_change", { id: kept.id });
  const again = await app.must("player_details", { uid: retiring.uid });
  report.check("the undo plans his retirement again", undone.undoneAt != null && JSON.stringify(again.retires) === JSON.stringify(retiring.retires));
}
