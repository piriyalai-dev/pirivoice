# Shared Docker Swarm rollout practices

## Select the checkout and render the stack

Confirm the intended checkout, Git revision, `ENV_NAME`, and actual Swarm stack. Read only
the environment keys needed for the check. Use the project's `pull_all.sh` and `rollback.sh`
for that checkout. For a manual stack operation, export the variables the stack CLI needs
through the repo's environment loading convention and validate with `docker stack config`.
Changing `.env` requires re-rendering and deploying the stack because tasks receive their
environment from the deployed service spec.

## Prove the version is serving

Compare the expected commit and image with the service rollout state and the running tasks.
During a start-first update, old and new tasks can both serve traffic while the advertised
replica count already looks healthy. Check `docker service ps`, confirm convergence on the
expected image and health checks, and query `/api/version` for the live `GIT_SHA` value using
the repo's response field. Treat a paused update or a mix of old and new tasks as unfinished.
When a tag is reused, the unchanged spec can leave the old tasks running. Verify the actual
image or commit and follow the repo's task-recreation procedure.

## Check schema compatibility before rollback

Review migration effects against the previous image, including its reads, writes, and startup.
Even an additive constraint or column can make an old write fail. When the old image requires
a different schema, follow the project's recovery plan and verify a usable backup before the
operation. After the rollout or rollback, check task health, live version, and a relevant read
path through the normal application endpoint.
