SHELL := /bin/bash
# Node 24 installed for this project, if present
export PATH := $(HOME)/.local/node24/bin:$(PATH)
export COREPACK_ENABLE_DOWNLOAD_PROMPT := 0

LOG := dev.log
PIDFILE := .dev.pid
# True while any process of the background portal is alive
RUNNING = [ -s $(PIDFILE) ] && kill -0 -- -$$(cat $(PIDFILE)) 2>/dev/null

.PHONY: env db dev start stop logs db-stop

env: .env

.env:
	@umask 077; sed "s/change-me/$$(openssl rand -hex 16)/" .env.example > .env

db: .env
	docker compose up -d --wait

dev: db
	@# Backstage refuses to start with an empty GitHub token, so drop it when unset
	set -a && . ./.env && set +a && { [ -n "$$GITHUB_TOKEN" ] || unset GITHUB_TOKEN; } && yarn start $(ARGS)

db-stop:
	docker compose stop

# The same as `dev`, in the background. setsid gives it its own process group,
# so `stop` can end Make, Yarn and Node together.
start: db
	@if $(RUNNING); then echo "Already running. Use: make logs"; exit 1; fi
	@if ss -ltn | grep -qE ':(3000|7007) '; then echo "Port 3000 or 7007 is in use. Is 'make dev' running elsewhere?"; exit 1; fi
	@setsid nohup $(MAKE) dev > $(LOG) 2>&1 < /dev/null & echo $$! > $(PIDFILE)
	@echo "Starting in the background: http://localhost:3000 (make logs, make stop)"

stop:
	@if $(RUNNING); then kill -- -$$(cat $(PIDFILE)) && echo "Portal stopped. The database is still running."; else echo "No background portal is running."; fi
	@rm -f $(PIDFILE)

logs:
	@touch $(LOG)
	tail -n 50 -f $(LOG)
