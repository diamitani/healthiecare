// Form submissions are emailed to the site owner by FormSubmit (formsubmit.co).
// The ID stands in for the address so it is not published in the page source.
const ENDPOINT = 'https://formsubmit.co/ajax/83be1138498d9bcf57ce0ebad09ca2f8';

export async function sendForm(subject: string, fields: Record<string, string>): Promise<void> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ _subject: subject, _template: 'table', _captcha: 'false', ...fields }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || String(data?.success) !== 'true') {
    throw new Error('We could not send that. Please try again in a few minutes.');
  }
}
