/**
 * Background queue for knowledge-base documents.
 *
 * The knowledge_documents row is the job: PENDING means waiting, so nothing is
 * lost when the server restarts. This in-process worker can be replaced by
 * another KnowledgeQueue (e.g. BullMQ) without changing the controller or the
 * processing steps.
 */

export interface KnowledgeQueue {
  /** Call once the document row is PENDING. Returns without waiting for the work. */
  enqueue(documentId: string): Promise<void>;
  /** Starts processing, including documents left over from an earlier run. */
  start(): void;
  /** Stops and puts an unfinished document back in the queue. */
  stop(): Promise<void>;
}

export type KnowledgeStage = "EXTRACTING" | "CLEANING" | "ENRICHING" | "EMBEDDING";

/** One run of one document. `attempt` is unique per run, so an old run can't write over a new one. */
export interface KnowledgeJob {
  documentId: string;
  attempt: number;
}

export interface JobContext extends KnowledgeJob {
  /** Aborted when the server stops, the run takes too long, or the document is gone. */
  signal: AbortSignal;
  setStage(stage: KnowledgeStage): Promise<void>;
}

/** Does the work and leaves the document in its next status; a thrown error marks it FAILED. */
export type JobHandler = (job: JobContext) => Promise<void>;

/** Status changes on knowledge_documents. Every write is ignored if the run lost its document. */
export interface JobStore {
  claimNext(): Promise<KnowledgeJob | null>;
  /** Marks the run as alive. False when the document was deleted or taken over. */
  touch(job: KnowledgeJob, stage?: KnowledgeStage): Promise<boolean>;
  release(job: KnowledgeJob): Promise<void>;
  fail(job: KnowledgeJob, message: string): Promise<void>;
  /** Returns documents whose run died to the queue, or fails them after too many tries. */
  recoverStuck(): Promise<void>;
}

/** A processing problem the officer can understand; the message is shown to them. */
export class KnowledgeProcessingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KnowledgeProcessingError";
  }
}

/** The document was deleted, or another run took over. Not a failure. */
export class JobLostError extends Error {}

const UNEXPECTED_ERROR = "May hindi inaasahang problema sa pagproseso ng dokumento.";
const TOOK_TOO_LONG = "Masyadong natagalan ang pagproseso ng dokumento kaya itinigil ito.";

const DEFAULT_TIMING = {
  /** How often to look for waiting or stuck documents. */
  pollMs: 60_000,
  heartbeatMs: 60_000,
  /** A hung step must not block the queue forever. */
  maxRunMs: 60 * 60_000,
};

/** Processes one document at a time inside the server process. */
export class InProcessQueue implements KnowledgeQueue {
  private readonly timing: typeof DEFAULT_TIMING;
  private started = false;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private draining = false;
  private checkAgain = false;
  private current: { job: KnowledgeJob; abort: AbortController } | null = null;
  private lastPollError = "";

  constructor(
    private readonly store: JobStore,
    private readonly handler: JobHandler,
    timing: Partial<typeof DEFAULT_TIMING> = {},
  ) {
    this.timing = { ...DEFAULT_TIMING, ...timing };
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.pollTimer = setInterval(() => void this.drain(), this.timing.pollMs);
    this.pollTimer.unref();
    void this.drain();
  }

  async enqueue(_documentId: string): Promise<void> {
    void this.drain();
  }

  async stop(): Promise<void> {
    this.started = false;
    clearInterval(this.pollTimer);
    const current = this.current;
    if (!current) return;
    current.abort.abort(new JobLostError("Server is stopping"));
    await this.store.release(current.job);
  }

  /** Works through every waiting document. Never throws. */
  private async drain(): Promise<void> {
    if (!this.started) return;
    if (this.draining) {
      this.checkAgain = true;
      return;
    }
    this.draining = true;
    try {
      do {
        this.checkAgain = false;
        await this.store.recoverStuck();
        let job = await this.store.claimNext();
        while (job) {
          if (!this.started) {
            await this.store.release(job);
            return;
          }
          await this.run(job);
          job = this.started ? await this.store.claimNext() : null;
        }
      } while (this.checkAgain && this.started);
      this.lastPollError = "";
    } catch (error) {
      // Database unreachable or not migrated yet: log once, try again at the next poll.
      // Prisma messages span many lines; the reason is on the last one.
      const message = String(error instanceof Error ? error.message : error).trim().split("\n").pop()!;
      if (message !== this.lastPollError) {
        console.warn("[Knowledge] Could not check the document queue, will keep trying:", message);
        this.lastPollError = message;
      }
    } finally {
      this.draining = false;
    }
  }

  private async run(job: KnowledgeJob): Promise<void> {
    const abort = new AbortController();
    this.current = { job, abort };
    const { signal } = abort;

    const aborted = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    const keepAlive = async (stage?: KnowledgeStage) => {
      signal.throwIfAborted();
      if (!(await this.store.touch(job, stage))) {
        abort.abort(new JobLostError("Document was deleted or taken over"));
      }
      signal.throwIfAborted();
    };
    const heartbeat = setInterval(() => {
      // A failed heartbeat is not fatal: the next one may work.
      keepAlive().catch(() => undefined);
    }, this.timing.heartbeatMs);
    const limit = setTimeout(
      () => abort.abort(new KnowledgeProcessingError(TOOK_TOO_LONG)),
      this.timing.maxRunMs,
    );

    try {
      await Promise.race([this.handler({ ...job, signal, setStage: keepAlive }), aborted]);
    } catch (error) {
      if (error instanceof JobLostError) {
        console.info(`[Knowledge] Stopped processing ${job.documentId}: ${error.message}`);
        return;
      }
      const known = error instanceof KnowledgeProcessingError;
      console.error(`[Knowledge] Processing ${job.documentId} failed:`, known ? error.message : error);
      await this.store.fail(job, known ? error.message : UNEXPECTED_ERROR);
    } finally {
      clearInterval(heartbeat);
      clearTimeout(limit);
      this.current = null;
    }
  }
}
