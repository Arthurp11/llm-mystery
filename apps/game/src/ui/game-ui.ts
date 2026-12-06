import type { AccuseResponse, ClueView, SuspectView } from '@mystery/contracts';
import type { DialogueLine } from '../state/game-session.js';
import { el, typewriter } from './dom.js';

/** Resposta de uma pergunta, já traduzida para a interface. */
export type AskOutcome =
  | { ok: true; answer: string; newClue: ClueView | null; remaining: number }
  | { ok: false; message: string };

/**
 * Interface do jogo em HTML, por cima do canvas.
 *
 * Por que HTML e não desenhar no canvas? Texto longo, quebra de linha, campo
 * de digitação e acessibilidade são muito melhores no DOM. O canvas fica com
 * o MUNDO (mapa, personagens); o DOM fica com o TEXTO. Jogos de verdade fazem isso.
 *
 * Esta classe não conhece a API nem o Phaser: recebe dados e callbacks.
 */
export class GameUi {
  private readonly hud: HTMLElement;
  private readonly hudStats: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly toasts: HTMLElement;
  private readonly modal: HTMLElement;
  private modalOpen = false;
  private closable = true;

  /** Avisado sempre que um painel abre ou fecha (o Phaser pausa o teclado). */
  onModalChange: (open: boolean) => void = () => {};

  constructor(private readonly root: HTMLElement) {
    this.hudStats = el('div', { class: 'hud-stats' });
    this.hud = el(
      'div',
      { class: 'hud hidden' },
      this.hudStats,
      el('div', { class: 'hud-keys', text: 'WASD mover · E interagir · C caderno · F acusar' }),
    );
    this.prompt = el('div', { class: 'prompt hidden' });
    this.toasts = el('div', { class: 'toasts' });
    this.modal = el('div', { class: 'modal hidden' });
    root.append(this.hud, this.prompt, this.toasts, this.modal);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modalOpen && this.closable) this.closeModal();
    });
  }

  get isModalOpen(): boolean {
    return this.modalOpen;
  }

  // ---------- HUD ----------

  showHud(visible: boolean): void {
    this.hud.classList.toggle('hidden', !visible);
  }

  updateHud(remainingQuestions: number, clueCount: number, minClues: number): void {
    const ready = clueCount >= minClues ? ' ✓' : ` (mín. ${minClues} para acusar)`;
    this.hudStats.textContent = `ᚱ Perguntas: ${remainingQuestions}   ᛉ Pistas: ${clueCount}${ready}`;
  }

  setPrompt(text: string | null): void {
    this.prompt.classList.toggle('hidden', text === null);
    if (text !== null) this.prompt.textContent = text;
  }

  toast(text: string, kind: 'info' | 'clue' | 'error' = 'info'): void {
    const node = el('div', { class: `toast toast-${kind}`, text });
    this.toasts.append(node);
    setTimeout(() => node.remove(), 3500);
  }

  // ---------- Painéis ----------

  showLoading(text: string): void {
    this.openModal(el('div', { class: 'panel panel-center', text }), false);
  }

  /** Erro bloqueante. `retry` é obrigatório: nunca deixamos o jogador numa tela sem saída. */
  showError(message: string, retry: () => void): void {
    this.openModal(
      el(
        'div',
        { class: 'panel panel-center' },
        el('h2', { text: 'As runas se calaram' }),
        el('p', { text: message }),
        this.button('Tentar de novo', retry),
      ),
      false,
    );
  }

  showIntro(
    info: {
      title: string;
      victim: string;
      summary: string;
      maxQuestions: number;
      minClues: number;
    },
    onStart: () => void,
  ): void {
    this.openModal(
      el(
        'div',
        { class: 'panel panel-center intro' },
        el('h1', { text: info.title }),
        el('p', { class: 'victim', text: `Vítima: ${info.victim}` }),
        el('p', { text: info.summary }),
        el(
          'ul',
          { class: 'rules' },
          el('li', { text: 'Ande com WASD e aperte E perto de alguém ou de um objeto.' }),
          el('li', {
            text: `Você tem ${info.maxQuestions} perguntas. Pergunte sobre o que importa.`,
          }),
          el('li', {
            text: `Com pelo menos ${info.minClues} pistas, aperte F para acusar. Errou, perdeu.`,
          }),
        ),
        this.button('Começar a investigação', () => {
          this.closeModal();
          onStart();
        }),
      ),
      false,
    );
  }

  showClue(clue: ClueView, isNew: boolean): void {
    this.openModal(
      el(
        'div',
        { class: 'panel panel-center clue-card' },
        el('h2', { text: clue.title }),
        el('p', { text: clue.description }),
        el('p', {
          class: 'muted',
          text: isNew ? 'Pista anotada no caderno.' : 'Você já anotou esta pista.',
        }),
        this.button('Fechar (Esc)', () => this.closeModal()),
      ),
    );
  }

  showNotebook(clues: readonly ClueView[]): void {
    const list =
      clues.length === 0
        ? el('p', {
            class: 'muted',
            text: 'Nenhuma pista ainda. Examine o cenário e interrogue os suspeitos.',
          })
        : el(
            'ol',
            { class: 'notebook-list' },
            ...clues.map((c) =>
              el('li', {}, el('strong', { text: c.title }), el('p', { text: c.description })),
            ),
          );
    this.openModal(
      el(
        'div',
        { class: 'panel' },
        el('h2', { text: 'ᛉ Caderno de pistas' }),
        list,
        this.button('Fechar (Esc)', () => this.closeModal()),
      ),
    );
  }

  /** Painel de interrogatório: histórico + campo de pergunta. */
  openDialogue(options: {
    suspect: SuspectView;
    /** Retrato do personagem (URL de uma imagem do tema). */
    portrait?: string;
    history: readonly DialogueLine[];
    remaining: number;
    ask: (question: string) => Promise<AskOutcome>;
  }): void {
    const { suspect } = options;
    const log = el('div', { class: 'dialogue-log' });
    const remaining = el('span', {
      class: 'muted',
      text: `Perguntas restantes: ${options.remaining}`,
    });
    const input = el('input', {
      class: 'dialogue-input',
      attrs: {
        maxlength: '500',
        placeholder: `Pergunte algo a ${suspect.name}...`,
        autocomplete: 'off',
      },
    });
    const send = this.button('Perguntar', () => void submit());
    const error = el('p', { class: 'error' });

    const addLine = (who: string, text: string, cls: string) => {
      const body = el('span', { text });
      log.append(el('p', { class: cls }, el('strong', { text: `${who}: ` }), body));
      log.scrollTop = log.scrollHeight;
      return body;
    };
    for (const line of options.history) {
      addLine('Você', line.question, 'line-player');
      addLine(suspect.name, line.answer, 'line-npc');
    }
    if (options.history.length === 0) {
      log.append(el('p', { class: 'muted', text: `${suspect.name} espera sua pergunta.` }));
    }

    const submit = async () => {
      const question = input.value.trim();
      if (!question || input.disabled) return;
      // Trava enquanto espera: evita o clique duplo (e o CONFLICT na API).
      input.disabled = true;
      send.disabled = true;
      error.textContent = '';
      addLine('Você', question, 'line-player');
      const thinking = addLine(suspect.name, '...', 'line-npc');

      const outcome = await options.ask(question);
      if (outcome.ok) {
        input.value = '';
        remaining.textContent = `Perguntas restantes: ${outcome.remaining}`;
        await typewriter(thinking, outcome.answer);
        if (outcome.newClue) this.toast(`Nova pista: ${outcome.newClue.title}`, 'clue');
      } else {
        thinking.parentElement?.remove();
        log.lastElementChild?.remove(); // remove a pergunta que não valeu
        error.textContent = outcome.message;
      }
      input.disabled = false;
      send.disabled = false;
      input.focus();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void submit();
    });

    this.openModal(
      el(
        'div',
        { class: 'panel dialogue' },
        el(
          'div',
          { class: 'dialogue-header' },
          options.portrait &&
            el('img', { class: 'portrait', attrs: { src: options.portrait, alt: suspect.name } }),
          el('h2', { text: suspect.name }, el('small', { text: ` — ${suspect.role}` })),
        ),
        log,
        error,
        el('div', { class: 'dialogue-form' }, input, send),
        el(
          'div',
          { class: 'dialogue-footer' },
          remaining,
          el('span', { class: 'muted', text: 'Esc para sair' }),
        ),
      ),
    );
    input.focus();
  }

  /** Painel de acusação: escolher suspeito + escrever o raciocínio. */
  showAccusation(options: {
    suspects: readonly SuspectView[];
    clueCount: number;
    accuse: (suspectId: string, reasoning: string) => Promise<string | null>;
  }): void {
    let chosen: string | null = null;
    const error = el('p', { class: 'error' });
    const reasoning = el('textarea', {
      class: 'reasoning',
      attrs: { maxlength: '2000', placeholder: 'Explique: quem, como e por quê. Cite as pistas.' },
    });
    const options$ = options.suspects.map((s) => {
      const b = this.button(s.name, () => {
        chosen = s.id;
        options$.forEach((o) => o.classList.toggle('selected', o === b));
      });
      b.classList.add('suspect-option');
      return b;
    });
    const confirm = this.button('Acusar (não há volta)', async () => {
      if (!chosen) {
        error.textContent = 'Escolha quem você vai acusar.';
        return;
      }
      confirm.disabled = true;
      const failure = await options.accuse(chosen, reasoning.value);
      if (failure) {
        error.textContent = failure;
        confirm.disabled = false;
      }
    });

    this.openModal(
      el(
        'div',
        { class: 'panel' },
        el('h2', { text: 'ᛏ Acusação' }),
        el('p', {
          class: 'muted',
          text: `Pistas no caderno: ${options.clueCount}. Errou, perdeu.`,
        }),
        el('div', { class: 'suspect-options' }, ...options$),
        reasoning,
        error,
        el(
          'div',
          { class: 'row' },
          this.button('Voltar (Esc)', () => this.closeModal()),
          confirm,
        ),
      ),
    );
  }

  showEnd(verdict: AccuseResponse, accused: SuspectView | undefined, onRestart: () => void): void {
    const title = verdict.correct ? 'Mistério desvendado!' : 'O Ragnarök começou...';
    const text = verdict.correct
      ? `Você acusou ${verdict.culprit.name}, e estava certa. Odin agradece, völva.`
      : `Você acusou ${accused?.name ?? 'um inocente'}. O verdadeiro culpado era ${verdict.culprit.name}.`;
    this.openModal(
      el(
        'div',
        { class: `panel panel-center end ${verdict.correct ? 'win' : 'lose'}` },
        el('h1', { text: title }),
        el('p', { text }),
        this.button('Jogar de novo', () => {
          this.closeModal();
          onRestart();
        }),
      ),
      false,
    );
  }

  closeModal(): void {
    this.modal.replaceChildren();
    this.modal.classList.add('hidden');
    if (this.modalOpen) {
      this.modalOpen = false;
      this.onModalChange(false);
    }
  }

  // ---------- Auxiliares ----------

  private openModal(content: HTMLElement, closable = true): void {
    this.modal.replaceChildren(content);
    this.modal.classList.remove('hidden');
    this.closable = closable;
    this.setPrompt(null);
    if (!this.modalOpen) {
      this.modalOpen = true;
      this.onModalChange(true);
    }
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const b = el('button', { text: label, attrs: { type: 'button' } });
    b.addEventListener('click', onClick);
    return b;
  }
}
