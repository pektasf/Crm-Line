import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";

import type { WebhookConfig } from "./config.js";
import type { WebhookQueue } from "./queue.js";
import { isValidMetaSignature, safeEqualText } from "./signature.js";
import type { WebhookEventStore } from "./store.js";

export interface WebhookDeps {
  config: Pick<WebhookConfig, "metaAppSecret" | "metaVerifyToken">;
  store: WebhookEventStore;
  queue: WebhookQueue;
}

export interface BuildAppOptions {
  /** Fastify logger; testte kapalı. Yük/başlık loglanmaz. */
  logger?: boolean;
  /** Log hedefi (test için); verilmezse stdout. */
  logStream?: { write(line: string): void };
  /** İzin verilen en büyük gövde (bayt). */
  bodyLimit?: number;
}

const META_PATH = "/webhooks/meta";
/**
 * Hata loguna yalnızca ad ve kod yazılır. pino'nun err serializer'ı mesajı ve
 * pg hatasının detail/where alanlarını da yazar; ham Meta yükünden (telefon,
 * mesaj) parça taşıyabilir.
 */
function errorFields(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { errName: typeof error };
  const code = (error as { code?: unknown }).code;
  return { errName: error.name, ...(typeof code === "string" ? { errCode: code } : {}) };
}

function sendError(
  reply: FastifyReply,
  request: FastifyRequest,
  status: number,
  code: string,
  message: string,
) {
  return reply.code(status).send({ code, message, request_id: request.id });
}

/**
 * Akış (rapor 8.2, AGENTS.md): imza doğrula → ham kaydet → 200 → kuyruk.
 * Gövde ayrıştırılmadan önce ham baytlar üzerinden imza doğrulanır.
 */
export async function buildApp(
  deps: WebhookDeps,
  options: BuildAppOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger
      ? {
          ...(options.logStream ? { stream: options.logStream } : {}),
          serializers: {
            // Sorgu dizesi loglanmaz: GET doğrulamasında hub.verify_token taşır.
            req: (req) => ({ id: req.id, method: req.method, path: req.url.split("?")[0] }),
            // Varsayılan err serializer mesajı ve stack'i yazar (pg detail/where ham yükten parça taşıyabilir).
            err: (err: FastifyError) => ({
              type: err.name,
              // Mesaj ve stack bilerek boş: kişisel veri taşıyabilir.
              message: "",
              stack: "",
              ...(typeof err.code === "string" ? { code: err.code } : {}),
            }),
          },
        }
      : false,
    bodyLimit: options.bodyLimit ?? 1024 * 1024,
  });

  // Tüm gövdeleri ham Buffer olarak al: imza ayrıştırmadan önce doğrulanır.
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => done(null, body));

  app.get(META_PATH, async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const mode = query["hub.mode"];
    const token = query["hub.verify_token"];
    const challenge = query["hub.challenge"];

    const ok =
      mode === "subscribe" &&
      typeof token === "string" &&
      typeof challenge === "string" &&
      challenge.length > 0 &&
      safeEqualText(token, deps.config.metaVerifyToken);

    if (!ok) {
      return sendError(reply, request, 403, "verify_token_mismatch", "Abonelik doğrulanamadı.");
    }
    return reply.code(200).type("text/plain; charset=utf-8").send(challenge);
  });

  app.post(META_PATH, async (request, reply) => {
    const rawBody = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);

    if (
      !isValidMetaSignature(
        rawBody,
        request.headers["x-hub-signature-256"],
        deps.config.metaAppSecret,
      )
    ) {
      request.log.warn("Meta webhook imzası geçersiz.");
      return sendError(reply, request, 401, "invalid_signature", "İmza eksik veya geçersiz.");
    }

    const rawJson = rawBody.toString("utf8");
    try {
      JSON.parse(rawJson);
    } catch {
      return sendError(reply, request, 400, "invalid_payload", "Gövde geçerli JSON değil.");
    }

    // Kayıt başarısızsa 500: Meta yeniden dener, olay kaybolmaz.
    let eventId: string;
    try {
      ({ id: eventId } = await deps.store.insertMetaEvent(rawJson));
    } catch (error) {
      request.log.error(errorFields(error), "webhook_events kaydı başarısız.");
      return sendError(reply, request, 500, "internal_error", "Olay kaydedilemedi.");
    }

    // Kuyruk hatası 200'ü etkilemez: kaynak PostgreSQL'deki 'received' satırıdır.
    try {
      await deps.queue.enqueueMetaEvent(eventId);
    } catch (error) {
      request.log.error(
        { ...errorFields(error), webhookEventId: eventId },
        "Olay kuyruğa atılamadı.",
      );
    }

    return reply.code(200).send();
  });

  return app;
}
