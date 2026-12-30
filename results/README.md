# What is in here

Every log is from one AWS `m6a.xlarge` ([`server.txt`](server.txt)) with virtax 0.1.27, on 30 December 2026.
The clock times in the logs are UTC.

"Final" below means the kernel packages with all six host patches, built in a clean Ubuntu 24.04 container by
the steps of the release workflow. "Five patches" means a build from before host patch 6 existed.

| Folder | What ran | Build |
|---|---|---|
| [`refusal`](refusal) | virtax's installer on the server before Mangrove | none |
| [`up`](up) | `sudo ./mangrove up` on the server with no virtax and no Mangrove on it. `up.txt` is the terminal, `after.journal.txt` the journal of `mangrove-up.service` after the restart | final |
| [`proof-0.1.27`](proof-0.1.27) | `tests/proof --replace`, which is virtax's `installer/try/hosts-proof single` | final |
| [`restart`](restart) | `tests/saved put`, a restart of the server, `tests/saved wake` | final |
| [`soak`](soak) | `tests/saved rounds 80`, then `tests/saved restarts 20` | final |
| [`cost`](cost) | `tests/cost`, three times | final |
| [`cost/new-process`](cost/new-process) | `tests/forks` before and after host patch 6, and a trace of KVM from before | five patches, then final |
| [`fallback`](fallback) | `tests/fallback kvm` and `tests/fallback panic`, each followed by `mangrove up` | final for `kvm`, five patches for `panic` |
| [`down`](down) | `sudo mangrove down` on Mangrove's kernel, again after the restart, and once after a trial that failed | final |
| [`pool`](pool) | the first soak, which ended when virtax's storage pool was full, with a write-up | five patches |
| [`faults`](faults) | `tests/saved` on KVM modules built by hand: `all` with host patches 1 to 5, `noN` with patch N left out | five patches |
| [`loads`](loads) | virtax's own `worker/network/tests/loads.rs` on Linux 7.4 | five patches |

## Replaying a recording

Where a folder has a `typescript` and a `timing` file, the run was recorded with `script`, and it plays back at
the speed it ran:

    scriptreplay --timing timing typescript

`-d 8` plays it eight times faster. The `.txt` beside a recording is the same output as plain text.
