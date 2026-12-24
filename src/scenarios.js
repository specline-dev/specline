export const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Lists every scenario in a spec with its derived id:
 *   <capability>/<requirement-slug>/<scenario-slug>
 * Tests cite that id as "spec: <id>".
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

/**
 * What each scenario means: Map<id, its requirement's text plus its own steps>. Spacing and bold
 * markers are dropped, so two versions of a spec differ only when the wording does.
 */
export function scenarioTexts(text, capability) {
  const texts = new Map();
  let requirement = null; // { id, body }
  let id = null;
  for (const line of text.split(/\r?\n/)) {
    let m;
    if ((m = /^### Requirement:\s*(.*)$/.exec(line))) {
      requirement = { id: `${capability}/${slug(m[1])}`, body: '' };
      id = null;
    } else if ((m = /^#### Scenario:\s*(.*)$/.exec(line))) {
      if (!requirement) continue;
      id = `${requirement.id}/${slug(m[1])}`;
      texts.set(id, requirement.body);
    } else if (/^#{1,2}\s/.test(line)) {
      requirement = id = null;
    } else {
      const words = line.replaceAll('**', '').trim().replace(/\s+/g, ' ');
      if (!words) continue;
      if (id) texts.set(id, `${texts.get(id)}\n${words}`);
      else if (requirement) requirement.body += `\n${words}`;
    }
  }
  return texts;
}

/**
 * Finds scenarios whose meaning changed after a test citing them did. Pure function.
 * `versions` is the spec's history, newest first: [{ time, text }], the first being the current text.
 * `citedIn(id)` returns [{ file, time() }]. Dating a file is slow, so it is done only for scenarios
 * that ever changed. Returns Map<id, files>.
 */
export function staleTests(versions, capability, citedIn) {
  const history = versions.map(({ time, text }) => ({ time, texts: scenarioTexts(text, capability) }));
  const stale = new Map();
  for (const [id, now] of history[0].texts) {
    const changed = (version) => version.texts.has(id) && version.texts.get(id) !== now;
    if (!history.some(changed)) continue;
    const files = citedIn(id)
      .filter(({ time }) => {
        const at = time();
        const then = history.find((version) => version.time <= at); // the spec when the test last changed
        return then !== undefined && changed(then);
      })
      .map(({ file }) => file);
    if (files.length > 0) stale.set(id, files);
  }
  return stale;
}
