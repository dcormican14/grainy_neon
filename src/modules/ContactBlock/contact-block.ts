/**
 * ContactBlock behaviour (progressive enhancement; the markup works without it).
 *
 * - Copy email: Clipboard API, falling back to a selection + execCommand('copy'),
 *   and finally to leaving the address selected with a hint. Status goes to an
 *   aria-live="polite" line.
 * - Form: when data-endpoint is set, POST JSON with fetch and report
 *   "sending…" → "sent" or the error. Otherwise open a prefilled mailto: link.
 */

type Status = 'idle' | 'busy' | 'ok' | 'error';

function setStatus(el: HTMLElement | null, text: string, state: Status = 'idle'): void {
  if (!el) return;
  el.textContent = text;
  el.dataset.state = state;
}

function selectText(el: HTMLElement): void {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  selection.removeAllRanges();
  selection.addRange(range);
}

async function copyText(text: string, source: HTMLElement): Promise<'copied' | 'selected'> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    /* fall through to the legacy path */
  }
  selectText(source);
  try {
    // Deprecated but still the only fallback on older browsers and insecure origins.
    const legacy = document as unknown as { execCommand(command: string): boolean };
    if (legacy.execCommand('copy')) return 'copied';
  } catch {
    /* fall through */
  }
  return 'selected';
}

function initCopy(root: HTMLElement): void {
  const button = root.querySelector<HTMLButtonElement>('[data-copy-email]');
  const source = root.querySelector<HTMLElement>('[data-email-text]');
  const status = root.querySelector<HTMLElement>('[data-copy-status]');
  const email = root.dataset.email ?? source?.textContent?.trim() ?? '';
  if (!button || !source || !email) return;

  button.hidden = false;
  let timer: number | undefined;
  button.addEventListener('click', async () => {
    const result = await copyText(email, source);
    if (result === 'copied') {
      setStatus(status, 'Copied to clipboard', 'ok');
      button.textContent = 'Copied';
    } else {
      setStatus(status, 'Selected: press Ctrl+C or ⌘C to copy', 'idle');
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      button.textContent = 'Copy';
      setStatus(status, '');
    }, 4000);
  });
}

function buildMailto(email: string, subject: string, data: FormData): string {
  const name = String(data.get('name') ?? '').trim();
  const from = String(data.get('email') ?? '').trim();
  const message = String(data.get('message') ?? '').trim();
  const fullSubject = name ? `${subject} (${name})` : subject;
  const body = `${message}\n\n— ${name}${from ? ` <${from}>` : ''}`;
  return `mailto:${email}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(body)}`;
}

function initForm(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>('[data-contact-form]');
  if (!form) return;
  const status = form.querySelector<HTMLElement>('[data-form-status]');
  const submit = form.querySelector<HTMLButtonElement>('[data-submit]');
  const endpoint = (root.dataset.endpoint ?? '').trim();
  const email = root.dataset.email ?? '';
  const subject = root.dataset.subject ?? 'Hello';

  form.addEventListener('submit', async (event) => {
    // The submit event only fires once native validation has passed.
    event.preventDefault();
    const data = new FormData(form);

    if (!endpoint) {
      window.location.href = buildMailto(email, subject, data);
      setStatus(
        status,
        `Opening your email app… If nothing opens, write to ${email}.`,
        'ok',
      );
      return;
    }

    if (submit) submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    setStatus(status, 'Sending…', 'busy');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: data.get('name'),
          email: data.get('email'),
          message: data.get('message'),
        }),
      });
      if (!response.ok) throw new Error(`The server answered ${response.status}`);
      form.reset();
      setStatus(status, 'Sent. Thanks, I’ll reply soon.', 'ok');
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Network error';
      setStatus(status, `Not sent (${reason}). Please email ${email} instead.`, 'error');
    } finally {
      if (submit) submit.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
}

document.querySelectorAll<HTMLElement>('[data-module="contact-block"]').forEach((root) => {
  initCopy(root);
  initForm(root);
});
