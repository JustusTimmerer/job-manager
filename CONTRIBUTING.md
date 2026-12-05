# Contributing to Job Manager

Thank you for your interest. This file tells you how to send a change. The [README](README.md) introduces the app. The [development guide](docs/development.md) covers building and testing it.

## Before you start

- For a bug or an idea, open an issue first. Use the templates.
- For a security problem, do not open an issue. Read [SECURITY.md](SECURITY.md).
- Never put personal data in an issue, a pull request, or a test. This includes real mails, real job ads, and real names.

## Set up your clone

1. Fork the repository on GitHub and clone your fork.
2. Add the original repository as `upstream`: `git remote add upstream <address of the original repository>`.
3. Turn on the Git hooks. Run this command once in the clone:

   ```
   git config core.hooksPath .githooks
   ```

4. To work on the code, follow the [build requirements](docs/development.md#requirements) and [build and start the app](docs/development.md#build-and-start-the-app).
5. If your fork has no `develop`, run `git fetch upstream` and then `git push origin upstream/develop:refs/heads/develop` once.

The hooks stop commits and merges on `develop` and `main`. They also check the version before a push, against `develop` of the remote that you push to. For you, this remote is your fork. The hooks stop each later push to `develop`, so keep the `develop` of your fork current with "Sync fork" on GitHub. The guide section [Branches and pull requests](docs/development.md#branches-and-pull-requests) explains the hooks.

## Make a change

The repository uses git-flow, a Git branching model with separate branches for features, releases, and hotfixes. The branch `develop` holds the next version. The branch `main` holds the releases.

Open feature PRs from `feature/<name>` into `develop`. This includes features contributed from forks. Dependabot may open its own update PRs into `develop`. Promote releases from this repository's `develop` into `main`. Maintainer `release/*` and `hotfix/*` branches can target either protected branch. Only JustusTimmerer may merge a checked PR into `main`. Both protected branches require a PR and passing checks, including GitFlow, and reject direct pushes, force pushes and deletion.

1. Run `git fetch upstream`. Start a feature branch from the current `develop` of the original repository: `git switch --no-track -c feature/<name> upstream/develop`. The branch name must start with `feature/`.
2. Make your change in small commits. Write each commit message in plain English.
3. Raise the version, as the next section says.
4. Run the tests that apply. See "Test commands" below.
5. Push the branch to your fork: `git push -u origin feature/<name>`.
6. Open a pull request into `develop`. Fill in the template.
7. If the review finds a problem, fix it on the same branch and push again.

## Raise the version

Job Manager, Chrome, Firefox, Thunderbird and Outlook each have a four-part release version. Raise only the versions of the products being released. A change to the API between the desktop app and its add-ons gets a new major across all five. The [version table](docs/development.md#versions) lists where to edit each number.

- If your branch adds a feature, raise the third number by one and set the fourth to 0. Example: `1.0.4.0` becomes `1.0.5.0`.
- If your branch only fixes a bug or makes a small change, raise the fourth number by one. Example: `1.0.4.0` becomes `1.0.4.1`.

If another pull request raised the version of `develop` first, merge `develop` into your branch and raise the version again. The maintainer raises the version of Dependabot pull requests. The guide section [Versions](docs/development.md#versions) has the details.

You do not need the `git flow` commands. If the branch name starts with `feature/`, plain Git works.

## Test commands

Run the commands that match the files you changed. A pull request must not break any of them.

| What you changed | Command |
| --- | --- |
| C# code | `dotnet test JobManager.slnx` |
| The React UI | In `frontend`: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` |
| `extension/background.js` | In `tests/extraction`: `npm test` |
| `extension/` or `firefox/` | In `tests/extension`: `npm test` |
| The look of a view | In `tests/ui`: `npm test` |
| The window program (`shell`) | In `shell`: `cargo fmt --check`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`. On Linux: `pwsh shell/build-linux.ps1 -Out <folder>` runs them in a container |
| Linux behavior | `tests\linux\run.ps1` (needs Podman or Docker) |
| The Outlook add-in | `outlook\TestHarness\bin\Debug\net48\TestHarness.exe --offline` |
| The Thunderbird add-in | In `tests/thunderbird`: `npm test` |

Run `npm ci` once in each folder that has a lockfile before its first test. The extension and Thunderbird test folders have no packages to install. Each test is described in the development guide: [server](docs/development.md#test-the-server), [extension](docs/development.md#test-the-extension), [extraction](docs/development.md#test-the-job-ad-extraction), [frontend](docs/development.md#check-the-frontend-code), [UI](docs/development.md#test-the-user-interface), [Linux](docs/development.md#test-on-linux-in-a-container), [Outlook add-in](docs/development.md#test-the-outlook-add-in), and [Thunderbird add-in](docs/development.md#test-the-thunderbird-add-in). On each pull request, GitHub runs the C# tests, frontend checks, extraction test, extension test and Thunderbird add-in test. It checks the window program on Windows and Linux and builds the unsigned Firefox add-on.

## Test data

- Use made-up names, such as Contoso, Litware, Fabrikam, or Northwind.
- Use hosts that end in `.example`, and addresses such as `anna@contoso.example`.
- Never commit a real job ad, a real mail, or a saved real page. Rebuild only the structure that you need as a small made-up page.
- Never use your real data folder in a test. The guide section [Development](docs/development.md#development) shows how to start a separate instance.

## Code conventions

These rules apply to C# code. The code in `extension/`, `firefox/` and `frontend/` follows its own checks and the style of its files. In C#, the build enforces the formatting rules from `.editorconfig`, so run a build before you push.

**Design**

- Check a request once, at the edge of the app, against the rules of the request. Refuse a bad request there. One place turns each kind of refusal into an HTTP answer.
- The domain objects (the entities and value objects of the Domain project) also guard their own rules and throw an exception. If a request reaches such a guard, the check at the edge has a bug.
- A rule that depends on stored state belongs to the domain object that owns the state.
- Identify an entity by its id, never by its position in a list. A value object has no id. Compare it by its values.
- Store a fact once. If you can compute a value from another field, make it a computed property.
- Report an expected failure with one of the project's own exception types, one type for each kind of failure. One handler maps these exceptions to answers and logs them. Do not catch an exception in between.
- Catch an exception in only three places.
  - Retry code can catch a transient fault. This is a short fault that a retry can fix, for example a busy database.
  - The code that writes to the store can catch a constraint violation. This is data that breaks a database rule, such as a unique key. The code rethrows it as a domain exception.
  - A containment boundary can catch any exception. This is code whose only job is to stop a failure from spreading, for example a side effect that must not change the answer. It logs what it swallows.
- If you find a way for an operation to fail, handle it in code. Or write in the pull request description that you accept it. A comment that only names the risk is not enough.
- Use one word for one concept in every layer. Keep the layers separate: Domain, Infrastructure, Application, and the host.
- Write code that works on Windows and Linux. Do not depend on file name case, path format, line endings, or file locks. Use the .NET abstractions.

**Comments**

- Write no comment by default. First try a better name, a smaller method, or a clearer structure.
- If a comment stays, it must say something that the code cannot say. Keep it short and use the domain words.
- XML documentation is allowed in two places only. The first is the API surface that feeds OpenAPI, the machine-readable description of the HTTP API. The second is the public members of an assembly that people use outside this solution. Use `<summary>` alone. If it adds nothing to the name, the route, and the schema, leave it out.
- `GenerateDocumentationFile` must be on only in a project that contains documented members. Wire the generated file into the document that reads it.

**Names and form**

- Do not abbreviate, except for domain terms and well-known .NET ones such as `Id`, `Url`, `Http`, and `Db`.
- Do not use single-letter names, except for loop counters and short lambda parameters.
- A name describes the subject, not its type or the way you solve the problem. Write `customers`, not `customerList`.
- Keep a line to 80 characters. Go up to 120 only to keep one logical unit whole. Never go above 120.
- If an analyzer (a tool that checks the code during the build) warns, fix the code. Suppress a warning only on the symbol, never on a whole project. Add a `Justification` that says why the warning is wrong there.

The frontend has its own checks. `npm run lint` and `npm run format:check` enforce them.

## Licenses

Job Manager is under the [PolyForm Noncommercial License 1.0.0](LICENSE). Justus Timmerer also gives commercial licenses on request. By opening a pull request, you grant Justus Timmerer a license for your change, with these terms:

- The license is non-exclusive: you keep the copyright and can also license your change to others.
- It is perpetual and irrevocable: it never ends, and you cannot take it back.
- It is worldwide and royalty-free: it applies in every country, and no fee is due.
- It covers your copyright and your patents in the change.
- It lets Justus Timmerer use, change, share, and sublicense the change, also under a commercial license.

With the pull request, you also state that the change is your own work, or that you have the right to grant this license. Justus Timmerer publishes your change under the license of Job Manager. The pull request template asks you to agree to the grant.

If you add a third-party package that ships with the app, also add it to [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
