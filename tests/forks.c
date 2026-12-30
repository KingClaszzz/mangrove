// New processes, and where the kernel put this program's memory. Built by
// tests/forks, which runs it in a machine.
#define _GNU_SOURCE
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static double now(void)
{
	struct timespec t;

	clock_gettime(CLOCK_MONOTONIC, &t);
	return t.tv_sec + t.tv_nsec / 1e9;
}

int main(void)
{
	char line[256];
	FILE *maps = fopen("/proc/self/maps", "r");
	int i, n = 3000;
	double began;
	cpu_set_t one;

	CPU_ZERO(&one);
	CPU_SET(0, &one);
	sched_setaffinity(0, sizeof(one), &one);
	// The vdso lies with the libraries. They and the stack are under one
	// entry of the top-level page table, or under two.
	while (maps && fgets(line, sizeof(line), maps)) {
		const char *what = strstr(line, "[vdso]") ? "vdso" : strstr(line, "[stack]") ? "stack" : NULL;

		if (what)
			printf("%s %.12s\n", what, line);
	}
	fflush(stdout);
	began = now();
	for (i = 0; i < n; i++) {
		pid_t child = fork();

		if (child == 0)
			_exit(0);
		if (child < 0)
			exit(1);
		waitpid(child, NULL, 0);
	}
	printf("processes %d\nnew_process_us %.0f\n", n, (now() - began) / n * 1e6);
	return 0;
}
