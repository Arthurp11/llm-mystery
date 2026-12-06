import type { FastifyReply } from 'fastify';

/**
 * Escritor de SERVER-SENT EVENTS (SSE) com início PREGUIÇOSO.
 *
 * Um status HTTP só pode ser enviado uma vez, no começo. Então só "abrimos"
 * o streaming quando o primeiro evento chega. Até lá, ainda dá para responder
 * um erro comum (ex.: 409 REPEATED_QUESTION) com o status certo, sem SSE.
 */
export class SseWriter {
  private open = false;

  constructor(private readonly reply: FastifyReply) {}

  /** O streaming já começou? Depois disso, erros só podem ir como evento. */
  get started(): boolean {
    return this.open;
  }

  send(event: object): void {
    if (!this.open) {
      // A partir daqui escrevemos direto no socket: o Fastify não mexe mais na resposta.
      this.reply.hijack();
      this.reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        // Pede a proxies (ex.: nginx) para não segurarem os eventos num buffer.
        'X-Accel-Buffering': 'no',
      });
      this.open = true;
    }
    if (this.reply.raw.destroyed) return; // o jogador fechou a conexão
    // Formato SSE: "data: <conteúdo>" + linha em branco separando os eventos.
    this.reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  end(): void {
    if (this.open) this.reply.raw.end();
  }
}
