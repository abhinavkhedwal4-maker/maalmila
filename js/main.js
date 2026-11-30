import { bootPage } from './shared.js';

export { bootPage };

/**
 * Default bootstrap entrypoint when loaded directly on an app page.
 * Reads `data-page` from `<body data-page="...">`.
 */
export async function init() {
  const page = document.body?.dataset?.page;
  if (!page) return null;
  return bootPage(page);
}
