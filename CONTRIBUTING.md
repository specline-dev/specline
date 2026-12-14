# Contributing to specline

Thanks for helping. specline has one design goal: **stay small and frictionless**. Few commands, few files, zero dependencies. Most decisions follow from that.

## Quick start

```bash
git clone https://github.com/specline-dev/specline.git
cd specline
npm test        # node --test, needs Node 18+
node src/cli.js --help
```

There is nothing to install. If a change needs a dependency, it is almost certainly the wrong change.

## What we welcome

- Bug fixes, with a test that fails before the fix.
- Clearer docs and error messages.
- Better standards templates in `templates/standards/`.
- Fixes to the skills in `skills/`.

## What we push back on

A new command, flag, config key or markdown file has to earn its place. Before you open a PR for one, open an issue and answer:

- What problem does it solve that the existing commands do not?
- Can it be done by changing behavior instead of adding surface?

"Would be nice" is not enough. Saying no to features is how the tool stays small.

## Making a change

1. **Open an issue first** for anything bigger than a small fix, so you do not build something we cannot merge.
2. **Branch from `main`** and name the branch `feat/…`, `fix/…` or `docs/…`.
3. **Keep the PR small and focused.** One change per PR.
4. **Add or update tests** in `test/specline.test.js`. Run `npm test` before you push.
5. **Update the docs** if behavior changes: `README.md` for the pitch, `docs/` for details.
6. **Open the PR** and describe what changed and why. Link the issue.

PRs are squash-merged, so the PR title becomes the commit message. Write it in the imperative, for example `Fix check crash when specs folder is empty`.

## Releases

Merging to `main` runs the tests and then releases automatically, but only if the `version` in `package.json` has no GitHub release yet. To ship a change, bump the version in your PR (`npm version patch --no-git-tag-version`, or `minor`/`major`). The workflow then creates the tag and a GitHub release `vX.Y.Z` with notes generated from the merged PRs. If the version did not change, nothing is released. Publishing to npm is not automated yet.

## Code guidelines

- ES modules, no dependencies, Node 18+.
- Keep files short and functions plain. Prefer clear code over clever code.
- Error messages say what went wrong and what to do next.
- Specs and docs use the format described in [docs/spec-format.md](docs/spec-format.md).

## Reporting bugs

Open an issue with:

- what you ran (command and flags)
- what you expected
- what happened (output or error)
- your Node version and OS

## Security

Do not report security problems in a public issue. Use GitHub's private vulnerability reporting under the **Security** tab.

## Maintainers

Maintainers are people who have already made several good contributions, and are invited by the existing maintainers. There is no application process. Reviewing other people's PRs and helping in issues counts as much as writing code.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
