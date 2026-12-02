# v1.0.0.22

🐛 Fixed

- House Layout **Details** dialog: long container image names pushed the rows past the edge of the dialog, cutting off the uptime and adding a horizontal scrollbar. Rows now always fit, and long text is shortened with its full value on hover.

💅 Improved

- The **Details** dialog is wider on desktop screens, so container names, images and uptimes are shown in full. CPU, RAM and disk usage now sit side by side.

🔧 Maintenance

- Releases are now built and published with a single script (`scripts/release.sh`), with the release notes kept in the repository. See [RELEASING.md](https://github.com/gregluffy/HomeLabInfo/blob/main/RELEASING.md).
