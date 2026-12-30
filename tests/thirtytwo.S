/*
 * A 32-bit program for a machine that is saved and brought back while it runs.
 *
 * It spins, and at each turn looks at what the processor holds for it and is not
 * in its memory: the code segment that makes it a 32-bit program and, when built
 * with -DTLS, the segment of its thread-local storage. Every 500 million
 * turns, a few times a second, it writes a dot. It ends with a line on standard error when one
 * of the two is not what it was:
 *
 *   exit 43   the code segment is another: it now runs as a 64-bit program
 *   exit 44   the thread-local storage holds another value
 *
 * A segment that is gone altogether ends it with SIGSEGV instead.
 *
 * It uses no library:  gcc -m32 -nostdlib -static [-DTLS] -o thirtytwo thirtytwo.S
 */
	.code32
	.data
magic:	.long	0x6d616e67
area:	.long	-1		/* entry_number: the kernel chooses one */
	.long	magic		/* base_addr */
	.long	0xfffff		/* limit */
	.long	0x51		/* 32-bit, limit in pages, usable */
dot:	.ascii	"."
cs_msg:	.ascii	"the code segment is another\n"
	cs_len = . - cs_msg
tls_msg: .ascii	"the thread-local storage is lost\n"
	tls_len = . - tls_msg
no_msg:	.ascii	"set_thread_area failed\n"
	no_len = . - no_msg

	.text
	.globl	_start
_start:
#ifdef TLS
	movl	$243, %eax		/* set_thread_area */
	movl	$area, %ebx
	int	$0x80
	testl	%eax, %eax
	jnz	none
	movl	area, %eax
	leal	3(,%eax,8), %eax	/* the selector of that entry, for ring 3 */
	movw	%ax, %gs
#endif
turn:
	xorl	%ebx, %ebx
	movl	$500000000, %ecx
spin:
	/* Each instruction from here to the end means the same to a 64-bit processor. */
	movw	%cs, %dx
	cmpw	$0x23, %dx
	jne	other
#ifdef TLS
	movl	%gs:(%ebx), %eax
	cmpl	$0x6d616e67, %eax
	jne	lost
#endif
	subl	$1, %ecx
	jnz	spin
	movl	$4, %eax		/* write */
	movl	$1, %ebx
	movl	$dot, %ecx
	movl	$1, %edx
	int	$0x80
	jmp	turn
other:
	movl	$cs_msg, %ecx
	movl	$cs_len, %edx
	movl	$43, %esi
	jmp	said
lost:
	movl	$tls_msg, %ecx
	movl	$tls_len, %edx
	movl	$44, %esi
	jmp	said
none:
	movl	$no_msg, %ecx
	movl	$no_len, %edx
	movl	$45, %esi
said:
	movl	$4, %eax
	movl	$2, %ebx
	int	$0x80
	movl	$1, %eax		/* exit */
	movl	%esi, %ebx
	int	$0x80
