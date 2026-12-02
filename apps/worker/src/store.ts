import type { Kysely } from "kysely";

import type { MediaPrepStore } from "./media.js";
import type { ProcessingStore, ProcessingTx } from "./process-event.js";
import * as q from "./sql.js";
import type { StaleEventFinder } from "./sweeper.js";
import type { NoteJobStore } from "./zoho-note.js";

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
    async messageExists(waMessageId) {
      const { rows } = await q.messageExistsQuery(waMessageId).execute(db);
      return rows.length > 0;
    },
    async findOrInsertMediaObject(input) {
      const { rows } = await q.findOrInsertMediaObjectQuery(input).execute(db);
      if (!rows[0]) throw new Error("media_objects kaydı kimlik döndürmedi.");
      return rows[0].id;
    },
    async ensureNoteJob(input) {
      const { rows } = await q.ensureNoteJobQuery(input).execute(db);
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

export function createWorkerStore(
  db: Kysely<unknown>,
): ProcessingStore & StaleEventFinder & MediaPrepStore {
  return {
    async readEvent(id) {
      const { rows } = await q.readEventQuery(id).execute(db);
      return rows[0] ?? null;
    },
    async findCloudChannel(phoneNumberId) {
      const { rows } = await q.findCloudChannelQuery(phoneNumberId).execute(db);
      return rows.length === 1 ? rows[0]! : null;
    },
    async findExistingWaMessageIds(waMessageIds) {
      const { rows } = await q.findExistingWaMessageIdsQuery(waMessageIds).execute(db);
      return new Set(rows.map((row) => row.waMessageId));
    },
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

/** Her çağrı kendi kısa ifadesidir; Zoho çağrısı transaction/kilit altında yapılmaz. */
export function createNoteJobStore(db: Kysely<unknown>): NoteJobStore {
  return {
    async claimDueNoteJobs(input) {
      const { rows } = await q.claimDueNoteJobsQuery(input).execute(db);
      return rows;
    },
    async findNoteTarget(input) {
      const { rows } = await q.findNoteTargetQuery(input).execute(db);
      return rows[0] ?? null;
    },
    async summarizeWindow(input) {
      const { rows } = await q.summarizeWindowQuery(input).execute(db);
      return rows;
    },
    async completeJob(input) {
      await q.completeNoteJobQuery(input).execute(db);
    },
    async rescheduleJob(input) {
      await q.rescheduleNoteJobQuery(input).execute(db);
    },
    async killJob(input) {
      await q.killNoteJobQuery(input).execute(db);
    },
  };
}
