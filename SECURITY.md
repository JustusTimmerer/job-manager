# Security policy

## Report a vulnerability

Do not report a vulnerability in a public issue. Use GitHub private vulnerability reporting instead:

1. Open the Security tab of this repository.
2. Click "Report a vulnerability".
3. Describe the problem and the steps to reproduce it.

Do not include real personal data, mails, or job ads in the report. Use made-up values.

The report goes to the maintainer only. The maintainer will answer in the report and will fix the problem in a new release.

## Security model

Job Manager runs a server on `127.0.0.1` for the app, the Chrome extension, and the Outlook add-in. The server checks the origin (the website or program that sends the request), the host name in the request, and the user of each request. The guide section [Security](docs/development.md#security) describes these checks.

## Supported versions

The latest release gets security fixes. Older releases get none. If you use an older release, install the latest one. See [Update Job Manager](docs/getting-started.md#update-job-manager).
