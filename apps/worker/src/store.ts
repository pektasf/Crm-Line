import type { Kysely } from "kysely";

import type { MediaPrepStore } from "./media.js";
import type { ProcessingStore, ProcessingTx } from "./process-event.js";
import * as q from "./sql.js";
import type { StaleEventFinder } from "./sweeper.js";
import type { FieldSyncJobStore } from "./zoho-field-sync.js";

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
    async ensureFieldSyncJob(input) {
      const { rows } = await q.ensureFieldSyncJobQuery(input).execute(db);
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
export function createFieldSyncJobStore(db: Kysely<unknown>): FieldSyncJobStore {
  return {
    async claimDueJobs(input) {
      const { rows } = await q.claimDueFieldSyncJobsQuery(input).execute(db);
      return rows;
    },
    async findTarget(input) {
      const { rows } = await q.findFieldSyncTargetQuery(input).execute(db);
      return rows[0] ?? null;
    },
    async findLastContact(input) {
      const { rows } = await q.findLastContactQuery(input).execute(db);
      return rows[0] ?? null;
    },
    async renewLease(input) {
      const { rows } = await q.renewFieldSyncLeaseQuery(input).execute(db);
      return rows.length === 1;
    },
    async completeJob(input) {
      const { rows } = await q.completeFieldSyncJobQuery(input).execute(db);
      return rows.length === 1;
    },
    async rescheduleJob(input) {
      const { rows } = await q.rescheduleFieldSyncJobQuery(input).execute(db);
      return rows.length === 1;
    },
    async killJob(input) {
      const { rows } = await q.killFieldSyncJobQuery(input).execute(db);
      return rows.length === 1;
    },
  };
}
