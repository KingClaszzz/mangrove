#!/bin/sh
# Builds what a virtax machine boots on PVM: virtax's guest kernel with the PVM
# guest patches, and virtax's guest module for that kernel, once for each
# release of virtax that Mangrove knows.
#
#   guest/build.sh WORK OUT
#
# Needs what a kernel build needs, git, curl, and zig 0.17.1 for the module.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1" "$2"
work=$(cd "$1" && pwd)
out=$(cd "$2" && pwd)

linux=6.18.66
linux_sum=ec20b4abccab56c0656ae93aa869d650b3436edb6a88cf557b66fb44911811a9
# virt-pvm/linux, branch pvm-guest-6.18-for-kata: 58 commits on Linux 6.18.62
pvm=6ab477cb008c22f82a833246c404b3d5be1cde36
# The releases of virtax: version, commit, and the sum of the guest module that
# the release ships, which ours takes the place of. The last one gives the
# configuration of the kernel; it is the same in all of them. A release that
# ships the module of an earlier one, sum and all, needs no line: 0.1.28 is
# served by the line of 0.1.27.
releases='
0.1.26 e16fa162809ef631bdc10aac1d9501f014ade150 d73554f9ee17dcb30fbf31a9358fa2e81edfd7121961be0ea9a393cb343551d1
0.1.27 8b14ca6b60289398feee5ab58a68d2617f6577f2 acea6a9d6a55cca9603a49900ba9ccbb7fd825ef99e08baa3269918ae0e8f0c2
'

fetch() { # directory, repository, commit, depth
	[ -d "$1" ] || git init -q "$1"
	git -C "$1" cat-file -e "$3^{commit}" 2>/dev/null ||
		git -C "$1" fetch -q --depth "$4" "https://github.com/$2" "$3"
}

cd "$work"
[ -f linux-$linux.tar.xz ] ||
	curl -fsSLO https://cdn.kernel.org/pub/linux/kernel/v6.x/linux-$linux.tar.xz
echo "$linux_sum  linux-$linux.tar.xz" | sha256sum -c --quiet
fetch pvm virt-pvm/linux $pvm 59
echo "$releases" | while read -r version commit sum; do
	[ -z "$version" ] || fetch virtax boxd-sh/virtax "$commit" 1
done
newest=$(echo "$releases" | awk 'NF { commit = $2 } END { print commit }')

rm -rf linux-$linux
tar xf linux-$linux.tar.xz
cd linux-$linux
pvh=arch/x86/platform/pvh/enlighten.c
git -C ../pvm diff $pvm~58 $pvm -- . ":!$pvh" | patch -p1 -s
# 6.18.66 has one more #include right where the branch adds one.
git -C ../pvm diff -U1 $pvm~58 $pvm -- $pvh | patch -p1 -s --fuzz=1
for patch in "$here"/patches/*.patch; do
	patch -p1 -s --fuzz=0 <"$patch"
done

git -C ../virtax show "$newest:guest/linux/configs/$linux/x86-64.config" >.config
scripts/config -d WERROR -e RELOCATABLE -e RANDOMIZE_BASE -e X86_PIE \
	-e PARAVIRT -e KVM_GUEST -e PVM_GUEST
make olddefconfig
grep -q '^CONFIG_PVM_GUEST=y' .config
make CC="${CC:-gcc}" -j"$(nproc)" bzImage modules

# What mangrove up unpacks into /usr/share/mangrove
rm -rf "$work/share" "$work/modules"
mkdir -p "$work/share/modules"
echo "$releases" | while read -r version commit sum; do
	[ -n "$version" ] || continue
	mkdir -p "$work/modules/$version" "$work/share/modules/$version"
	git -C ../virtax archive "$commit:guest/kernel" c zig | tar x -C "$work/modules/$version"
	cp "$here/module/Kbuild" "$work/modules/$version/"
	make CC="${CC:-gcc}" M="$work/modules/$version" modules
	cp "$work/modules/$version/virtax_guest.ko" "$work/share/modules/$version/"
	echo "$sum  virtax_guest.ko" >"$work/share/modules/$version/replaces.sha256"
done
cp arch/x86/boot/bzImage "$here/prepare" "$here/generator" "$work/share/"
tar czf "$out/mangrove-guest.tar.gz" --owner=0 --group=0 -C "$work/share" .
ls -l "$out"
