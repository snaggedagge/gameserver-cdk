# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

AWS CDK (Java 25, Gradle) project that provisions on-demand game servers (Valheim, Enshrouded) on EC2 spot instances, plus a small web GUI + API to start them. Region `eu-north-1`; account and Route53 zone IDs are hardcoded in `CdkApp.java`. No tests exist.

## Commands

- Synthesize: `cdk synth` (`cdk.json` runs `gradlew run`, which executes `CdkApp.main`)
- Deploy: `cdk deploy <stack-id> --profile privat` / `cdk deploy --all --profile privat` (stack ids: each `gameServerId`, e.g. `valheim`, `enshrouded`, `ronnys-valheim`, plus `game-management`)
- Compile only: `./gradlew build`
- Lambda deps must be installed manually before deploying: `npm install` inside `src/main/resources/start-lambda` . The CDK assets are the raw folders, so `node_modules` has to exist there.

## Architecture

`CdkApp` builds one `GameServerStack` per game server, then a single `GameManagementStack` that takes the list of game stacks. Add a new server by adding a `GameServerStack.create(...)` entry there.

**GameServerStack** (one per server): default VPC lookup, private S3 script bucket, security group (from `Game.getPorts()`), spot-priced launch template (Amazon Linux 2023), and an ASG with min 0 / max 1. The ASG is the on/off switch: desired capacity 1 = running, 0 = terminated. The spot price comes from a hardcoded `switch` on instance type, so a new instance type throws until you add a case. The root volume is `discSizeRequired + 4 GiB`.

**Game** (`games/`): `Game` interface, `AbstractGame` (Lombok `@SuperBuilder`), and implementations `Valheim` and `Enshrouded`. A game contributes ports, a logo, a disc size, and its own startup script fragments via `addStartupScript(Scripts)`.

**Feature** (`features/`): pluggable pieces applied in `GameServerStack.applyFeatures`. They are `Route53Feature` (DNS), `S3StorageFeature` (S3 sync), and `EbsDiscFeature`/`EfsDiscFeature` (storage, marked by `Feature.DiscFeature`). At least one disc feature is required or `create` throws. Features and games both append shell to a shared `Scripts` object (startup, shutdown, environment).

**Provisioning flow**: `Scripts` accumulates the bash. `applyFeatures` uploads `startup.sh`, `shutdown.sh`, `check-players.sh` and `environment-variables.sh` to the script bucket via `BucketDeployment`. EC2 userData only downloads them and runs `startup.sh`. So behaviour changes go in the generated scripts, not in userData.

**Auto-shutdown**: `startup.sh` installs a cron job (every 30 min) that runs `check-players.sh`. It uses `npx gamedig --type <gameId>` to count players. If the server is empty and up for more than 30 min (or up for more than 12 h regardless), it runs `shutdown.sh` and sets ASG desired capacity to 0. The `game.getGameId()` value must therefore be a valid gamedig type.

**GameManagementStack**:
- `start-lambda` (Node 20, ESM) sits behind API Gateway at `game-management-api.<zone>/start`. It is a GET with `?id=<gameServerId>&password=<pw>` and sets the ASG desired capacity to 1. Per-game config (password, ASG name) is passed to it as the `CONFIGURATIONS` env var JSON.
- The GUI is a static S3 website bucket. `BucketDeployment` uploads `src/main/resources/gui` plus a generated `games-1.json` (id, hostname, logo, name) that the page reads.
- `update-stats-lambda` (Cost Explorer stats) is work in progress: it still has placeholder bucket and file names and is not wired into the stack.

## Notes

- Server passwords are plaintext in `CdkApp.java` (TODO there: move to Secrets Manager) and are shared with the start lambda.
- Lombok is used throughout (`@Getter`, `@SuperBuilder`, `@SneakyThrows`).
