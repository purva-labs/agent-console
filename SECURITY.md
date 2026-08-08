# Security policy

## Supported versions

Security fixes are made on the latest `main` branch.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository. Do not open a public issue for a vulnerability.

## Deployment boundary

This project mounts the Docker socket and can execute coding-agent actions inside configured host directories. Treat anyone who can reach the UI or API as an administrator. Bind services to localhost, add authentication at a trusted reverse proxy before network exposure, keep `OPERATOR_ALLOWED_PATHS` narrow, and use a dedicated workspace without secrets.
