export function required<Found extends HTMLElement = HTMLElement>(
  selector: string,
  parent: ParentNode = document,
) {
  const found = parent.querySelector<Found>(selector);
  if (!found) throw new Error(`The page is missing ${selector}`);
  return found;
}
