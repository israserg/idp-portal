SHELL := /bin/bash
# Node 24 installed for this project, if present
export PATH := $(HOME)/.local/node24/bin:$(PATH)
export COREPACK_ENABLE_DOWNLOAD_PROMPT := 0

.PHONY: env db dev db-stop

env: .env

.env:
	@umask 077; sed "s/change-me/$$(openssl rand -hex 16)/" .env.example > .env

db: .env
	docker compose up -d --wait

dev: db
	set -a && . ./.env && set +a && yarn start

db-stop:
	docker compose stop
