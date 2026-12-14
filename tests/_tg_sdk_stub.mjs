// Test-only stub for the tgcloud platform SDK ('sdk' / 'sdk/db').
// Imported via tests/_tg_hooks.mjs when a tgcloud module imports 'sdk'.
export const state = {
  users: [],
  pairs: [],
  answers: [],
  updates: [],
  sent: [],
  deleted: [],
};

export function resetState() {
  state.users = [];
  state.pairs = [];
  state.answers = [];
  state.updates = [];
  state.sent = [];
  state.deleted = [];
}

const column = () => (name) => {
  const colDef = { name };
  colDef.primaryKey = () => colDef;
  colDef.notNull = () => colDef;
  colDef.default = () => colDef;
  colDef.unique = () => colDef;
  return colDef;
};

export const integer = column();
export const text = column();
export const boolean = column();
export const timestamp = column();
export const index = () => ({ on: () => ({}) });
export const uniqueIndex = () => ({ on: () => ({}) });
export const eq = (left, right) => ({ left, right });

// Schema tables look like `{ name, ...columns }` to the stub: enough for
// `db.select().from(t)` / `db.update(t)` to find the fixture rows.
export function table(name, columns = {}, extra) {
  const def = { name, ...columns };
  if (typeof extra === 'function') extra(def);
  return def;
}

function rowsFor(tableDef) {
  switch (tableDef?.name) {
    case 'users': return state.users;
    case 'pairs': return state.pairs;
    case 'answers': return state.answers;
    default: return [];
  }
}

export const db = {
  select: () => ({
    from: (tableDef) => ({
      all: async () => rowsFor(tableDef),
    }),
  }),
  update: (tableDef) => ({
    set: (values) => ({
      where: () => ({
        run: async () => {
          state.updates.push({ table: tableDef?.name, values });
        },
      }),
    }),
  }),
  run: async () => {},
};

export const api = {
  async sendMessage(params) {
    state.sent.push(params);
    return { message_id: state.sent.length };
  },
  async deleteMessage(params) {
    state.deleted.push(params);
    return true;
  },
};

export const fetch = globalThis.fetch;
