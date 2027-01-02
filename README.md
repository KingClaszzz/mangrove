# Mangrove

virtax on servers that have no KVM.

virtax needs `/dev/kvm`. On AWS its guide says ["Use a metal instance for each worker"](https://docs.virtax.dev/setup/install/aws),
and metal starts at $2.18 an hour, or $3.89 with an x86-64 CPU. On the Intel types that AWS
[lets nest](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/amazon-ec2-nested-virtualization.html), the same
guide says, "machines can stop by themselves within minutes". Every other instance has no KVM at all: all of the
AMD ones, all of the Graviton ones, the older Intel ones, and any other virtual server whose provider does not pass
virtualization on.

Where the CPU is x86-64, Mangrove gives such a server a `/dev/kvm` that is made in software (PVM), and then installs
virtax on it with virtax's own installer. Nothing of virtax is changed: the release, its binaries and `vx` are the
ones boxd publishes.

The runs below, replayed from their logs: <https://www.aryanur.me/mangrove/>

A video of it running, 2:54 long: <https://youtu.be/_KPJkMW7jzw>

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

## For the judges

The hackathon asks what an entry does with virtax, how hard the problem is and how well it is built.

- **What it does with virtax.** It runs virtax, unchanged, on a server where virtax's own installer stops with
  `/dev/kvm is missing on worker host` ([log](results/refusal/refusal.txt)). virtax's release proof passes there
  with each release from 0.1.27 to 0.1.30: 38 checks, none failed
  ([eleven runs](results/README.md#the-runs-of-the-proof)).
- **How hard the problem is.** PVM as it is published boots a machine, but none of four hibernated ones was whole
  after a restart of the server. Seven faults in PVM and in KVM's shadow paging were found and mended
  ([what had to be fixed](#what-had-to-be-fixed)). Five of the patches were each left out alone, to show what breaks
  without them ([the runs](results/faults)).
- **How well it is built.** All 320 hibernations and wakes of the soak were good, and so were all 80 wakes after 20
  restarts of the server ([logs](results/soak)). A new kernel is on trial first, and the server goes back by itself
  when the trial fails ([logs](results/fallback)). Three faults of virtax found on the way are on its tracker, and
  two of them are mended in 0.1.30 ([reports](#found-in-virtax-and-reported)).

## What it does, with the numbers

Everything here ran on one AWS `m6a.xlarge` (4 vCPUs of an AMD EPYC 7R13, 16 GB, and neither `svm` nor `vmx` in
`/proc/cpuinfo`), with virtax 0.1.27 where no other release is named. It costs $0.17 an hour. `c6g.metal`, the
cheapest metal instance, costs $2.18, and `c5n.metal`, the cheapest with an x86-64 CPU, $3.89 (AWS's on-demand
prices for Linux in us-west-2, price list of 29 December 2026). On this server virtax's installer stops at its first
check, before it changes anything: `/dev/kvm is missing on worker host` ([log](results/refusal/refusal.txt)). The
logs of everything below are in [`results/`](results).

- **From no KVM to a running cluster in 122 seconds.** That is `sudo ./mangrove up` with the kernel taken from
  release 0.1.0, one restart of the server in it and nobody at the keyboard. ([logs](results/up)) A day later, with
  the script as it is now, the same took 125 seconds. ([logs](results/up-31-dec))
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
- **Machines that are left alone keep running.** On the Intel instances that AWS lets nest, 4, 5 and 6 of 22 idle
  machines stopped by themselves within five minutes when virtax's maintainers tried it
  ([issue 3000](https://github.com/boxd-sh/virtax/issues/3000)). Their guide names the fault, says that it comes
  from under the instance and not from virtax, and advises to run fewer machines there or to keep each processor
  thread of a machine on one CPU. [`tests/idle`](tests/idle) makes the same 22 machines here. In five series of
  five minutes none stopped, and each of the 22 counted on and had its 64 MiB of data as it was, every time.
  Nothing was pinned: the server moved their processor threads to another CPU 74,513 to 99,190 times a series.
  ([log](results/idle/idle.txt)) PVM does not use the CPU's virtualization, so it makes no entry that something
  under the instance could refuse. The test server is an AMD one with no nesting, so this is not the same hardware
  with and without Mangrove. It says that Mangrove brings no such fault of its own.
- **It runs the releases of virtax that came out afterwards.** virtax 0.1.28 was published on 30 December, after
  the runs above, 0.1.29 on 31 December and 0.1.30 on 1 January. The guest module each of them ships is the one of
  0.1.27, byte for byte, so this release of Mangrove runs them with nothing built again.
  `sudo VIRTAX=0.1.28 ./mangrove up` took a server with nothing on it to a cluster of 0.1.28 in 123 seconds. The
  release proof of 0.1.28 ends with `PASS` as well, in each of four runs: 38 checks, none failed, the same one
  skipped. Four machines that were hibernated on it woke whole after a restart of the server, in 138 to 166 ms,
  and in ten rounds of the soak all 40 hibernations and wakes were good. ([logs](results/virtax-0.1.28)) 0.1.29
  was tried on the day it came out, on a server that already ran Mangrove's kernel:
  `sudo VIRTAX=0.1.29 ./mangrove up` made a cluster of it in 75 seconds, its release proof ended with `PASS` in
  each of two runs, with the same 38 checks, and all 40 hibernations and wakes of ten rounds of the soak were good.
  ([logs](results/virtax-0.1.29)) 0.1.30 was run on the day it came out as well, from a server with nothing on it:
  `sudo VIRTAX=0.1.30 ./mangrove up` made a cluster of it in 128 seconds, its release proof ended with `PASS` in
  each of two runs, with the same 38 checks, four machines that were hibernated on it woke whole after a restart
  of the server, in 137 to 193 ms, and all 40 hibernations and wakes of ten rounds of the soak were good.
  ([logs](results/virtax-0.1.30))

virtax publishes its own figures for the same actions, measured on two workers with one AMD EPYC 9354 each. Ours are
the middle values of nine runs of its release proof on the `m6a.xlarge`. The hardware differs and so do the tools,
so this says what to expect and is not a ranking.

| | virtax, on its own hardware | on Mangrove |
|---|---|---|
| A new machine from an OCI image, from the call until it runs | 0.685 s | 1.25 s |
| Hibernate | 0.155 s | 0.29 s |
| Wake | 0.093 s | 0.099 s |

The left column is from [virtax's Performance page](https://docs.virtax.dev/internals/performance) (medians of 3 to
5 runs). The right one is from the nine logs of the proof in [`results/`](results/README.md#the-runs-of-the-proof):
three runs with virtax 0.1.27, four with 0.1.28 and two with 0.1.29. Over the nine, a wake took 87 to 105 ms and a
hibernation 258 to 343 ms. A new machine took 1.22 to 1.27 s, and 4.2 s in the one run that came first after the
server had been stopped for about ten hours. The two runs with 0.1.30 came after these figures were taken and are
listed beside them: a new machine in 1.22 and 1.23 s, a hibernation in 323 and 295 ms, a wake in 88 and 83 ms.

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

On an Ubuntu 24.04 server with an x86-64 CPU and no KVM, 4 GB of memory or more and 90 GB free on its disk (virtax
keeps the machines' disks in a file of 64 GB):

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

virtax's files and the machines' disks stay through that, so `up` brings the same cluster back. Four machines that
were hibernated before the first `down` woke whole after the next `up`, in 142 to 165 ms
([logs](results/again)). For that `up`, apt was made as it is on a server that was started a minute ago: no lists
of packages, and both of its locks held by something else. `up` fetches the lists and waits for the locks
([apt's words](results/again/apt.txt)).

`up` installs virtax 0.1.27, the release that the runs here were measured on. `sudo VIRTAX=0.1.30 ./mangrove up`
installs 0.1.30 in its place, the newest release that was run here, and `VIRTAX=0.1.28` or `VIRTAX=0.1.29` one of
those. That is for a server with no cluster yet. A cluster
that is already on the server keeps its release, and `up` says so ([log](results/virtax-0.1.28/kept.txt)): taking
a cluster to another release is virtax's upgrade, which has notes of its own.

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

## Found in virtax, and reported

Three faults of virtax itself turned up on the way. Each is on virtax's tracker with the run that shows it, and
its maintainers answered all three on 31 December. The mends of the first two are in virtax 0.1.30, which came out
on 1 January, and those two issues are closed.

- **Linux 7.4's verifier refuses one of the worker's packet programs**
  ([issue 3171](https://github.com/boxd-sh/virtax/issues/3171)). Confirmed as a fault of the program, not of the
  kernel, and mended the same day in [#3203](https://github.com/boxd-sh/virtax/pull/3203). virtax now loads every
  packet program on Linux 7.4 before a change goes in. Its own test for this, run on Mangrove's kernel at the
  commit before the mend and at the mend, [fails](results/loads/before-the-mend.txt) and then
  [passes](results/loads/at-the-mend.txt). The worker of 0.1.30 starts on Mangrove's kernel without the refusal
  ([its journal](results/virtax-0.1.30/worker.journal.txt)).
- **A single node whose server already listens on port 443 passes the installer's preflight, and the install
  fails half way** ([issue 3189](https://github.com/boxd-sh/virtax/issues/3189)). Confirmed, and mended in
  [#3195](https://github.com/boxd-sh/virtax/pull/3195): from 0.1.30 the preflight refuses such a server before it
  changes anything. `mangrove check` looks for such a listener too.
- **Each hibernation keeps 128 MiB of the storage pool**
  ([issue 3053](https://github.com/boxd-sh/virtax/issues/3053), which someone else had opened for captures). Our
  figures for hibernation alone are in a comment there. virtax answered that this is "a fault in the main use,
  not an edge", and is building the merge of a disk's layers that mends it. Making a test of our loop, it found a
  second cause as well: the worker's own count kept one place of the pool for each hibernation. That one had been
  in virtax since 0.1.11 and is mended in [#3208](https://github.com/boxd-sh/virtax/pull/3208), which is in 0.1.30
  too. The merge of a disk's layers is not in a release yet, and on 0.1.30 the pool fills as before: the long
  soak ends in its 94th round, one later than it did ([log](results/virtax-0.1.30/soak.txt)).

So the third is still under [Limits](#limits).

## Tests

- [`tests/proof`](tests/proof) runs virtax's own release proof on this one server. The proof is made to run from a
  second computer, because it calls the machines' public ports. [`tests/caller`](tests/caller) is that computer: a
  network namespace whose packets arrive on the server's card as a neighbour's would. The proof installs a cluster
  of its own, so `tests/proof --replace` takes the running virtax off first, and `sudo ./mangrove up` puts one back
  afterwards ([log](results/release/up-after-proof.txt)).
- [`tests/saved`](tests/saved) makes four machines with something to lose (a counter, processors not started yet,
  a 32-bit program, a 32-bit program with thread-local storage), hibernates them, and wakes them after a restart of
  the server. `rounds N` hibernates and wakes them N times and keeps the time of each. `restarts N` restarts the
  server N times with the machines hibernated.
- [`tests/idle`](tests/idle) makes the 22 machines of virtax's issue 3000, leaves them alone for five minutes, and
  says how many stopped by themselves, how many still count and how many have their data as it was, with the times
  the server moved their processor threads to another CPU meanwhile.
- [`tests/fallback`](tests/fallback) stages a trial that fails, in two ways: the kernel comes up without
  `/dev/kvm`, or it panics as it boots. After either, `mangrove up` leaves the server on the kernel it had.
- [`tests/cost`](tests/cost) runs one program on the server itself and in a machine and says how many times more
  the machine takes for a system call, a page fault, a new process and a turn between two processes.
- [`tests/forks`](tests/forks) starts one program eight times in a machine and says for each start what a new
  process cost and how many writes KVM emulated for it.
- [`tests/bare`](tests/bare) builds virtax's host module in a stock `ubuntu:24.04` container on the server, where
  there is no compiler until apt brings one.

The tests need `jq` and `gcc` on the server; `tests/proof` needs `git` and `go` as well, and `tests/bare` needs
`docker`.
[`results/`](results) says which log came from which run.

## Limits

- A machine on PVM is a program of the server's kernel. Less stands between it and the server than hardware
  virtualization puts there, and PVM has had far less review than the hardware side of KVM. Use it for your own
  workloads, not for strangers'.
- What asks the kernel for something costs more in a machine than on the server: see the second table above.
- On a single node each hibernation keeps 128 MiB of virtax's storage pool until the machine's disk is removed,
  and a pool of 64 GiB has room for about 380 of them. This is in virtax's storage, where PVM has no part, but
  a long soak runs into it: [`results/pool`](results/pool). 0.1.28, 0.1.29 and 0.1.30 do the same
  ([0.1.28](results/virtax-0.1.28/rounds.txt), [0.1.29](results/virtax-0.1.29/rounds.txt),
  [0.1.30](results/virtax-0.1.30/rounds.txt)). virtax knows it as
  [issue 3053](https://github.com/boxd-sh/virtax/issues/3053) and is writing a mend; our figures for hibernation
  are in a comment there.
- x86-64 only, and not on a CPU with the Meltdown fault. `mangrove check` refuses those.
- The server runs Mangrove's kernel in place of its distribution's. The packages are built for Ubuntu 24.04.
- One server of one type, an AMD `m6a.xlarge`, is what was tested. Nothing here was tried on an Intel CPU, on
  another cloud, or with two workers, so live moves are not proven.
- `oci` machines only. An `efi` machine boots a kernel of its own, which would have to be a PVM guest too.
- With virtax 0.1.29 and older, Linux 7.4's verifier refuses one of the worker's packet programs,
  `at_the_connected_machine`. The worker says so at its start and carries no net of a connected (EVPN) network;
  the cluster's own networks work. virtax's own test for this, `worker/network/tests/loads.rs`, shows it:
  [`results/loads`](results/loads/loads.txt). The workers of 0.1.28 and 0.1.29 say the same
  ([0.1.28](results/virtax-0.1.28/worker.journal.txt), [0.1.29](results/virtax-0.1.29/worker.journal.txt)). It was
  reported to virtax as [issue 3171](https://github.com/boxd-sh/virtax/issues/3171) and is mended in 0.1.30, whose
  worker starts here without that line ([its journal](results/virtax-0.1.30/worker.journal.txt)). `up` installs
  0.1.27 where no release is named, so name 0.1.30 where a connected network matters. None was run here: it needs
  an EVPN fabric to connect to, and the test server has none.
- virtax's installer builds its host module on the server with DKMS, and the test server had a compiler already,
  so a whole install on a server without one was not run. What was run is the part that needs one, in a stock
  `ubuntu:24.04` userland on Mangrove's kernel: apt brings `gcc` and `make` with `dkms`, and DKMS builds the module
  ([log](results/bare/build.txt)). The first run of it failed: `objtool` in the headers package needs `libelf`,
  and the package does not ask for it ([log](results/bare/without-libelf.txt)). Every Ubuntu server has it through
  `iproute2`, and `up` asks apt for it as well now.
- Each release of virtax needs its guest module built for Mangrove's kernel. This one has it for 0.1.26 and 0.1.27,
  and so for 0.1.28, 0.1.29 and 0.1.30, which ship the module of 0.1.27 again. On a release with another module
  the worker refuses to start, with a clear line.
- On 0.1.28 and on 0.1.30 only the install, the release proof, the restart with four hibernated machines and ten
  rounds of the soak were run, and on 0.1.30 the soak until the pool was full. On 0.1.29 only an install on a
  server that already ran Mangrove's kernel, the release proof and ten rounds of the soak. The 80 rounds, the 20
  restarts, the costs and the six faults are from 0.1.27.

## What is new

All of this repository was made during the hackathon, and none of it existed before:

- eight kernel patches, six for the server in [`host/patches`](host/patches) and two for machines in
  [`guest/patches`](guest/patches);
- [`mangrove`](mangrove): the check of a server, the trial of the kernel with its way back, and the install;
- [`guest/generator`](guest/generator) and [`guest/prepare`](guest/prepare), which make virtax's worker boot
  machines with a PVM guest kernel and leave its unit as the installer wrote it;
- the two build scripts and the release workflow;
- the tests in [`tests/`](tests), and the logs of their runs in [`results/`](results).

Not new and not ours: PVM (Lai Jiangshan, Hou Wenlong and others at Ant Group and Alibaba), its port to Linux 7.4
(PodUtils, podos), the PVM guest branch for 6.18 (virt-pvm/linux), and virtax itself (boxd). The build scripts
fetch each of them at a commit that is written in the script.

## Build it

[`.github/workflows/release.yml`](.github/workflows/release.yml) builds everything from source when a tag is pushed
and attaches the files to the release. [`host/build.sh`](host/build.sh) and [`guest/build.sh`](guest/build.sh) are
the two builds, and run anywhere Ubuntu 24.04 does, with the packages that the workflow installs.
`MANGROVE_FROM=/a/folder mangrove up` installs from files you built yourself.

## Licence

The scripts are MIT ([`LICENSE`](LICENSE)). The patches, `guest/module/Kbuild` and `host/config` go into
GPL-2.0-only works and are GPL-2.0-only ([`LICENSES/GPL-2.0-only.txt`](LICENSES/GPL-2.0-only.txt)).
