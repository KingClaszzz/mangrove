# What is in here

Every log is from one AWS `m6a.xlarge` ([`server.txt`](server.txt)). The folders are from 30 December 2026, with
virtax 0.1.27, but for three from 31 December: [`up-31-dec`](up-31-dec), with 0.1.27 again,
[`virtax-0.1.28`](virtax-0.1.28), with the release that came out in between, and
[`virtax-0.1.29`](virtax-0.1.29), with the one that came out that day. Two logs in [`loads`](loads) are from
31 December as well. [`virtax-0.1.30`](virtax-0.1.30) is from 1 January 2027, the day that release came out, and
[`idle`](idle) from 2 January, with 0.1.27.
The clock times in the logs are UTC.

"Final" below means the kernel packages with all six host patches, built in a clean Ubuntu 24.04 container by
the steps of the release workflow. "Five patches" means a build from before host patch 6 existed.
"Release" means the packages of release 0.1.0, which the same steps built on GitHub.

| Folder | What ran | Build |
|---|---|---|
| [`refusal`](refusal) | virtax's installer on the server before Mangrove | none |
| [`up`](up) | `sudo ./mangrove up` on the server with no virtax and no Mangrove on it; the kernel and the guest files come from release 0.1.0. `up.txt` is the terminal, `after.journal.txt` the journal of `mangrove-up.service` after the restart | release |
| [`up-31-dec`](up-31-dec) | the same on 31 December with the script as it is in the repository now, which fetches apt's lists first and carries `VIRTAX=` over the restart: 125 s (`seconds.txt`). `server-before.txt` is the second `down` before it and what was left on the server; the clone is `main` with that script over it. Then `tests/proof --replace` once more (`proof.txt`) and the `up` that puts virtax back | release |
| [`release`](release) | on the release's kernel: `tests/proof --replace` once more (`proof.txt`, 38 checks, none failed), then `sudo ./mangrove up`, which puts virtax back (`up-after-proof.txt`) | release |
| [`again`](again) | four machines hibernated (the last lines of `tests/saved put`), `sudo mangrove down`, a restart, `down` again, then `sudo ./mangrove up` with apt's lists of packages removed and both of apt's locks held for a while (`apt.txt` is what apt said), and `tests/saved wake` | release |
| [`bare`](bare) | `tests/bare`: DKMS builds virtax's host module in a stock `ubuntu:24.04` container with no compiler in it (`build.txt`). `without-libelf.txt` is the same before `up` asked apt for `libelf1t64`: DKMS's `make.log`, and what the tools of the headers package need | release |
| [`virtax-0.1.28`](virtax-0.1.28) | virtax 0.1.28 on the same kernel and guest files, on 31 December. `proof-1.txt` to `proof-4.txt`: `VIRTAX=0.1.28 tests/proof --replace`, four times. `up.txt` and `after.journal.txt`: `sudo VIRTAX=0.1.28 ./mangrove up` on the server with nothing on it (`server-before.txt`), 123 s (`seconds.txt`). `kept.txt`: the same command on a server that has a cluster of 0.1.27, which it leaves as it is. Then four machines hibernated on 0.1.28 and `mangrove down` (`put-and-down.txt`), a restart, `down` again (`down-again.txt`), a plain `sudo ./mangrove up` (`up-again.journal.txt`) and `tests/saved wake` (`wake.txt`). `rounds.txt`: on a new cluster of 0.1.28, `tests/saved put`, `wake`, `rounds 10` and `clear`, with the free segments of virtax's pool in between. `worker.journal.txt`: what the worker and the ingress node of 0.1.28 say about the packet program that Linux 7.4 refuses | release |
| [`virtax-0.1.29`](virtax-0.1.29) | virtax 0.1.29 on the same kernel and guest files, on 31 December, the day it came out. `up.txt`: `sudo VIRTAX=0.1.29 ./mangrove up` on the server as it ran Mangrove's kernel, after the cluster of 0.1.27 was taken off: 75 s, with no restart in it. `worker.journal.txt`: what the worker and the ingress node of 0.1.29 say about the packet program that Linux 7.4 refuses. `rounds.txt`: `tests/saved put`, `wake`, `rounds 10` and `clear` on that cluster, with the free segments of virtax's pool in between. `proof-1.txt` and `proof-2.txt`: `VIRTAX=0.1.29 tests/proof --replace`, twice | release |
| [`virtax-0.1.30`](virtax-0.1.30) | virtax 0.1.30 on the same kernel and guest files, on 1 January 2027, the day it came out. `rounds.txt`: on a cluster of 0.1.30 made in the boot the server was in, after the cluster of 0.1.27 was taken off: `tests/saved put`, `wake`, `rounds 10` and `clear`, with the free segments of virtax's pool in between. `proof-1.txt` and `proof-2.txt`: `VIRTAX=0.1.30 tests/proof --replace`, twice. Then `mangrove down`, a restart and `down` again, and `up.txt` and `after.journal.txt`: `sudo VIRTAX=0.1.30 ./mangrove up` from a new clone of `main` on the server with nothing on it (`server-before.txt`), 128 s (`seconds.txt`). `worker.journal.txt`: the installer's lines for 0.1.30 in the journal of that install, and how often virtax's units say since then that the kernel refused a packet program: not once. `put.txt` and `wake.txt`: four machines hibernated on that cluster, a restart of the server, and `tests/saved wake`. `soak.txt`: `tests/saved rounds 130` on the same machines afterwards, until virtax's pool was full: 93 rounds, 372 hibernations and wakes, all good, and the first hibernation of round 94 waits for room | release |
| [`idle`](idle) | `tests/idle 5 5` on 2 January 2027: the 22 machines of virtax's issue 3000, left alone for five minutes, five times (`idle.txt`). The image is Amazon's copy of Docker's busybox 1.37 (`IDLE_IMAGE`), because Docker Hub gave the server no more downloads that day. A first start of the test, which still downloaded the image for each machine, was stopped in its fourth series, where it waited for Docker Hub, after three good ones (`first.txt`); the test now downloads the image once. During `idle.txt` a rehearsal of `tests/server`, which emulates a whole server, ran on the same server; during `first.txt` nothing else did | release |
| [`proof-0.1.27`](proof-0.1.27) | `tests/proof --replace`, which is virtax's `installer/try/hosts-proof single` | final |
| [`restart`](restart) | `tests/saved put`, a restart of the server, `tests/saved wake` | final |
| [`soak`](soak) | `tests/saved rounds 80`, then `tests/saved restarts 20` | final |
| [`cost`](cost) | `tests/cost`, three times | final |
| [`cost/new-process`](cost/new-process) | `tests/forks` before and after host patch 6, and a trace of KVM from before | five patches, then final |
| [`fallback`](fallback) | `tests/fallback kvm` and `tests/fallback panic`, each followed by `mangrove up` | final for `kvm`, five patches for `panic` |
| [`down`](down) | `sudo mangrove down` on Mangrove's kernel, again after the restart, and once after a trial that failed | final |
| [`pool`](pool) | the first soak, which ended when virtax's storage pool was full, with a write-up | five patches |
| [`faults`](faults) | `tests/saved` on KVM modules built by hand: `all` with host patches 1 to 5, `noN` with patch N left out | five patches |
| [`loads`](loads) | virtax's own `worker/network/tests/loads.rs` on Linux 7.4. `loads.txt`: at virtax 0.1.27, on 30 December. `before-the-mend.txt` and `at-the-mend.txt`: on 31 December, at the commit before virtax's mend of its issue 3171 and at the mend | five patches, then release |

## The runs of the proof

The three figures that the README sets beside virtax's own are the middle values of the first nine runs here.

| Log | virtax | Kernel | A new machine | Hibernate | Wake |
|---|---|---|---|---|---|
| [`proof-0.1.27/log.txt`](proof-0.1.27/log.txt) | 0.1.27 | final | 1223 ms | 258 ms | 89 ms |
| [`release/proof.txt`](release/proof.txt) | 0.1.27 | release | 1268 ms | 293 ms | 105 ms |
| [`up-31-dec/proof.txt`](up-31-dec/proof.txt) | 0.1.27 | release | 1261 ms | 294 ms | 99 ms |
| [`virtax-0.1.28/proof-1.txt`](virtax-0.1.28/proof-1.txt) | 0.1.28 | release | 4249 ms | 281 ms | 87 ms |
| [`virtax-0.1.28/proof-2.txt`](virtax-0.1.28/proof-2.txt) | 0.1.28 | release | 1252 ms | 304 ms | 101 ms |
| [`virtax-0.1.28/proof-3.txt`](virtax-0.1.28/proof-3.txt) | 0.1.28 | release | 1257 ms | 289 ms | 105 ms |
| [`virtax-0.1.28/proof-4.txt`](virtax-0.1.28/proof-4.txt) | 0.1.28 | release | 1253 ms | 298 ms | 102 ms |
| [`virtax-0.1.29/proof-1.txt`](virtax-0.1.29/proof-1.txt) | 0.1.29 | release | 1226 ms | 343 ms | 88 ms |
| [`virtax-0.1.29/proof-2.txt`](virtax-0.1.29/proof-2.txt) | 0.1.29 | release | 1246 ms | 322 ms | 95 ms |
| the middle | | | 1253 ms | 294 ms | 99 ms |
| [`virtax-0.1.30/proof-1.txt`](virtax-0.1.30/proof-1.txt) | 0.1.30 | release | 1216 ms | 323 ms | 88 ms |
| [`virtax-0.1.30/proof-2.txt`](virtax-0.1.30/proof-2.txt) | 0.1.30 | release | 1233 ms | 295 ms | 83 ms |

In each log they are the lines `figure: cold_boot_ms`, `figure: hibernate_ms_a_running_machine` and
`figure: wake_ms_a_running_machine`. `virtax-0.1.28/proof-1.txt` was the first thing the server did after it had
been stopped for about ten hours, and its new machine took 4249 ms. No other run had that. The two runs with
0.1.30 are from 1 January, after the figures were taken, and are not in the middle values.

## Replaying a recording

Where a folder has a `typescript` and a `timing` file, the run was recorded with `script`, and it plays back at
the speed it ran:

    scriptreplay --timing timing typescript

`-d 8` plays it eight times faster. The `.txt` beside a recording is the same output as plain text.
