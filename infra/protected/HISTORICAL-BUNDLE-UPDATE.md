The staging broker now distinguishes an active target from historical integrity.
Only a previously sealed release may retain an expired private broadcast timestamp
while its original bundle hash, sealed env hash, schema, owner, show and private
file permissions are verified. The new candidate remains subject to active expiry
checks before building and again before activation. The app still rejects expired
rehearsal rights. This does not extend an existing configuration or grant.

The focused checks are:

```sh
python3 -B tests/check-protected-deployer.py
python3 -B tests/test_historical_bundle_updater.py
node --test tests/check-protected-production.mjs
python3 -B tests/check-protected-bootstrap.py
python3 -B tests/check-vlampie-v5-installer.py
```

`scripts/deploy/install-historical-bundle-validation.py` is a new fixed staging
maintenance tool. It has not been installed or executed by the source changes.
After explicit host review, its payload belongs under the root-owned, private
`/opt/milobingo-protected-history-f42be21a/payload`. Install only these three
reviewed files from the rendered tree:

| Destination | New SHA-256 |
| --- | --- |
| `/usr/local/libexec/dg-milo-deploy-helper` | `f42be21a9334b0a991296a8c3388101e4f85122a8a0a844bf42ca216d4c7078f` |
| `/usr/local/bin/dg-milo-deploy` | `85d07634085d5582fafefe1c1bfba2db9c481250298844876d84492b6bbf471f` |
| `/etc/sudoers.d/milobingo-protected-deploy` | `890e2455d6d2545d4b46b9c359e14f99af2d124050c85a5e5c1cb90f46d80fa6` |

Do not install the renderer's example/generated policy. The installed policy,
five configuration IDs, exact UID/GID identities, all private runtime bundles,
legacy helper, gate, extractor, guardian, current release and service are preserved.
The updater refuses different original bytes, unexpected host, busy deployment
locks, active runner/build processes, unsafe ownership or unreviewed payloads.
Both ordinary deployment locks remain held across validation, backups, swaps and
verification. Python compilation and `visudo` are checked before replacement.

The only CLI modes are `--verify-only`, `--apply` and `--rollback`; there are no
arbitrary source or destination arguments. Exact old bytes are backed up under
`/etc/dg-sites/milobingo-staging/historical-integrity-f42be21a-backup` before any
replacement. Ordinary errors and handled termination signals restore all three
original files and modes. A forced process kill or storage failure may require
explicit recovery from that private backup; a partial set is refused by the next
invocation. The source does not install a retry or alter a service.

Explicit rollback uses the same fixed tool and existing backup. It requires the
protected policy, configuration hashes and current release to still match the
maintenance snapshot. A later authorized app/configuration change requires a new
review rather than an implicit rollback over that change. Never delete or rewrite
the backup to make a precondition pass.

The capacity issue is separate. The legacy build retains its source checkout,
dependencies, private pnpm home/store, Next build files and downloaded archive
until `finally`. Its seal check therefore needs the full 4 GiB reserve **plus**
another standalone artifact while that build tree still occupies space. The
post-packaging observation on run `49662940351`, attempt 2, showed 4,465,205,248
available bytes: below the reserve plus roughly 311 MB artifact. The exact
exception was not logged; this is consistent with the capacity check, not proof
of its exception type. No capacity floor, release retention or packaging cleanup
behavior is changed here. A later optimization must measure the retained build
subtrees, preserve the pinned artifact and its validation, and be tested separately.
