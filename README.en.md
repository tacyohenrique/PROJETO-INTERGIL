# Intergil

[Português](README.md) · **English**

Intergil helps schools organize interclass sports competitions. Organizers manage registrations, teams and penalties. The dashboard shows sports, results and standings.

## Run locally

Use Docker Compose and generate a secret exclusively for your local instance. From the root of a development clone, run these commands in a Linux terminal:

```bash
export JWT_SECRET="$(openssl rand -hex 48)"
export INTERGIL_PORT=18086
docker compose config --quiet
docker compose up -d --build --wait
curl --fail http://127.0.0.1:18086/api/modalidades
```
Open [the application](http://127.0.0.1:18086). Run `docker compose down` to stop the services and retain the volumes. Use separate development data.

## Verify a change

Run `node --test backend/test/*.test.js` to check registration and scoring rules. CI starts an isolated MongoDB instance alongside the API and frontend. It tests student monitors, scoring, event highlights and penalties.

| Event | Checks | Image publishing |
| --- | --- | --- |
| PR to main or develop | Yes | No |
| Push or manual run on main | Yes | No |
| Push or manual run on develop | Yes | After successful checks |

Before promoting changes, run `git fetch origin` to refresh your references. Check branch-specific commits with `git log --left-right --oneline origin/main...origin/develop` and compare files with `git diff --stat origin/main origin/develop`. Pay special attention to the API proxy, Compose configuration and scoring rules. Open a PR to main with the reviewed changes and monitor CI.

[Public Trello board](https://trello.com/b/yTHuUKMU)
