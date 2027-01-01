/** What a label looks like on the screen. Parsing HTML this way doesn't run its scripts. */
export function visibleText(label: string, html: boolean): string {
  return html ? (new DOMParser().parseFromString(label, 'text/html').body.textContent ?? '') : label;
}
