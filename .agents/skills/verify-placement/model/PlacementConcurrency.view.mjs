const process = (p, pc, req) => {
  const r = req[p];
  const kind = r.kind;
  const card = r.card;
  const target = r.target;
  switch (pc[p]) {
    case 0:
      return `P${p} idle`;
    case 10:
      return `P${p} creating card in column ${target}: waiting for column lock`;
    case 11:
      return `P${p} creating card in column ${target}: holding column lock`;
    case 20:
      return `P${p} ${kind} card ${card}: locking board columns (next lock #${r.lockIdx})`;
    case 21:
      return `P${p} ${kind} card ${card}: board columns held, waiting for card lock`;
    case 22:
      return `P${p} ${kind} card ${card} to column ${target}: all locks held, about to write`;
    case 40:
      return `P${p} changing column ${target} limit to ${r.newLimit}: waiting for column lock`;
    case 41:
      return `P${p} changing column ${target} limit to ${r.newLimit}: holding column lock`;
    case 99:
      return `P${p} done`;
    default:
      return `P${p} state ${pc[p]}`;
  }
};

const locks = (v) => {
  const held = [];
  for (const [column, owner] of Object.entries(v.colLock ?? {})) {
    if (owner !== 0) held.push(`column ${column} locked by P${owner}`);
  }
  for (const [card, owner] of Object.entries(v.cardLock ?? {})) {
    if (owner !== 0) held.push(`card ${card} locked by P${owner}`);
  }
  return held.length ? held.join(", ") : "no row locks";
};

const stepNames = {
  StartCreate: "request createCard",
  StartMove: "request moveCard",
  StartDelete: "request deleteCard",
  StartUpdate: "request updateColumn",
  AcquireCreateColumn: "acquire target column lock",
  CommitCreate: "count, check WIP limit, append or refuse, release lock",
  AcquireBoardColumn: "acquire next board column lock in ascending id order",
  AcquireCard: "acquire card row lock",
  AbortMissingCard: "card was deleted while waiting; roll back and release board columns",
  CommitMove: "apply move/reorder/refusal under the locks and release",
  CommitDelete: "delete card, re-index source column, release locks",
  AcquireUpdateColumn: "acquire target column lock",
  CommitUpdate: "count, check new limit, write or refuse, release lock",
  Done: "both transactions finished",
};

export const title = "Placement concurrency";

export const state = (v) =>
  `${process(1, v.pc, v.req)}; ${process(2, v.pc, v.req)}; ${locks(v)}`;

export const step = (action) => stepNames[action] ?? action;
