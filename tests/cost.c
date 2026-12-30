// What a machine on PVM pays for: the things a program asks its kernel to do.
// Built by tests/cost, which runs it on the server itself and in a machine.
#define _GNU_SOURCE
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/mman.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static double now(void)
{
	struct timespec t;

	clock_gettime(CLOCK_MONOTONIC, &t);
	return t.tv_sec + t.tv_nsec / 1e9;
}

static void figure(const char *name, double value)
{
	printf("figure: %s %.0f\n", name, value);
	fflush(stdout);
}

// Sums that never leave the program: the kernel has no part in them.
static void sums(void)
{
	volatile unsigned long x = 88172645463325252UL;
	long i, n = 300000000;
	double began = now();

	for (i = 0; i < n; i++) {
		unsigned long y = x;

		y ^= y << 13;
		y ^= y >> 7;
		y ^= y << 17;
		x = y;
	}
	figure("sums_ms", (now() - began) * 1e3);
}

static void system_calls(void)
{
	long i, n = 2000000;
	double began = now();

	for (i = 0; i < n; i++)
		syscall(SYS_getppid);
	figure("system_call_ns", (now() - began) / n * 1e9);
}

// New memory, touched a page at a time: each page is a fault.
static void page_faults(void)
{
	size_t size = 256UL << 20, page = 4096, at;
	int round, rounds = 4;
	double spent = 0;

	for (round = 0; round < rounds; round++) {
		char *memory = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
		double began;

		if (memory == MAP_FAILED)
			exit(1);
		madvise(memory, size, MADV_NOHUGEPAGE);
		began = now();
		for (at = 0; at < size; at += page)
			memory[at] = 1;
		spent += now() - began;
		munmap(memory, size);
	}
	figure("page_fault_ns", spent / (rounds * (size / page)) * 1e9);
}

static void new_processes(void)
{
	int i, n = 3000;
	double began = now();

	for (i = 0; i < n; i++) {
		pid_t child = fork();

		if (child == 0)
			_exit(0);
		if (child < 0)
			exit(1);
		waitpid(child, NULL, 0);
	}
	figure("new_process_us", (now() - began) / n * 1e6);
}

// A byte to another process and one back: two switches between processes for each turn.
static void turns(void)
{
	int there[2], back[2], i, n = 200000;
	char byte = 1;
	double began;
	pid_t child;

	if (pipe(there) || pipe(back))
		exit(1);
	child = fork();
	if (child == 0) {
		close(there[1]);
		close(back[0]);
		while (read(there[0], &byte, 1) == 1)
			if (write(back[1], &byte, 1) != 1)
				break;
		_exit(0);
	}
	close(there[0]);
	close(back[1]);
	began = now();
	for (i = 0; i < n; i++)
		if (write(there[1], &byte, 1) != 1 || read(back[0], &byte, 1) != 1)
			exit(1);
	figure("turn_between_processes_ns", (now() - began) / n * 1e9);
	close(there[1]);
	waitpid(child, NULL, 0);
}

int main(void)
{
	cpu_set_t one;

	// One processor, as a machine with one has: the turns between processes are then the same work in both places.
	CPU_ZERO(&one);
	CPU_SET(0, &one);
	sched_setaffinity(0, sizeof(one), &one);

	sums();
	system_calls();
	page_faults();
	new_processes();
	turns();
	return 0;
}
