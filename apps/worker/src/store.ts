import type { Kysely } from "kysely";

import type { ProcessingStore, ProcessingTx } from "./process-event.js";
import * as q from "./sql.js";
import type { StaleEventFinder } from "./sweeper.js";

function txFor(db: Kysely<unknown>): ProcessingTx {
  return {
    async lockEvent(id) {
      const { rows } = await q.lockEventQuery(id).execute(db);
      return rows[0] ?? null;
    },
    async findCloudChannel(phoneNumberId) {
      const { rows } = await q.findCloudChannelQuery(phoneNumberId).execute(db);
      return rows.length === 1 ? rows[0]! : null;
    },
    async upsertContact(input) {
      const { rows } = await q.upsertContactQuery(input).execute(db);
      if (!rows[0]) throw new Error("contacts kaydı kimlik döndürmedi.");
      return rows[0].id;
    },
    async upsertChat(input) {
      const { rows } = await q.upsertChatQuery(input).execute(db);
      if (!rows[0]) throw new Error("chats kaydı kimlik döndürmedi.");
      return rows[0].id;
    },
    async insertInboundMessage(input) {
      const { rows } = await q.insertInboundMessageQuery(input).execute(db);
      return rows.length === 1;
    },
    async touchChatInbound(chatId, sentAt) {
      await q.touchChatInboundQuery(chatId, sentAt).execute(db);
    },
    async finishEvent(input) {
      await q.finishEventQuery(input).execute(db);
    },
  };
}

export function createWorkerStore(db: Kysely<unknown>): ProcessingStore & StaleEventFinder {
  return {
    transaction: (fn) => db.transaction().execute((trx) => fn(txFor(trx))),
    async markFailed(id) {
      await q.markFailedQuery(id).execute(db);
    },
    async findStaleReceived(input) {
      const { rows } = await q.selectStaleReceivedQuery(input).execute(db);
      return rows.map((row) => row.id);
    },
  };
}
