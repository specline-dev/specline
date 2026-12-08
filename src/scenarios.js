export const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Lists every scenario in a spec with its derived id:
 *   <capability>/<requirement-slug>/<scenario-slug>
 * Tests cite that id as "specline: <id>".
 */
export function scenarioIds(text, capability) {
  const found = [];
  let requirement = null;
  for (const line of text.split(/\r?\n/)) {
    let m;
    if ((m = /^### Requirement:\s*(.*)$/.exec(line))) {
      requirement = m[1].trim();
    } else if ((m = /^#### Scenario:\s*(.*)$/.exec(line))) {
      if (!requirement) continue;
      const name = m[1].trim();
      found.push({ id: `${capability}/${slug(requirement)}/${slug(name)}`, requirement, scenario: name });
    } else if (/^#{1,2}\s/.test(line)) {
      requirement = null;
    }
  }
  return found;
}
