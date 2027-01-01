# What the first soak ran into: hibernations fill virtax's pool

This is about virtax's storage, not about PVM, and nothing in it touches the hypervisor. It is written up
because the soak found it, and because it decides how long any soak on a single node can be. There was no server
with KVM to repeat it on.

## What happened

`virtax-install` gives a single node a pool of 64 GiB: 1024 segments of 64 MiB. The worker keeps 256 of them
(16 GiB) "for new disks, points and memory".

The first soak was `tests/saved rounds 100` on four small machines with 1 GiB of memory each.
A round hibernates and wakes each of them once. 92 rounds went through, 368 hibernations and wakes, all good
([`rounds.csv`](rounds.csv)). In round 93 `vx machine hibernate --wait` did not come back. It said
([`round-93.said.txt`](round-93.said.txt)):

    Waiting for: its disk waits for room in the pool, which has 15.5 GiB free for the worker worker-0,
    under the 16 GiB it keeps for new disks, points and memory

The three machines that were still running were stuck as well: the storage server logged `a write waits for room
in the pool` for each of the four disks ([`journal.txt`](journal.txt)).

## The numbers

Counted in the worker's journal from the start of the run to the first refusal (28 minutes):

| | |
|---|---|
| Freeze orders to the storage server | 359 |
| Segments granted to disk layers | 718, two for each freeze |
| Segments granted to memory layers | 415 |
| Times a machine's memory layers were merged into one | 56 |

Two segments are 128 MiB. 768 segments are free for use, so about 380 hibernations fit, whatever the machines
wrote in between. These wrote next to nothing.

The later soaks print the free room every ten rounds (40 hibernations). This is the one on the final build
([`../soak/rounds.log`](../soak/rounds.log)):

| After round | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 |
|---|---|---|---|---|---|---|---|---|
| GiB of the pool free | 56.6 | 52.1 | 46.1 | 41.6 | 37.1 | 31.1 | 26.6 | 22.1 |

That is 126 MiB for each hibernation.

The room does not come back by itself. After that soak the four machines were left running for 3 hours and
40 minutes, and the pool had the same 354 segments free at the end as at the start. Removing the machines and
their disks gave all 1024 back.

virtax 0.1.28 does the same. Ten rounds of the same four machines on it, on 31 December, left 56.6 GiB free, the
first figure of the table: 906 segments, from 1002 before the rounds. Removing the machines gave all 1024 back
([`../virtax-0.1.28/rounds.txt`](../virtax-0.1.28/rounds.txt)).

virtax 0.1.29 does the same as well: the same ten rounds on the day it came out went from 1002 free segments to
906, and removing the machines gave all 1024 back ([`../virtax-0.1.29/rounds.txt`](../virtax-0.1.29/rounds.txt)).

So does virtax 0.1.30, on 1 January 2027, the day it came out: 1002 free segments before the ten rounds, 906
after them, and all 1024 back once the machines were removed
([`../virtax-0.1.30/rounds.txt`](../virtax-0.1.30/rounds.txt)).

virtax knows this one. Its [issue 3053](https://github.com/boxd-sh/virtax/issues/3053) was opened for captures:
a disk's frozen layers that hold data are never merged. The figures above, for hibernation, are in a comment
there. virtax answered on 31 December that hibernation alone is the same fault, and that a mend is being written.
Later that day it wrote that a test of this loop had shown it a second cause: the worker's own count kept one
place of the pool for each hibernation, in virtax since 0.1.11 and mended in its
[#3208](https://github.com/boxd-sh/virtax/pull/3208). It says this is likely part of what ended the soak here.

virtax 0.1.30 has that mend, and the long soak was run again on it on 1 January 2027: `tests/saved rounds 130`
after `put` and `wake`, on a cluster that `mangrove up` had made from nothing. 93 rounds went through, 372
hibernations and wakes, all good, with the free room of the table above after every ten of them up to round 80,
and 16.1 GiB after round 90. In round 94 the first hibernation waited with the same words, `its disk waits for
room in the pool, which has 15.5 GiB free for the worker worker-0, under the 16 GiB it keeps`
([`../virtax-0.1.30/soak.txt`](../virtax-0.1.30/soak.txt)). That is one round later than with 0.1.27.

## What we think it is

This part is a reading of virtax's source at v0.1.27. virtax's answer in issue 3053 describes it the same way: a
hibernation freezes the layer of a disk written since the last one, a frozen layer keeps its places in the pool
however little it holds, and nothing merges a disk's frozen layers yet.

Each hibernation freezes the live layer of a disk that was written since the last one and starts a new live
layer on top. The worker's log line is `the disks of a machine held still are frozen, those not written since
kept as they are`. A layer holds two segments from the moment it is written to: `bound_segments` in
`worker/storage/src/engine/layer.rs` counts "the segment the log's end is in and the one cleaning copies into".
The layers of a machine's memory are merged as they pile up (`mergeable` in `worker/bin/src/work.rs`, and the
56 merges above). We found no such merge for the frozen layers of a disk, and after the 92 rounds each disk had
93 layers under `/var/lib/virtax/storage/layers`.

## What it means here

`tests/saved rounds` defaults to 80 rounds, stops at a hibernation that is not done within two minutes, and
prints the pool's free room as it goes. `tests/saved clear` gives all of it back.

## To see it again

    tests/saved put && tests/saved wake && tests/saved rounds 100
    vx --json node list | jq '.members[] | select(.kind == "worker") | .poolFree'
