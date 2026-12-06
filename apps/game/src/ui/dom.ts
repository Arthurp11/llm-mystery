/**
 * Helper mínimo para criar elementos HTML.
 *
 * SEGURANÇA: o texto entra sempre via `textContent`, nunca `innerHTML`.
 * Na Fase 3 as falas dos NPCs vêm de um LLM; se ele (ou um jogador espertinho)
 * produzir "<img src=x onerror=alert(1)>", isso aparece como TEXTO, não executa.
 * É a defesa básica contra XSS.
 */
type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { class?: string; text?: string; attrs?: Record<string, string> } = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) node.setAttribute(name, value);
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

/** Escreve o texto aos poucos (efeito "máquina de escrever"). Clicar completa na hora. */
export function typewriter(target: HTMLElement, text: string, msPerChar = 18): Promise<void> {
  return new Promise((resolve) => {
    let i = 0;
    const finish = () => {
      clearInterval(timer);
      target.textContent = text;
      target.removeEventListener('click', finish);
      resolve();
    };
    const timer = setInterval(() => {
      i++;
      target.textContent = text.slice(0, i);
      if (i >= text.length) finish();
    }, msPerChar);
    target.addEventListener('click', finish);
  });
}
