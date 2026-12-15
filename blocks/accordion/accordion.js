import { createTag } from '../../scripts/shared.js';

let count = 0;

/**
 * Accordion: each row is one item, question in the first cell and answer in the second.
 * Items are native disclosure widgets (keyboard and screen reader support built in); one is open
 * at a time.
 * @param {Element} block
 */
export default function decorate(block) {
  count += 1;
  /* a shared name makes the items exclusive: opening one closes the others */
  const name = `accordion-${count}`;
  const items = [...block.children].map((row) => {
    const [question, answer] = row.children;
    const summary = createTag('summary', { class: 'accordion-question' });
    summary.append(...(question?.childNodes || []));
    const body = createTag('div', { class: 'accordion-answer' });
    if (answer) body.append(...answer.childNodes);
    return createTag('details', { class: 'accordion-item', name }, [summary, body]);
  });
  block.replaceChildren(...items);
}
