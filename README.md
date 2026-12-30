# Mangrove

virtax on servers that have no KVM.

virtax needs `/dev/kvm`. On AWS its guide says ["Use a metal instance for each worker"](https://docs.virtax.dev/setup/install/aws),
and metal starts at $3.89 an hour. The Intel types that AWS
[lets nest](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/amazon-ec2-nested-virtualization.html) are, in the
same guide, "not a setup we test". Every other instance has no KVM at all: all of the AMD ones, all of the
Graviton ones, the older Intel ones, and any other virtual server whose provider does not pass virtualization on.

Mangrove gives such a server a `/dev/kvm` that is made in software (PVM), and then installs virtax on it with
virtax's own installer. Nothing of virtax is changed: the release, its binaries and `vx` are the ones boxd publishes.

The runs below, replayed from their logs: <https://kingclaszzz.github.io/mangrove/>

```console
$ ./mangrove check
This server has no KVM. virtax can run on it with Mangrove.
$ sudo ./mangrove up
The server restarts now, once, and goes on by itself. Come back in some minutes: mangrove status
$ sudo mangrove status
This server runs Mangrove's kernel, and virtax is up on it. To use it, as root:

  export VIRTAX_API=172.31.7.230
  export VIRTAX_API_KEY=$(cat /var/lib/mangrove/virtax/.virtax-state/api-key)
  vx node list
```

## What it does, with the numbers

Everything here ran on one AWS `m6a.xlarge` (4 vCPUs of an AMD EPYC 7R13, 16 GB, and neither `svm` nor `vmx` in
`/proc/cpuinfo`) with virtax 0.1.27. It costs $0.17 an hour; `c5n.metal`, the cheapest x86-64 metal instance, costs
$3.89 (AWS's on-demand prices for Linux in us-west-2, price list of 29 December 2026). On this server virtax's
installer stops at its first check, before it changes anything: `/dev/kvm is missing on worker host`
([log](results/refusal/refusal.txt)). The logs of everything below are in [`results/`](results).

- **From no KVM to a running cluster in 122 seconds.** That is `mangrove up` with one restart of the server in it
  and nobody at the keyboard. ([logs](results/up))
- **virtax's own release proof passes.** `installer/try/hosts-proof single` is the script that virtax's nightly runs
  against a host: it installs the release, makes machines, resizes, hibernates and wakes them, plugs disks and nets,
  calls their public ports and takes all of it down again. It is not changed here, and it ends with `PASS`: 38 checks,
  none failed, one skipped because a live move needs a second worker. ([log](results/proof-0.1.27/log.txt))
- **Hibernated machines come back after a restart of the server.** Four machines are hibernated, the server is
  restarted, virtax comes back by itself, and the machines wake in 131 to 197 ms with their memory, their processors
  and their running programs. With PVM as it is published, none of the four is whole after that. The six faults
  behind it, each with a patch and a run that shows it, are under [What had to be fixed](#what-had-to-be-fixed).
- **It holds when it is repeated.** The same four machines were hibernated and woken 80 times each, 320 times in
  all, and each was whole every time. A wake took 152 ms in the middle and 218 ms at most. Then the server was
  restarted 20 times with the machines hibernated, and all 80 wakes were good.
  ([rounds](results/soak/rounds.log), [restarts](results/soak/restarts.log)) A longer run before it ended at its
  369th hibernation with virtax's storage pool full, which is not a matter of PVM:
  [`results/pool`](results/pool).

virtax publishes its own figures for the same actions, measured on two workers with one AMD EPYC 9354 each. Ours are
one run of its release proof on the `m6a.xlarge`. The hardware differs and so do the tools, so this says what to
expect and is not a ranking.

| | virtax, on its own hardware | on Mangrove |
|---|---|---|
| A new machine from an OCI image, from the call until it runs | 0.685 s | 1.22 s |
| Hibernate | 0.155 s | 0.26 s |
| Wake | 0.093 s | 0.089 s |

The left column is from [virtax's Performance page](https://docs.virtax.dev/internals/performance) (medians of 3 to
5 runs), the right one from [`results/proof-0.1.27/figures`](results/proof-0.1.27/figures).

What PVM costs shows where a program asks its kernel for something. [`tests/cost`](tests/cost) runs one
program on the server itself and in a machine on it:

| | On the server | In a machine | Times |
|---|---|---|---|
| Sums that never leave the program | 506 ms | 509 ms | 1.0 |
| A system call | 326 ns | 321 ns | 1.0 |
| A page fault | 1.7 µs | 10.3 µs | 6.0 |
| A new process: fork, exit and wait | 91 µs | 448 µs | 4.9 |
| A turn between two processes | 7.8 µs | 18.4 µs | 2.3 |

These are the middle values of three runs ([log](results/cost/cost.txt)). The machine runs virtax's guest kernel,
6.18.66, and the server runs 7.4, so the two columns differ by a kernel as well as by PVM.

The new process was worse when it was first measured: 780 µs in about half of the starts of the program and
445 µs in the others. That led to one more patch, which is under
[What had to be fixed](#one-more-found-by-measuring).

## Run it

On an Ubuntu 24.04 server with an x86-64 CPU and no KVM:

```sh
git clone https://github.com/KingClaszzz/mangrove
cd mangrove
./mangrove check       # says whether virtax can run on this server, and what is in the way if not
sudo ./mangrove up     # restarts the server once and goes on by itself
sudo mangrove status   # two minutes later: how to reach the cluster
```

`up` installs a kernel, and a server that does not come back is a bad day. So the kernel is on trial first: GRUB is
told to start it once. When it comes up with its network, ssh and `/dev/kvm`, it is kept, and virtax is installed.
When one of them stays missing for five minutes, the server restarts by itself into the kernel it had before, and
`mangrove status` says which one it was. When the kernel panics, the server restarts into the kernel it had before.
When it hangs with no panic, a restart from the provider's console does the same, because GRUB starts the trial
kernel only once.

The first two were staged on the test server with [`tests/fallback`](tests/fallback). Without `/dev/kvm` the
server was on its own kernel again 350 seconds after the command ([log](results/fallback/kvm.txt)). With a kernel
that panics as it boots, its own kernel was starting 3 seconds after the panic
([log](results/fallback/panic.txt)). The hang was not tried.

`sudo mangrove down` goes back for good: once on Mangrove's kernel
([log](results/down/on-mangrove.txt)), and once more after the restart, to remove what is left
([log](results/down/after-the-restart.txt)). After a trial that failed, one `down` removes the kernel that was
tried ([log](results/down/after-a-trial.txt)).

A server that has KVM of its own is told so by `check` and left alone: with Mangrove it would only be slower.

## How it works

PVM is KVM without the hardware. A machine's kernel runs in ring 3 of the CPU, like a program, with page tables that
the host keeps in step with the machine's own (shadow paging). A small piece of the host's entry code, the switcher,
goes between the two. To a VMM it is `/dev/kvm` as on any other server, which is why virtax's VMM runs on it as it
is. PVM comes from Lai Jiangshan and Hou Wenlong at Ant Group; PodUtils keeps it working on recent kernels in podos.

Mangrove is five parts:

| Part | What it is |
|---|---|
| The server's kernel | Linux 7.4 with podos's 57 PVM patches and the six in [`host/patches`](host/patches), as two Debian packages |
| The machines' kernel | virtax's own guest kernel (6.18.66, virtax's configuration) with the PVM guest patches and the two in [`guest/patches`](guest/patches), built to run at any address, as a PVM guest must |
| The guest module | virtax's `virtax_guest.ko` built for that kernel, once for each release of virtax |
| [`guest/generator`](guest/generator) and [`guest/prepare`](guest/prepare) | a systemd generator that makes virtax's worker boot machines with that kernel and module. The worker's unit stays as virtax's installer wrote it, so an upgrade by the installer keeps working |
| [`mangrove`](mangrove) | the check, the trial of the kernel, and virtax's installer for one server |

## What had to be fixed

PVM as it is published boots a machine. What it could not do is what virtax is about: put a running machine away and
bring it back. These are the faults found on the way. Each has a patch with the reasoning in its message.

| | In PVM as published | What virtax shows without the fix | Patch |
|---|---|---|---|
| 1 | A guest's kernel lives in a range of addresses that the host takes from its vmalloc space, and KASLR moves that space at each boot | After a restart of the server no hibernated machine wakes: `its worker could not start it: this host does not take the machine's MSR 0x4b564df0` | [host 1](host/patches/0001-KVM-PVM-Give-guests-the-same-addresses-after-each-boot.patch) |
| 2 | A guest reads the TSC of the host, and PVM drops the offset that makes it go on where it was | After a restart machines wake and stand still until the server has been up as long as it had been before. Here: hibernated at 302 s of uptime, still frozen at 307 s, running at 332 s | [host 2](host/patches/0002-KVM-PVM-Keep-the-time-of-a-guest-that-is-restored.patch) |
| 3 | A restored vCPU enters the guest with the code segment of its reset | A 32-bit program that was running goes on as 64-bit code. The test's program notices it: `ended with 43: the code segment is another` | [host 3](host/patches/0003-KVM-PVM-Restore-the-code-segment-of-a-32-bit-program.patch) |
| 4 | The TLS descriptors of 32-bit programs are kept in KVM only, and no ioctl shows them | After a wake each access to thread-local storage is a fault that KVM emulates: 4.8 µs for what took 0.4 ns, so the program looks hung | [host 4](host/patches/0004-KVM-PVM-Let-the-VMM-save-the-TLS-descriptors.patch) |
| 5 | A vCPU that the guest has not started cannot be restored | A machine that got more processors right before it was hibernated never wakes: `this host does not take the machine's MSR 0x4b564df5` | [host 5](host/patches/0005-KVM-PVM-Save-a-vCPU-that-the-guest-has-not-started.patch) |
| 6 | A compressed guest kernel cannot start from the 64-bit entry, where virtax's VMM enters | No machine boots: a triple fault, and not a line on the console | [guest 2](guest/patches/0002-x86-boot-compressed-Map-the-whole-buffer-for-a-PVM-guest.patch) |

[guest 1](guest/patches/0001-x86-bugs-Find-an-interrupted-safe-RET-in-a-PIE-kernel.patch) is not a fault of PVM: it
lets the PVM guest branch build on 6.18.66, the kernel virtax ships.

Host patches 1 to 5 were each shown to be needed by leaving one out alone. The two KVM modules were rebuilt
without one patch and loaded in place of ours, four machines were hibernated, the server was restarted, the same
modules were loaded again, and the machines were woken. With all five in, built the same way, the run passes.
The quotes in the table are from these runs: [`results/faults`](results/faults). They were made before host
patch 6 existed.

### One more, found by measuring

[Host patch 6](host/patches/0006-KVM-x86-mmu-Retry-after-a-root-in-use-was-unprotected.patch) is not about
waking, and the fault it fixes is in KVM's shadow paging, not in PVM's own code.

A new process in a machine took 445 µs or 780 µs, and which of the two was decided when the program started. A
trace of KVM showed why. For each new process the guest clears the page of a new top-level page table. KVM keeps
that page write-protected while it shadows it, so the first write faults; KVM drops the shadow page and lets the
guest run the instruction again, at full speed. But when the only shadow page left was a root still in use,
KVM counted nothing as dropped and emulated the instruction instead: 512 writes, each with a walk of the guest's
page tables. Until Linux 6.11 every shadow page that was zapped counted. The check that leaves the root out
came with 6.12.

With the patch every start is the fast one, and KVM emulates 9 writes for a new process in place of about 515:
[before](results/cost/new-process/before.txt), [the trace](results/cost/new-process/trace.txt),
[after](results/cost/new-process/after.txt). [`tests/forks`](tests/forks) is the test.

## Tests

- [`tests/proof`](tests/proof) runs virtax's own release proof on this one server. The proof is made to run from a
  second computer, because it calls the machines' public ports. [`tests/caller`](tests/caller) is that computer: a
  network namespace whose packets arrive on the server's card as a neighbour's would.
- [`tests/saved`](tests/saved) makes four machines with something to lose (a counter, processors not started yet,
  a 32-bit program, a 32-bit program with thread-local storage), hibernates them, and wakes them after a restart of
  the server. `rounds N` hibernates and wakes them N times and keeps the time of each. `restarts N` restarts the
  server N times with the machines hibernated.
- [`tests/fallback`](tests/fallback) stages a trial that fails, in two ways: the kernel comes up without
  `/dev/kvm`, or it panics as it boots. After either, `mangrove up` leaves the server on the kernel it had.
- [`tests/cost`](tests/cost) runs one program on the server itself and in a machine and says how many times more
  the machine takes for a system call, a page fault, a new process and a turn between two processes.
- [`tests/forks`](tests/forks) starts one program eight times in a machine and says for each start what a new
  process cost and how many writes KVM emulated for it.

The tests need `jq` and `gcc` on the server, and `tests/proof` needs `git` and `go` as well.
[`results/`](results) says which log came from which run.

## Limits

- A machine on PVM is a program of the server's kernel. Less stands between it and the server than hardware
  virtualization puts there, and PVM has had far less review than the hardware side of KVM. Use it for your own
  workloads, not for strangers'.
- What asks the kernel for something costs more in a machine than on the server: see the second table above.
- On a single node each hibernation keeps 128 MiB of virtax's storage pool until the machine's disk is removed,
  and a pool of 64 GiB has room for about 380 of them. This is in virtax's storage, where PVM has no part, but
  a long soak runs into it: [`results/pool`](results/pool).
- x86-64 only, and not on a CPU with the Meltdown fault. `mangrove check` refuses those.
- The server runs Mangrove's kernel in place of its distribution's. The packages are built for Ubuntu 24.04.
- One server of one type, an AMD `m6a.xlarge`, is what was tested. Nothing here was tried on an Intel CPU, on
  another cloud, or with two workers, so live moves are not proven.
- `oci` machines only. An `efi` machine boots a kernel of its own, which would have to be a PVM guest too.
- Linux 7.4 is newer than the kernels virtax is tested on, and its verifier refuses one of the worker's packet
  programs, `at_the_connected_machine`. The worker says so at its start and carries no net of a connected (EVPN)
  network; the cluster's own networks work. virtax's own test for this,
  `worker/network/tests/loads.rs`, shows it: [`results/loads`](results/loads/loads.txt).
- virtax's installer builds its host module on the server with DKMS. The `dkms` package depends on `gcc` and
  `make`, so apt brings them, but the test server had a compiler already: an install on a server without one
  was not run.
- Each release of virtax needs its guest module built for Mangrove's kernel. This one knows 0.1.26 and 0.1.27, and
  the worker refuses to start with a clear line on any other.

## What is ours and what is not

Ours, all made during the hackathon: the patches in `host/patches` and `guest/patches`, the `mangrove` script, the
generator and prepare pair, the build scripts and the tests.

Not ours: PVM (Lai Jiangshan, Hou Wenlong and others at Ant Group and Alibaba), its port to Linux 7.4 (PodUtils,
podos), the PVM guest branch for 6.18 (virt-pvm/linux), and virtax itself (boxd). The build scripts fetch each of
them at a commit that is written in the script.

## Build it

[`.github/workflows/release.yml`](.github/workflows/release.yml) builds everything from source when a tag is pushed
and attaches the files to the release. [`host/build.sh`](host/build.sh) and [`guest/build.sh`](guest/build.sh) are
the two builds, and run anywhere Ubuntu 24.04 does, with the packages that the workflow installs.
`MANGROVE_FROM=/a/folder mangrove up` installs from files you built yourself.

## Licence

The scripts are MIT ([`LICENSE`](LICENSE)). The patches, `guest/module/Kbuild` and `host/config` go into
GPL-2.0-only works and are GPL-2.0-only ([`LICENSES/GPL-2.0-only.txt`](LICENSES/GPL-2.0-only.txt)).
