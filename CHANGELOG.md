# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-26

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

### Fixed

- Memory growth: date formatters are now built once and reused instead of at every call.

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-01

### Added

- First version of the ESB Networks smart meter integration (Ireland, cloud): sign-in to the ESB Networks account, download of the half-hourly readings, one smart meter device (30-minute and daily consumption, published with their real dates).
- Scene triggers `new_readings` and `high_consumption`, scene action `refresh_readings`, dashboard widget `energy_status`, configuration action `test_connection`.
- Manifest texts in English, French, German and Spanish, with `transports: cloud` and `countries: IE`; user documentation in the four languages; cover image.

### Changed

- `@gladysassistant/integration-sdk` checked: 0.16.1 is already the latest version.

### Removed

- The demonstration devices, weather provider and demo scene/widget entries of the template.

[Unreleased]: https://github.com/gboulvin/gladys-esb-networks-smart-meter/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/gboulvin/gladys-esb-networks-smart-meter/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/gboulvin/gladys-esb-networks-smart-meter/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-esb-networks-smart-meter/releases/tag/v1.1.0
