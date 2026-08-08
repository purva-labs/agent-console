# Agent Console

Agent Console is a self-hosted web interface for coding agents. It wraps the Codex CLI with persistent conversations, three focused modes, and a tool-building workflow that can generate, test, and run small applications in Docker.

## Modes

- **General** — everyday coding and technical chat.
- **Tool Builder** — turns a request into an implementation plan, generates a project, runs checks, and launches it.
- **Operator** — works on explicitly allowed host paths. By default this is limited to the configured workspace.

The application does not contain a built-in email provider or send platform alerts. Generated tools use notification services only when the request asks for one, and provider-specific configuration stays with that generated tool.

## Requirements

- Docker Engine with Compose v2
- A Codex account or API credentials supported by the Codex CLI
- At least 4 GB of free memory for the full stack

## Quick start

1. Create a workspace and copy the example configuration:

   ```bash
   mkdir -p "$PWD/agent-console-workspace"
   cp .env.example .env
   ```

2. Set the single configuration value in `.env` to that absolute path:

   ```dotenv
   AGENT_CONSOLE_WORKSPACE=/absolute/path/to/agent-console-workspace
   ```

3. Build and start the stack:

   ```bash
   docker compose build
   docker compose up -d
   ```

4. Open `http://localhost:3000`, finish the browser-local setup, then open **Your profile** and select **Log in** under **Codex CLI**. Complete the browser authorization flow shown by Agent Console.

The API listens on `http://localhost:8000`. Both ports bind to localhost by default.

The Codex image installs the latest CLI release on every image rebuild. Agent Console refreshes the CLI model catalog at backend startup and after web authorization, then selects the highest-priority visible model by default. `CODEX_DEFAULT_CHAT_MODEL` remains available when you intentionally want to pin a model.

## Configuration

Only `AGENT_CONSOLE_WORKSPACE` is required. It must be an absolute host path. Agent Console stores CLI state, generated projects, memory, and operator files beneath it.

Advanced installations can use the backend settings in `backend/app/utils/config.py`, but they are not required for a local launch. `OPERATOR_ALLOWED_PATHS` can opt additional absolute host paths into Operator mode; when unset, access remains limited to `AGENT_CONSOLE_WORKSPACE`.

## Security model

Agent Console is an administrative tool, not a multi-user SaaS application. The backend can control Docker through `/var/run/docker.sock`, and Operator mode can modify every path you explicitly allow. Keep the default localhost bindings and place a real authentication proxy in front of it before any network exposure. The browser-local login screen is a convenience lock, not a security boundary.

Do not point the workspace at your home directory, filesystem root, or a directory containing secrets. See [SECURITY.md](SECURITY.md) for the threat model and reporting process.

## Development

Backend tests:

```bash
python -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
PYTHONPATH=backend pytest -q backend/tests
```

Frontend build:

```bash
cd frontend
npm ci
npm run build
```

## License

MIT. See [LICENSE](LICENSE).
